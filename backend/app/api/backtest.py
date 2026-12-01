from fastapi import APIRouter, HTTPException

from app.db import get_db
from app.schemas.backtest import BacktestRequest, BacktestResponse
from app.services.backtest import BacktestError, run_backtest

router = APIRouter(tags=["backtest"])


@router.post("/backtest", response_model=BacktestResponse)
async def backtest(req: BacktestRequest) -> BacktestResponse:
    try:
        return await run_backtest(get_db(), req)
    except BacktestError as exc:
        raise HTTPException(422, str(exc)) from exc
