"""Kafka consumer-group lag, for the Pipeline Monitor (blocking; call from a thread)."""

from confluent_kafka import Consumer, TopicPartition


def consumer_lag(bootstrap: str, topic: str, group: str, timeout: float = 5.0) -> dict[int, int]:
    """Lag per partition = end offset - committed offset (whole partition if never committed)."""
    c = Consumer(
        {
            "bootstrap.servers": bootstrap,
            "group.id": group,
            "enable.auto.commit": False,
            "socket.timeout.ms": int(timeout * 1000),
        }
    )
    try:
        meta = c.list_topics(topic, timeout=timeout)
        parts = [TopicPartition(topic, p) for p in meta.topics[topic].partitions]
        lag: dict[int, int] = {}
        for tp in c.committed(parts, timeout=timeout):
            low, high = c.get_watermark_offsets(tp, timeout=timeout)
            pos = tp.offset if tp.offset >= 0 else low
            lag[tp.partition] = max(high - pos, 0)
        return lag
    finally:
        c.close()
