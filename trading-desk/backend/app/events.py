"""In-process event bus that fans out to WebSocket clients."""
import asyncio
import json
from datetime import datetime
from typing import Any

from fastapi import WebSocket


def _default(o: Any):
    if isinstance(o, datetime):
        return o.isoformat()
    return str(o)


class EventBus:
    def __init__(self) -> None:
        self._clients: set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        async with self._lock:
            self._clients.add(ws)

    async def disconnect(self, ws: WebSocket) -> None:
        async with self._lock:
            self._clients.discard(ws)

    @property
    def client_count(self) -> int:
        return len(self._clients)

    async def publish(self, event_type: str, data: Any) -> None:
        msg = json.dumps({"type": event_type, "data": data}, default=_default)
        dead = []
        for ws in list(self._clients):
            try:
                await ws.send_text(msg)
            except Exception:
                dead.append(ws)
        if dead:
            async with self._lock:
                for ws in dead:
                    self._clients.discard(ws)


bus = EventBus()
