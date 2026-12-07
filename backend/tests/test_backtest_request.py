import pytest
from pydantic import ValidationError

from app.schemas.backtest import BacktestRequest

BASE = {"start": "2020-01-01", "initial": 1_000_000}


def make(**over: object) -> BacktestRequest:
    body = {
        **BASE,
        "portfolios": [{"name": "A", "holdings": [{"symbol": "BBCA.JK", "weight": 100}]}],
    }
    body.update(over)
    return BacktestRequest.model_validate(body)


def test_valid_request_defaults() -> None:
    r = make()
    assert r.rebalance == "none"
    assert r.risk_free == 0.05
    assert r.contribution is None


def test_weights_must_sum_to_100() -> None:
    with pytest.raises(ValidationError, match="harus 100%"):
        make(
            portfolios=[
                {
                    "name": "A",
                    "holdings": [
                        {"symbol": "BBCA.JK", "weight": 60},
                        {"symbol": "GOLD", "weight": 30},
                    ],
                }
            ]
        )


def test_duplicate_assets_and_names_rejected() -> None:
    with pytest.raises(ValidationError, match="Aset ganda"):
        make(
            portfolios=[
                {
                    "name": "A",
                    "holdings": [
                        {"symbol": "GOLD", "weight": 50},
                        {"symbol": "GOLD", "weight": 50},
                    ],
                }
            ]
        )
    p = {"name": "A", "holdings": [{"symbol": "GOLD", "weight": 100}]}
    with pytest.raises(ValidationError, match="harus berbeda"):
        make(portfolios=[p, p])


def test_at_most_three_portfolios_and_end_after_start() -> None:
    ps = [{"name": str(i), "holdings": [{"symbol": "GOLD", "weight": 100}]} for i in range(4)]
    with pytest.raises(ValidationError):
        make(portfolios=ps)
    with pytest.raises(ValidationError, match="setelah tanggal mulai"):
        make(end="2019-01-01")
