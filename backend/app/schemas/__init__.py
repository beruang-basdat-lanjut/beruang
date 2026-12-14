"""API response models."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class Instrument(BaseModel):
    symbol: str
    name: str
    kind: Literal["asset", "benchmark", "fx"]
    asset_class: str
    sector: str | None = None
    currency: str
    source: str
    first_date: str | None = None
    last_date: str | None = None
    active: bool = True


class Point(BaseModel):
    date: str
    close: float
    # Optional richer fields so charts can show adjusted prices, volume and the
    # native (USD) price without a separate endpoint.
    adj_close: float | None = None
    volume: float | None = None
    close_native: float | None = None


class Series(BaseModel):
    symbol: str
    name: str
    period: str
    points: list[Point]


class InstrumentDetail(BaseModel):
    symbol: str
    name: str
    description: str
    sector: str
    ipo_date: str | None = None
    num_of_shares: float
    series: Series


class Quote(BaseModel):
    symbol: str
    name: str
    date: str
    close: float
    prev_close: float | None = None
    change_pct: float | None = None


class StockQuote(Quote):
    sector: str | None = None
    volume: float | None = None
    stale: bool = False


class OtherQuote(Quote):
    asset_class: str
    close_native: float | None = None
    native_currency: str | None = None


class SectorStat(BaseModel):
    sector: str
    avg_change_pct: float
    count: int
    advancers: int
    decliners: int


class Breadth(BaseModel):
    advancers: int
    decliners: int
    unchanged: int


class MarketSummary(BaseModel):
    date: str
    generated_at: datetime | None = None
    benchmarks: list[Quote]
    stocks: list[StockQuote]
    sectors: list[SectorStat]
    others: list[OtherQuote]
    breadth: Breadth
    gainers: list[StockQuote]
    losers: list[StockQuote]


class Issue(BaseModel):
    rule: str
    symbol: str | None = None
    date: str | None = None
    detail: str


class RunRows(BaseModel):
    raw_rows: int = 0
    clean_rows: int = 0
    events: int = 0
    issues: int = 0


class PipelineRun(BaseModel):
    run_id: str
    dag_id: str
    status: str
    started_at: datetime | None = None
    finished_at: datetime | None = None
    duration_s: float | None = None
    window: dict[str, str] | None = None
    sources: list[str] = []
    rows: RunRows | None = None
    issue_count: int = 0
    error: str | None = None
    market_summary_date: str | None = None


class PipelineRunDetail(PipelineRun):
    issues: list[Issue] = []


class Freshness(BaseModel):
    collection: str
    asset_class: str
    last_date: str
    symbols: int


class KafkaStatus(BaseModel):
    topic: str
    group: str
    lag: int | None = None
    partitions: dict[str, int] = {}
    error: str | None = None


class PipelineStatus(BaseModel):
    collections: dict[str, int]
    freshness: list[Freshness]
    kafka: KafkaStatus
