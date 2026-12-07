from fastapi import APIRouter, Response, status

from app.db import get_db

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> dict[str, str]:
    """Liveness: the API process is up."""
    return {"status": "ok"}


@router.get("/health/ready")
async def ready(response: Response) -> dict[str, str]:
    """Readiness: MongoDB is reachable."""
    try:
        await get_db().command("ping")
    except Exception as exc:  # noqa: BLE001 - report any connection failure
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"status": "error", "mongo": type(exc).__name__}
    return {"status": "ok", "mongo": "ok"}
