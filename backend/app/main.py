from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import backtest, health, instruments, market, pipeline, instrument_detail
from app.config import get_settings
from app.db import close_client


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    await close_client()


app = FastAPI(title="Beruang API", version="0.1.0", lifespan=lifespan)

origins = get_settings().cors_origin_list
if origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

api = APIRouter(prefix="/api")
api.include_router(health.router)
api.include_router(instruments.router)
api.include_router(instrument_detail.router)
api.include_router(market.router)
api.include_router(pipeline.router)
api.include_router(backtest.router)
app.include_router(api)
