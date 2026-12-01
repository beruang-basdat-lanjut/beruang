from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongo_uri: str = "mongodb://localhost:27017"
    mongo_db: str = "beruang"
    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_topic_prices: str = "prices.eod"
    kafka_group_id: str = "prices-loader"
    # Comma-separated; empty means same-origin only (frontend proxies /api via nginx).
    cors_origins: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
