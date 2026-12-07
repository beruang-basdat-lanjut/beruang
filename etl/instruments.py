"""Master instrument list from the seed CSV."""

from pathlib import Path

import pandas as pd

SEED_PATH = Path(__file__).resolve().parent / "seed" / "instruments.csv"


def load_seed(path: Path = SEED_PATH) -> pd.DataFrame:
    df = pd.read_csv(path, dtype=str, keep_default_na=False)
    if df["symbol"].duplicated().any():
        raise ValueError("duplicate symbols in instruments seed")
    df["sector"] = df["sector"].replace("", None)
    return df
