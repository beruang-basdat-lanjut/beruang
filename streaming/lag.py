"""Consumer-group lag on a topic (used by the pipeline and the Pipeline Monitor)."""

from confluent_kafka import Consumer, TopicPartition


def consumer_lag(bootstrap: str, topic: str, group: str) -> dict[int, int]:
    """Lag per partition = end offset - committed offset (whole partition if never committed)."""
    c = Consumer({"bootstrap.servers": bootstrap, "group.id": group, "enable.auto.commit": False})
    try:
        meta = c.list_topics(topic, timeout=10)
        partitions = [TopicPartition(topic, p) for p in meta.topics[topic].partitions]
        committed = c.committed(partitions, timeout=10)
        lag: dict[int, int] = {}
        for tp in committed:
            low, high = c.get_watermark_offsets(tp, timeout=10)
            pos = tp.offset if tp.offset >= 0 else low
            lag[tp.partition] = max(high - pos, 0)
        return lag
    finally:
        c.close()
