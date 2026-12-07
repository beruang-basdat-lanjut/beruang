from datetime import datetime


def ts_to_date(ts: datetime | None) -> str | None:
    """Stored timestamps encode a WIB calendar date at 00:00 UTC (see streaming/events.py)."""
    return ts.strftime("%Y-%m-%d") if ts else None
