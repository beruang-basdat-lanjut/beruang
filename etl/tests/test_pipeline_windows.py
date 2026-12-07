from datetime import date

from etl.extract import raw_key
from etl.instruments import load_seed
from etl.pipeline import year_chunks


def test_year_chunks_split_on_calendar_years() -> None:
    assert year_chunks(date(2015, 1, 1), date(2016, 3, 5)) == [
        {"start": "2015-01-01", "end": "2015-12-31"},
        {"start": "2016-01-01", "end": "2016-03-05"},
    ]


def test_year_chunks_single_partial_year() -> None:
    assert year_chunks(date(2026, 11, 25), date(2026, 12, 1)) == [
        {"start": "2026-11-25", "end": "2026-12-01"}
    ]


def test_raw_key_is_path_safe() -> None:
    key = raw_key(
        "yahoo",
        date(2026, 12, 1),
        "manual__2026-12-01T11:00:00+00:00",
        date(2026, 11, 1),
        date(2026, 12, 1),
    )
    assert key.startswith("raw/yahoo/2026-12-01/")
    assert ":" not in key and "+" not in key


def test_seed_has_one_fx_and_ihsg_benchmark_only() -> None:
    seed = load_seed()
    assert list(seed.loc[seed["kind"] == "fx", "symbol"]) == ["USDIDR"]
    assert list(seed.loc[seed["kind"] == "benchmark", "symbol"]) == ["JKSE"]
    assert (seed["kind"] == "asset").sum() == 37
