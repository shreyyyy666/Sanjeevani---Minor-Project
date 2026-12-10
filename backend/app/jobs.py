"""Bounded, expiring job store (security review M3).

Job state holds manuscript-derived data, so it must not grow without limit
or live forever. Oldest jobs are evicted first; expired jobs vanish on read.

Still in-process: it does not survive a restart and is not shared across
instances. Postgres replaces it before scaling out (docs/architecture.md).
"""

from __future__ import annotations

import time
from collections import OrderedDict
from typing import Generic, TypeVar

T = TypeVar("T")


class JobStore(Generic[T]):
    """An LRU map with a time-to-live per entry."""

    def __init__(self, *, max_jobs: int, ttl_s: float) -> None:
        self._max = max_jobs
        self._ttl = ttl_s
        self._items: OrderedDict[str, tuple[float, T]] = OrderedDict()

    def put(self, key: str, value: T, *, now: float | None = None) -> None:
        stamp = time.monotonic() if now is None else now
        self._items[key] = (stamp, value)
        self._items.move_to_end(key)
        while len(self._items) > self._max:
            self._items.popitem(last=False)

    def get(self, key: str, *, now: float | None = None) -> T | None:
        entry = self._items.get(key)
        if entry is None:
            return None
        stamp, value = entry
        current = time.monotonic() if now is None else now
        if current - stamp > self._ttl:
            del self._items[key]
            return None
        return value

    def clear(self) -> None:
        self._items.clear()

    def __len__(self) -> int:
        return len(self._items)
