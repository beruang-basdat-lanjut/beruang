"""Portfolio simulation (AGENTS.md section 8).

- Units per asset: (capital x weight) / start price.
- Daily value: sum(units x price).
- Contributions and rebalancing happen at the close of the last trading day of each period
  (month / quarter / year), never on the final day of the backtest.
- New money is invested by target weights; rebalancing resets every asset to target weights.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt
import pandas as pd

Frequency = Literal["monthly", "quarterly", "annual"]


@dataclass(frozen=True)
class Simulation:
    holdings: pd.DataFrame  # value per asset at each close, after flows
    value: pd.Series[float]  # total portfolio value
    flows: pd.Series[float]  # contribution added at each close (0 when none)
    returns: pd.Series[float]  # daily time-weighted return, starts on the 2nd day


def period_ends(dates: pd.DatetimeIndex, freq: Frequency) -> npt.NDArray[np.bool_]:
    """Boolean mask: True on the last date of each month/quarter/year present in `dates`."""
    if len(dates) == 0:
        return np.zeros(0, dtype=bool)
    if freq == "monthly":
        key = dates.year * 12 + dates.month
    elif freq == "quarterly":
        key = dates.year * 4 + (dates.month - 1) // 3
    else:
        key = dates.year
    keys = np.asarray(key)
    mask = np.empty(len(keys), dtype=bool)
    mask[:-1] = keys[:-1] != keys[1:]
    mask[-1] = True
    return mask


def simulate(
    prices: pd.DataFrame,
    weights: Mapping[str, float],
    initial: float,
    rebalance: Frequency | None = None,
    contribution: float = 0.0,
    contribution_freq: Frequency | None = None,
) -> Simulation:
    """Simulate a buy-and-hold / rebalanced portfolio. `weights` are fractions summing to 1."""
    symbols = list(weights)
    w = np.array([weights[s] for s in symbols], dtype=float)
    if not np.isclose(w.sum(), 1.0):
        raise ValueError("weights must sum to 1")
    if initial <= 0:
        raise ValueError("initial capital must be positive")
    p = prices[symbols].to_numpy(dtype=float)
    if np.isnan(p).any() or (p <= 0).any():
        raise ValueError("prices must be positive and complete")

    n = len(p)
    dates = pd.DatetimeIndex(prices.index)
    rebal_mask = period_ends(dates, rebalance) if rebalance else np.zeros(n, dtype=bool)
    contrib_on = contribution > 0 and contribution_freq is not None
    contrib_mask = (
        period_ends(dates, contribution_freq)
        if contrib_on and contribution_freq
        else np.zeros(n, dtype=bool)
    )

    units = initial * w / p[0]
    holdings = np.empty_like(p)
    flows = np.zeros(n)
    for i in range(n):
        if i < n - 1:
            if contrib_mask[i]:
                units = units + contribution * w / p[i]
                flows[i] = contribution
            if rebal_mask[i]:
                total = float((units * p[i]).sum())
                units = total * w / p[i]
        holdings[i] = units * p[i]

    value = holdings.sum(axis=1)
    rets = np.full(n, np.nan)
    rets[1:] = (value[1:] - flows[1:]) / value[:-1] - 1

    return Simulation(
        holdings=pd.DataFrame(holdings, index=dates, columns=symbols),
        value=pd.Series(value, index=dates),
        flows=pd.Series(flows, index=dates),
        returns=pd.Series(rets, index=dates).iloc[1:],
    )
