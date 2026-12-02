"""Service health and readiness endpoints."""

from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from worksphere_analytics import __version__
from worksphere_analytics.processors import open_storage
from worksphere_analytics.utils.exceptions import StorageError

router = APIRouter(tags=["Health"])


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


@router.get(
    "/health",
    response_model=HealthResponse,
)
def health() -> HealthResponse:
    """Check whether the application is running."""

    return HealthResponse(
        status="healthy",
        service="worksphere-analytics",
        version=__version__,
    )


@router.get(
    "/ready",
    response_model=HealthResponse,
)
def readiness() -> HealthResponse:
    """Verify that temporary analytics storage is usable."""

    try:
        with open_storage(UUID(int=0)) as storage:
            storage.count_tasks()
            storage.commit()

    except StorageError:
        raise HTTPException(
            status_code=503,
            detail="Service unavailable.",
        ) from None

    return HealthResponse(
        status="ready",
        service="worksphere-analytics",
        version=__version__,
    )
