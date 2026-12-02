"""FastAPI analytics service configuration."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import (
    BaseSettings,
    SettingsConfigDict,
)


class Settings(BaseSettings):
    """Environment-based service configuration."""

    model_config = SettingsConfigDict(
        env_prefix="ANALYTICS_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "WorkSphere Analytics API"

    environment: Literal[
        "development",
        "test",
        "production",
    ] = "development"

    service_api_key: SecretStr

    max_task_records: int = Field(
        default=10000,
        ge=1,
        le=100000,
    )

    max_activity_records: int = Field(
        default=20000,
        ge=1,
        le=200000,
    )
    max_request_bytes: int = Field(
        default=16 * 1024 * 1024,
        ge=1024,
        le=128 * 1024 * 1024,
    )

    @field_validator("service_api_key")
    @classmethod
    def validate_service_key(
        cls,
        value: SecretStr,
    ) -> SecretStr:
        secret = value.get_secret_value()

        if len(secret) < 32:
            raise ValueError("Service API key must contain at least 32 characters.")

        if not secret.isascii() or not secret.isalnum():
            raise ValueError("Service API key must be ASCII alphanumeric.")

        return value


@lru_cache
def get_settings() -> Settings:
    """Return cached service configuration."""

    return Settings()  # type: ignore[call-arg]
