"""WorkSphere FastAPI analytics application."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI

from worksphere_analytics import __version__
from worksphere_analytics.api.config import get_settings
from worksphere_analytics.api.errors import (
    register_error_handlers,
)
from worksphere_analytics.api.middleware import (
    RequestSizeLimitMiddleware,
)
from worksphere_analytics.api.routes.analytics import (
    router as analytics_router,
)
from worksphere_analytics.api.routes.health import (
    router as health_router,
)
from worksphere_analytics.api.security import (
    require_service_auth,
)


@asynccontextmanager
async def lifespan(
    app: FastAPI,
) -> AsyncIterator[None]:
    get_settings()

    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="WorkSphere Analytics API",
        version=__version__,
        description=("Internal project and productivity analytics service."),
        debug=False,
        lifespan=lifespan,
    )

    register_error_handlers(app)

    app.include_router(health_router)
    app.include_router(analytics_router)
    app.add_middleware(RequestSizeLimitMiddleware)

    @app.get(
        "/api/v1/analytics/status",
        tags=["Analytics"],
        dependencies=[Depends(require_service_auth)],
    )
    def analytics_status() -> dict[str, str]:
        return {"status": "available"}

    return app


app = create_app()
