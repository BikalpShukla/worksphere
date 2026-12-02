"""Protected analytics API endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends

from worksphere_analytics.api.config import (
    Settings,
    get_settings,
)
from worksphere_analytics.api.schemas.analytics import (
    AnalyticsRequest,
    CycleTimeResponse,
    DeliveryResponse,
    ProjectHealthResponse,
    WorkloadResponse,
)
from worksphere_analytics.api.security import (
    require_service_auth,
)
from worksphere_analytics.api.services.analytics import (
    cycle_time,
    delivery,
    project_health,
    workload,
)

router = APIRouter(
    prefix="/api/v1/analytics",
    tags=["Analytics"],
    dependencies=[Depends(require_service_auth)],
)

ServiceSettings = Annotated[
    Settings,
    Depends(get_settings),
]


@router.post(
    "/project-health",
    response_model=ProjectHealthResponse,
)
def get_project_health(
    payload: AnalyticsRequest,
    settings: ServiceSettings,
) -> ProjectHealthResponse:
    return project_health(payload, settings)


@router.post(
    "/workload",
    response_model=WorkloadResponse,
)
def get_workload(
    payload: AnalyticsRequest,
    settings: ServiceSettings,
) -> WorkloadResponse:
    return workload(payload, settings)


@router.post(
    "/cycle-time",
    response_model=CycleTimeResponse,
)
def get_cycle_time(
    payload: AnalyticsRequest,
    settings: ServiceSettings,
) -> CycleTimeResponse:
    return cycle_time(payload, settings)


@router.post(
    "/delivery",
    response_model=DeliveryResponse,
)
def get_delivery(
    payload: AnalyticsRequest,
    settings: ServiceSettings,
) -> DeliveryResponse:
    return delivery(payload, settings)
