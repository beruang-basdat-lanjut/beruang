"""Backtest orchestration: load prices, align, simulate, compute metrics, cache.

All math lives in app.analytics (pure, unit-tested); this module only does I/O and assembly.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pandas as pd
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.analytics import metrics as m
from app.analytics.align import align_prices
from app.analytics.simulate import Frequency, Simulation, simulate
from app.schemas.backtest import (
    AssetSeries,
    BacktestRequest,
    BacktestResponse,
    LateAsset,
    Metrics,
    MonthReturn,
    SeriesOut,
    WeightOut,
    YearReturn,
)

BENCHMARK = "JKSE"
# Load this much history before `start` so forward-fill has a previous price.
PRELOAD_DAYS = 31


class BacktestError(ValueError):
    """Invalid request given the data (shown to the user)."""


def _ts(d: date) -> datetime:
    return datetime(d.year, d.month, d.day, tzinfo=UTC)


def _day(ts: Any) -> str:
    return pd.Timestamp(ts).strftime("%Y-%m-%d")


async def _load(
    db: AsyncDatabase[dict[str, Any]], coll: str, symbols: list[str], start: date, end: date
) -> dict[str, pd.Series[float]]:
    cursor = db[coll].find(
        {
            "metadata.symbol": {"$in": symbols},
            "timestamp": {"$gte": _ts(start - timedelta(days=PRELOAD_DAYS)), "$lte": _ts(end)},
        },
        {"_id": 0, "timestamp": 1, "metadata.symbol": 1, "adj_close": 1},
    )
    rows: dict[str, dict[pd.Timestamp, float]] = {s: {} for s in symbols}
    async for d in cursor:
        ts = pd.Timestamp(d["timestamp"]).tz_localize(None)
        rows[d["metadata"]["symbol"]][ts] = float(d["adj_close"])
    return {s: pd.Series(v, dtype=float).sort_index() for s, v in rows.items()}


def _metrics(
    sim: Simulation, initial: float, rf: float, bench_monthly: pd.Series[float] | None
) -> tuple[Metrics, list[YearReturn], list[MonthReturn], pd.Series[float]]:
    dates = pd.DatetimeIndex(sim.value.index)
    growth = m.growth_index(sim.returns, dates[0])
    monthly = m.monthly_returns(sim.returns)
    annual = m.annual_returns(sim.returns)
    first, last = dates[0].date(), dates[-1].date()

    years = []
    for year, value in zip(annual.index.astype(int), annual.to_numpy(), strict=True):
        partial = (int(year) == first.year and (first.month, first.day) > (1, 7)) or (
            int(year) == last.year and (last.month, last.day) < (12, 24)
        )
        years.append(YearReturn(year=int(year), value=float(value), partial=partial))
    full = [y for y in years if not y.partial] or years
    dd = m.max_drawdown(growth)

    metrics = Metrics(
        final_value=float(sim.value.iloc[-1]),
        total_contributions=initial + float(sim.flows.sum()),
        total_return=float(growth.iloc[-1] - 1),
        cagr=m.cagr(float(growth.iloc[-1]), first, last),
        volatility=m.volatility(monthly),
        max_drawdown=dd.max_drawdown,
        max_drawdown_peak=dd.peak.isoformat() if dd.peak else None,
        max_drawdown_trough=dd.trough.isoformat() if dd.trough else None,
        max_drawdown_recovery=dd.recovery.isoformat() if dd.recovery else None,
        sharpe=m.sharpe(monthly, rf),
        sortino=m.sortino(monthly, rf),
        best_year=max(full, key=lambda y: y.value) if full else None,
        worst_year=min(full, key=lambda y: y.value) if full else None,
        correlation_benchmark=m.correlation(monthly, bench_monthly)
        if bench_monthly is not None
        else None,
    )
    months = [
        MonthReturn(year=ts.year, month=ts.month, value=float(v))
        for ts, v in zip(pd.DatetimeIndex(monthly.index), monthly.to_numpy(), strict=True)
    ]
    # growth has one point per date (1.0 on the first day), so drawdown aligns with `dates`.
    return metrics, years, months, m.drawdown_series(growth)


def _round(values: Any, nd: int) -> list[float]:
    return [round(float(v), nd) for v in values]


def request_hash(req: BacktestRequest, data_as_of: str) -> str:
    payload = json.dumps(
        {"req": req.model_dump(mode="json"), "data_as_of": data_as_of}, sort_keys=True
    )
    return hashlib.sha256(payload.encode()).hexdigest()


async def run_backtest(db: AsyncDatabase[dict[str, Any]], req: BacktestRequest) -> BacktestResponse:
    latest = await db.benchmarks_daily.find_one(
        {"metadata.symbol": BENCHMARK}, {"timestamp": 1}, sort=[("timestamp", -1)]
    )
    if latest is None:
        raise BacktestError("Data harga belum tersedia. Jalankan pipeline terlebih dahulu.")
    data_as_of = _day(latest["timestamp"])

    key = request_hash(req, data_as_of)
    cached = await db.simulations.find_one({"params_hash": key}, {"result": 1})
    if cached is not None:
        return BacktestResponse(**cached["result"], cached=True)

    end = min(req.end or date.fromisoformat(data_as_of), date.fromisoformat(data_as_of))
    if end <= req.start:
        raise BacktestError("Periode di luar rentang data yang tersedia.")

    symbols = sorted({h.symbol for p in req.portfolios for h in p.holdings})
    inst = {
        d["symbol"]: d
        async for d in db.instruments.find(
            {"symbol": {"$in": symbols + [BENCHMARK]}},
            {
                "_id": 0,
                "symbol": 1,
                "name": 1,
                "kind": 1,
                "asset_class": 1,
                "sector": 1,
                "first_date": 1,
            },
        )
    }
    bad = [s for s in symbols if s not in inst or inst[s]["kind"] != "asset"]
    if bad:
        raise BacktestError(f"Aset tidak dikenal atau tidak bisa dipilih: {', '.join(bad)}")

    asset_prices = await _load(db, "prices_daily", symbols, req.start, end)
    bench_prices = await _load(db, "benchmarks_daily", [BENCHMARK], req.start, end)
    calendar = pd.DatetimeIndex(bench_prices[BENCHMARK].index)

    aligned = align_prices({**asset_prices, **bench_prices}, calendar, req.start, end)
    if aligned.effective_start is None or len(aligned.prices) < 2:
        raise BacktestError("Tidak ada periode bersama untuk semua aset dalam rentang ini.")
    prices = aligned.prices
    dates = pd.DatetimeIndex(prices.index)

    rebalance: Frequency | None = None if req.rebalance == "none" else req.rebalance
    c_amount = req.contribution.amount if req.contribution else 0.0
    c_freq: Frequency | None = req.contribution.frequency if req.contribution else None

    bench_sim = simulate(prices, {BENCHMARK: 1.0}, req.initial, None, c_amount, c_freq)
    bench_monthly = m.monthly_returns(bench_sim.returns)

    series: list[SeriesOut] = []
    for i, p in enumerate(req.portfolios, start=1):
        weights = {h.symbol: h.weight / 100 for h in p.holdings}
        total_w = sum(weights.values())
        weights = {s: w / total_w for s, w in weights.items()}  # remove rounding drift
        sim = simulate(prices, weights, req.initial, rebalance, c_amount, c_freq)
        met, years, months, dd = _metrics(sim, req.initial, req.risk_free, bench_monthly)
        series.append(
            SeriesOut(
                key=f"p{i}",
                name=p.name,
                kind="portfolio",
                weights=[
                    WeightOut(
                        symbol=s,
                        name=inst[s]["name"],
                        asset_class=inst[s]["asset_class"],
                        sector=inst[s].get("sector"),
                        weight=w,
                    )
                    for s, w in weights.items()
                ],
                values=_round(sim.value, 2),
                drawdown=_round(dd, 6),
                metrics=met,
                annual=years,
                monthly=months,
                holdings=[
                    AssetSeries(symbol=s, values=_round(sim.holdings[s], 2)) for s in weights
                ],
            )
        )

    met, years, months, dd = _metrics(bench_sim, req.initial, req.risk_free, None)
    series.append(
        SeriesOut(
            key="benchmark",
            name=inst.get(BENCHMARK, {}).get("name", "IHSG"),
            kind="benchmark",
            weights=[],
            values=_round(bench_sim.value, 2),
            drawdown=_round(dd, 6),
            metrics=met,
            annual=years,
            monthly=months,
            holdings=[],
        )
    )

    late = [s for s in aligned.late_symbols if s != BENCHMARK]
    result = BacktestResponse(
        data_as_of=data_as_of,
        requested_start=req.start.isoformat(),
        start=dates[0].strftime("%Y-%m-%d"),
        end=dates[-1].strftime("%Y-%m-%d"),
        truncated=bool(late),
        late_assets=[
            LateAsset(
                symbol=s,
                name=inst[s]["name"],
                first_date=_day(inst[s]["first_date"]) if inst[s].get("first_date") else None,
            )
            for s in late
        ],
        rebalance=req.rebalance,
        risk_free=req.risk_free,
        dates=[d.strftime("%Y-%m-%d") for d in dates],
        series=series,
        prices=[AssetSeries(symbol=s, values=_round(prices[s], 4)) for s in symbols],
        filled=[
            AssetSeries(symbol=s, values=_round(aligned.filled[s].astype(float), 0))
            for s in symbols
        ],
    )

    try:
        await db.simulations.insert_one(
            {
                "params_hash": key,
                "params": req.model_dump(mode="json"),
                "data_as_of": data_as_of,
                "created_at": datetime.now(UTC),
                "summary": {
                    s.name: {"cagr": s.metrics.cagr, "final_value": s.metrics.final_value}
                    for s in series
                },
                "result": result.model_dump(mode="json", exclude={"cached"}),
            }
        )
    except DuplicateKeyError:
        pass  # a concurrent identical request cached it first
    return result
