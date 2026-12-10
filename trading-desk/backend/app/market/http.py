"""Shared HTTP client with per-source rate limits and health tracking.

Every source reports its health so the UI can show data as unavailable instead of
inventing numbers.
"""
import asyncio
import time
from dataclasses import dataclass, field

import httpx

from ..config import get_settings


@dataclass
class SourceStatus:
    name: str
    description: str
    ok: bool | None = None  # None = never tried
    last_success: float | None = None
    last_error: str | None = None
    last_error_at: float | None = None
    calls: int = 0
    failures: int = 0
    configured: bool = True

    def as_dict(self) -> dict:
        return {
            "name": self.name, "description": self.description, "ok": self.ok, "configured": self.configured,
            "last_success": self.last_success, "last_error": self.last_error, "last_error_at": self.last_error_at,
            "calls": self.calls, "failures": self.failures,
            "stale_seconds": (time.time() - self.last_success) if self.last_success else None,
        }


class RateLimiter:
    def __init__(self, per_minute: int) -> None:
        self.interval = 60.0 / max(per_minute, 1)
        self._next = 0.0
        self._lock = asyncio.Lock()

    async def wait(self) -> None:
        async with self._lock:
            now = time.monotonic()
            delay = self._next - now
            if delay > 0:
                await asyncio.sleep(delay)
            self._next = max(now, self._next) + self.interval


class SourceUnavailable(Exception):
    pass


class Source:
    def __init__(self, name: str, description: str, per_minute: int) -> None:
        self.status = SourceStatus(name, description)
        self.limiter = RateLimiter(per_minute)

    async def get_json(self, client: httpx.AsyncClient, url: str, params: dict | None = None, allow_404: bool = False):
        await self.limiter.wait()
        self.status.calls += 1
        try:
            r = await client.get(url, params=params, headers={"accept": "application/json"})
            if r.status_code == 404 and allow_404:
                self._ok()
                return None
            if r.status_code == 429:
                # back off this source for a while
                self.limiter._next = time.monotonic() + 30
                raise SourceUnavailable(f"{self.status.name}: rate limited (429)")
            r.raise_for_status()
            data = r.json()
            self._ok()
            return data
        except SourceUnavailable as e:
            self._fail(str(e))
            raise
        except Exception as e:  # network, decode, http errors
            msg = f"{type(e).__name__}: {e}"[:300]
            self._fail(msg)
            raise SourceUnavailable(f"{self.status.name}: {msg}") from e

    def _ok(self) -> None:
        self.status.ok = True
        self.status.last_success = time.time()

    def _fail(self, msg: str) -> None:
        self.status.ok = False
        self.status.failures += 1
        self.status.last_error = msg
        self.status.last_error_at = time.time()


_client: httpx.AsyncClient | None = None


def client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=get_settings().http_timeout,
                                    headers={"user-agent": "ai-trading-desk/0.1 (paper trading research)"})
    return _client


async def close() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None
