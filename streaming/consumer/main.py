"""Kafka consumer: reads EOD price events from `prices.eod` and loads them into MongoDB.

Scaffold only: it consumes and logs. The idempotent load into `prices_daily` is the
next feature (AGENTS.md section 4, step 4).
"""

import json
import logging
import os
import signal
import sys

from confluent_kafka import Consumer, KafkaError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("consumer")

_running = True


def _stop(*_: object) -> None:
    global _running
    _running = False


def main() -> int:
    topic = os.environ.get("KAFKA_TOPIC_PRICES", "prices.eod")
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
            msg = consumer.poll(1.0)
            if msg is None:
                continue
            if msg.error():
                if msg.error().code() != KafkaError._PARTITION_EOF:
                    log.error("kafka error: %s", msg.error())
                continue
            event = json.loads(msg.value())
            # TODO: idempotent load into prices_daily.
            # Time-series collections: delete-then-insert by (symbol, timestamp).
            log.info("received %s %s", event.get("symbol"), event.get("timestamp"))
            consumer.commit(message=msg, asynchronous=False)
    finally:
        consumer.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
