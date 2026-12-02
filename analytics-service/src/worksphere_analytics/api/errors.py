"""Safe API error handling."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from worksphere_analytics.utils.exceptions import (
    AnalyticsError,
    StorageError,
    TenantScopeError,
)


async def validation_error_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Invalid request payload.",
            }
        },
    )


async def http_error_handler(
    request: Request,
    exc: HTTPException,
) -> JSONResponse:
    messages = {
        401: "Invalid service credentials.",
        403: "Access denied.",
        404: "Resource not found.",
        405: "Method not allowed.",
        413: "Request payload is too large.",
        503: "Service unavailable.",
    }

    return JSONResponse(
        status_code=exc.status_code,
        headers=exc.headers,
        content={
            "error": {
                "code": f"HTTP_{exc.status_code}",
                "message": messages.get(
                    exc.status_code,
                    "Request failed.",
                ),
            }
        },
    )


async def analytics_error_handler(
    request: Request,
    exc: AnalyticsError,
) -> JSONResponse:
    if isinstance(exc, TenantScopeError):
        status_code = 403
        code = "TENANT_SCOPE_ERROR"
        message = "Record organization mismatch."

    elif isinstance(exc, StorageError):
        status_code = 503
        code = "STORAGE_UNAVAILABLE"
        message = "Analytics storage unavailable."

    else:
        status_code = 422
        code = "ANALYTICS_ERROR"
        message = "Unable to process analytics records."

    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": code,
                "message": message,
            }
        },
    )


async def unexpected_error_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred.",
            }
        },
    )


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(
        RequestValidationError,
        validation_error_handler,  # type: ignore[arg-type]
    )

    app.add_exception_handler(
        HTTPException,
        http_error_handler,  # type: ignore[arg-type]
    )

    app.add_exception_handler(
        AnalyticsError,
        analytics_error_handler,  # type: ignore[arg-type]
    )

    app.add_exception_handler(
        Exception,
        unexpected_error_handler,
    )
