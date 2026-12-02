"""Service-to-service authentication."""

from hmac import compare_digest
from typing import Annotated

from fastapi import Depends, HTTPException, Security
from fastapi.security import APIKeyHeader

from worksphere_analytics.api.config import (
    Settings,
    get_settings,
)

service_key_header = APIKeyHeader(
    name="X-Service-Key",
    auto_error=False,
)


def require_service_auth(
    provided_key: Annotated[
        str | None,
        Security(service_key_header),
    ],
    settings: Annotated[
        Settings,
        Depends(get_settings),
    ],
) -> None:
    """Authenticate internal service requests."""

    expected_key = settings.service_api_key.get_secret_value()

    if (
        provided_key is None
        or len(provided_key) > 256
        or not compare_digest(
            provided_key.encode("utf-8"),
            expected_key.encode("utf-8"),
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid service credentials.",
        )
