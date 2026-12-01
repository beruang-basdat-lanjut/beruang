"""Chart period filter (pure)."""

from datetime import date, timedelta
from typing import Literal

Period = Literal["1M", "3M", "6M", "YTD", "1Y", "3Y", "5Y", "MAX"]

_DAYS: dict[str, int] = {"1M": 31, "3M": 92, "6M": 183, "1Y": 366, "3Y": 3 * 366, "5Y": 5 * 366}


def period_start(period: Period, last: date) -> date | None:
    """First date to include for `period` ending at `last`. None means no lower bound."""
    if period == "MAX":
        return None
    if period == "YTD":
        return date(last.year, 1, 1)
    return last - timedelta(days=_DAYS[period])
