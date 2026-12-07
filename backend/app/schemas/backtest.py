from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

Frequency = Literal["monthly", "quarterly", "annual"]
Rebalance = Literal["none", "monthly", "quarterly", "annual"]

MAX_PORTFOLIOS = 3
MAX_HOLDINGS = 15


class Holding(BaseModel):
    symbol: str = Field(min_length=1, max_length=20)
    weight: float = Field(gt=0, le=100, description="Percent")


class PortfolioIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    holdings: list[Holding] = Field(min_length=1, max_length=MAX_HOLDINGS)

    @model_validator(mode="after")
    def check_weights(self) -> "PortfolioIn":
        total = sum(h.weight for h in self.holdings)
        if abs(total - 100) > 0.01:
            raise ValueError(
                f"Total bobot portofolio '{self.name}' harus 100% (sekarang {total:g}%)"
            )
        symbols = [h.symbol for h in self.holdings]
        if len(set(symbols)) != len(symbols):
            raise ValueError(f"Aset ganda di portofolio '{self.name}'")
        return self


class Contribution(BaseModel):
    amount: float = Field(gt=0, le=1e13)
    frequency: Frequency = "monthly"


class BacktestRequest(BaseModel):
    start: date
    end: date | None = None
    initial: float = Field(gt=0, le=1e15)
    rebalance: Rebalance = "none"
    contribution: Contribution | None = None
    risk_free: float = Field(0.05, ge=0, le=0.5, description="Annual rate as a fraction")
    portfolios: list[PortfolioIn] = Field(min_length=1, max_length=MAX_PORTFOLIOS)

    @field_validator("portfolios")
    @classmethod
    def unique_names(cls, v: list[PortfolioIn]) -> list[PortfolioIn]:
        if len({p.name for p in v}) != len(v):
            raise ValueError("Nama portofolio harus berbeda")
        return v

    @model_validator(mode="after")
    def check_dates(self) -> "BacktestRequest":
        if self.end is not None and self.end <= self.start:
            raise ValueError("Tanggal akhir harus setelah tanggal mulai")
        return self


class WeightOut(BaseModel):
    symbol: str
    name: str
    asset_class: str
    sector: str | None
    weight: float  # fraction


class YearReturn(BaseModel):
    year: int
    value: float
    partial: bool


class MonthReturn(BaseModel):
    year: int
    month: int
    value: float


class Metrics(BaseModel):
    final_value: float
    total_contributions: float  # initial + periodic
    total_return: float  # time-weighted
    cagr: float | None
    volatility: float | None
    max_drawdown: float
    max_drawdown_peak: str | None
    max_drawdown_trough: str | None
    max_drawdown_recovery: str | None
    sharpe: float | None
    sortino: float | None
    best_year: YearReturn | None
    worst_year: YearReturn | None
    correlation_benchmark: float | None


class AssetSeries(BaseModel):
    symbol: str
    values: list[float]


class SeriesOut(BaseModel):
    key: str
    name: str
    kind: Literal["portfolio", "benchmark"]
    weights: list[WeightOut]
    values: list[float]
    drawdown: list[float]
    metrics: Metrics
    annual: list[YearReturn]
    monthly: list[MonthReturn]
    holdings: list[AssetSeries]


class LateAsset(BaseModel):
    symbol: str
    name: str
    first_date: str | None


class BacktestResponse(BaseModel):
    data_as_of: str
    requested_start: str
    start: str
    end: str
    truncated: bool
    late_assets: list[LateAsset]
    rebalance: Rebalance
    risk_free: float
    dates: list[str]
    series: list[SeriesOut]
    prices: list[AssetSeries]
    filled: list[AssetSeries]  # 1.0 where the price was forward-filled, else 0.0
    cached: bool = False
