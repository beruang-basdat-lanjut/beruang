"""Kafka consumer: reads EOD price events from `prices.eod` and loads them into MongoDB.

Offsets are committed only after a batch is written, so a crash re-delivers the batch and the
idempotent loader makes that harmless (at-least-once delivery, exactly-once effect).
"""

import json
import logging
import os
import signal
import sys
from typing import Any

from confluent_kafka import Consumer, KafkaError
from pymongo import MongoClient

from streaming.loader import load_events

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("consumer")

BATCH_SIZE = int(os.environ.get("CONSUMER_BATCH_SIZE", "1000"))

_running = True


def _stop(*_: object) -> None:
    global _running
    _running = False


def main() -> int:
    topic = os.environ.get("KAFKA_TOPIC_PRICES", "prices.eod")
    mongo: MongoClient[dict[str, Any]] = MongoClient(
        os.environ.get("MONGO_URI", "mongodb://localhost:27017"), tz_aware=True
    )
    db = mongo[os.environ.get("MONGO_DB", "beruang")]
    consumer = Consumer(
        {
            "bootstrap.servers": os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092"),
            "group.id": os.environ.get("KAFKA_GROUP_ID", "prices-loader"),
            "auto.offset.reset": "earliest",
            "enable.auto.commit": False,
        }
    )
    consumer.subscribe([topic])
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    log.info("subscribed to %s", topic)

    try:
        while _running:
            msgs = consumer.consume(num_messages=BATCH_SIZE, timeout=1.0)
            if not msgs:
                continue
            events = []
            for msg in msgs:
                err = msg.error()
                if err is not None:
                    if err.code() != KafkaError._PARTITION_EOF:
                        log.error("kafka error: %s", err)
                    continue
                try:
                    events.append(json.loads(msg.value()))
                except (ValueError, TypeError):
                    log.exception("skipping malformed message at offset %s", msg.offset())
            if events:
                counts = load_events(db, events)
                log.info("loaded %d events: %s", len(events), counts)
            consumer.commit(asynchronous=False)
    finally:
        consumer.close()
        mongo.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
