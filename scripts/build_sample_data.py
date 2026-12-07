"""Build the offline snapshot sample-data/prices.csv.gz from Yahoo Finance.

Writes the same raw format the Yahoo extractor produces, so the snapshot goes through the
exact same ETL path. Run inside the airflow container (it has all dependencies):

    docker compose exec airflow python /opt/beruang/scripts/build_sample_data.py --end 2026-11-30
"""

import argparse
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from etl.config import get_settings  # noqa: E402
from etl.extract.sample import SAMPLE_FILE  # noqa: E402
from etl.extract.yahoo import fetch_yahoo  # noqa: E402
from etl.instruments import load_seed  # noqa: E402
from etl.transform import LOOKBACK_DAYS  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", default=None, help="default: BACKFILL_START_DATE minus 7 days")
    parser.add_argument("--end", required=True)
    parser.add_argument("--out", default=None)
    args = parser.parse_args()

    settings = get_settings()
    # Include the transform lookback so the first backfill days have an FX rate.
    default_start = settings.backfill_start - timedelta(days=LOOKBACK_DAYS)
    start = date.fromisoformat(args.start) if args.start else default_start
    end = date.fromisoformat(args.end)
    out = Path(args.out) if args.out else settings.sample_dir / SAMPLE_FILE

    tickers = list(load_seed()["source_ticker"])
    frames = []
    for year in range(start.year, end.year + 1):
        s = max(start, date(year, 1, 1))
        e = min(end, date(year, 12, 31))
        print(f"fetching {s} .. {e}", flush=True)
        frames.append(fetch_yahoo(tickers, s, e))

    import pandas as pd

    df = pd.concat(frames, ignore_index=True).sort_values(["ticker", "date"])
    out.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out, index=False, compression="gzip", float_format="%.6f")
    print(f"wrote {len(df)} rows, {df['ticker'].nunique()} tickers -> {out}")


if __name__ == "__main__":
    main()
