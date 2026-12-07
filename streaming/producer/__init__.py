"""Kafka producer for `prices.eod` events."""

import json
from collections.abc import Iterable
from typing import Any

from confluent_kafka import Producer


def publish(events: Iterable[dict[str, Any]], bootstrap: str, topic: str) -> int:
    producer = Producer(
        {
            "bootstrap.servers": bootstrap,
            "enable.idempotence": True,
            "linger.ms": 50,
            "compression.type": "zstd",
        }
    )
    errors: list[str] = []

    def on_delivery(err: Any, _msg: Any) -> None:
        if err is not None:
            errors.append(str(err))

    count = 0
    for ev in events:
        key = ev["metadata"]["symbol"].encode()
        while True:
            try:
                producer.produce(topic, json.dumps(ev).encode(), key=key, on_delivery=on_delivery)
                break
            except BufferError:
                producer.poll(0.5)  # local queue full: wait for deliveries
        producer.poll(0)
        count += 1
    remaining = producer.flush(60)
    if remaining or errors:
        raise RuntimeError(f"kafka delivery failed: {remaining} undelivered, errors={errors[:5]}")
    return count
