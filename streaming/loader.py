"""Idempotent load of events into MongoDB time-series collections.

Time-series collections do not support upserts, so each batch deletes existing documents for
the same (symbol, timestamp) pairs and inserts the new ones. Replaying the same events any
number of times leaves exactly one document per (symbol, date).
"""

from collections import defaultdict
from typing import Any

from pymongo.database import Database

from streaming.events import event_to_document


def load_events(db: Database[dict[str, Any]], events: list[dict[str, Any]]) -> dict[str, int]:
    # Last event wins when the same (collection, symbol, date) appears twice in one batch.
    latest: dict[tuple[str, str, str], dict[str, Any]] = {}
    for ev in events:
        latest[(ev["collection"], ev["metadata"]["symbol"], ev["date"])] = ev

    grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for (collection, symbol, _), ev in latest.items():
        grouped[(collection, symbol)].append(event_to_document(ev))

    counts: dict[str, int] = defaultdict(int)
    for (collection, symbol), docs in grouped.items():
        coll = db[collection]
        coll.delete_many(
            {
                "metadata.symbol": symbol,
                "timestamp": {"$in": [d["timestamp"] for d in docs]},
            }
        )
        coll.insert_many(docs, ordered=False)
        counts[collection] += len(docs)
    return dict(counts)
