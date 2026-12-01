from datetime import date

import pytest

from app.periods import period_start

LAST = date(2026, 12, 1)


@pytest.mark.parametrize(
    ("period", "expected"),
    [
        ("1M", date(2026, 10, 31)),
        ("3M", date(2026, 8, 31)),
        ("YTD", date(2026, 1, 1)),
        ("1Y", date(2025, 11, 30)),
        ("MAX", None),
    ],
)
def test_period_start(period: str, expected: date | None) -> None:
    assert period_start(period, LAST) == expected  # type: ignore[arg-type]
