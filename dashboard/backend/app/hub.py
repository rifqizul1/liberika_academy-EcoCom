"""Fan-out of real-time events to connected dashboard WebSocket clients."""

import asyncio
from typing import Any

from fastapi import WebSocket


class Hub:
    def __init__(self) -> None:
        self._clients: set[WebSocket] = set()

    def add(self, ws: WebSocket) -> None:
        self._clients.add(ws)

    def remove(self, ws: WebSocket) -> None:
        self._clients.discard(ws)

    async def broadcast(self, type_: str, data: Any) -> None:
        if not self._clients:
            return
        message = {"type": type_, "data": data}
        clients = list(self._clients)
        results = await asyncio.gather(*(c.send_json(message) for c in clients), return_exceptions=True)
        for client, result in zip(clients, results):
            if isinstance(result, Exception):
                self.remove(client)
