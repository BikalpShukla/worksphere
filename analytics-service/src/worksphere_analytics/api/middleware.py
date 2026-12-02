"""Bound incoming HTTP request bodies."""

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from worksphere_analytics.api.config import get_settings


class RequestSizeLimitMiddleware:
    """Reject oversized requests before JSON parsing."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def reject(
        self,
        scope: Scope,
        receive: Receive,
        send: Send,
        status_code: int,
        code: str,
        message: str,
    ) -> None:
        response = JSONResponse(
            status_code=status_code,
            content={
                "error": {
                    "code": code,
                    "message": message,
                }
            },
        )

        await response(scope, receive, send)

    async def __call__(
        self,
        scope: Scope,
        receive: Receive,
        send: Send,
    ) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        limit = get_settings().max_request_bytes

        headers = dict(scope.get("headers", []))

        content_length = headers.get(b"content-length")

        if content_length is not None:
            try:
                declared_size = int(content_length)

                if declared_size < 0:
                    raise ValueError

            except ValueError:
                await self.reject(
                    scope,
                    receive,
                    send,
                    400,
                    "INVALID_CONTENT_LENGTH",
                    "Invalid content length.",
                )
                return

            if declared_size > limit:
                await self.reject(
                    scope,
                    receive,
                    send,
                    413,
                    "PAYLOAD_TOO_LARGE",
                    "Request payload is too large.",
                )
                return

        if scope["method"] not in {"POST", "PUT", "PATCH"}:
            await self.app(scope, receive, send)
            return

        body = bytearray()

        while True:
            message = await receive()

            if message["type"] == "http.disconnect":
                return

            chunk = message.get("body", b"")

            if len(body) + len(chunk) > limit:
                await self.reject(
                    scope,
                    receive,
                    send,
                    413,
                    "PAYLOAD_TOO_LARGE",
                    "Request payload is too large.",
                )
                return

            body.extend(chunk)

            if not message.get("more_body", False):
                break

        buffered_body = bytes(body)
        del body

        delivered = False

        async def replay() -> Message:
            nonlocal delivered

            if not delivered:
                delivered = True

                return {
                    "type": "http.request",
                    "body": buffered_body,
                    "more_body": False,
                }

            return await receive()

        await self.app(scope, replay, send)
