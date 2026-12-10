"""Wraps AiZynthFinder.

The import is lazy and goes through a factory, for two reasons: the model
takes seconds to build and should be built once, and the tests must run
without AiZynthFinder installed, which they otherwise could not, since it
needs Python 3.10 to 3.12.

One search runs at a time per process. AiZynthFinder keeps the search state
on the instance, so concurrent searches would read each other's trees. Scale
by running more worker replicas, not more threads.
"""

from __future__ import annotations

import math
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

MISSING_MODEL = (
    "No retrosynthesis model is configured. Download the public data with "
    "`download_public_data /models` and set AIZYNTH_CONFIG_PATH to the "
    "config.yml it writes."
)


class ModelUnavailable(RuntimeError):
    """Raised when a search is asked for but no model is loaded."""


@dataclass(slots=True)
class SearchResult:
    """What one search produced.

    Attributes:
        trees: Route trees, exactly as AiZynthFinder serialises them. The
            API parses these; the worker does not interpret them.
        scores: One score per tree, or None where the tool gave none.
        search_time_s: Wall clock time for the search.
    """

    trees: list[dict[str, Any]]
    scores: list[float | None]
    search_time_s: float


def json_safe(value: Any) -> Any:
    """Make a value safe to put on the wire.

    The model leaves numpy scalars in the route metadata, which the JSON
    encoder refuses. Anything that cannot be described becomes None rather
    than failing the whole response.
    """
    if value is None or isinstance(value, (str, bool)):
        return value
    if isinstance(value, int) and not isinstance(value, bool):
        return int(value)
    if isinstance(value, float):
        return None if math.isnan(value) or math.isinf(value) else float(value)
    if isinstance(value, dict):
        return {str(k): json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [json_safe(v) for v in value]
    # numpy scalars and anything else that can describe itself as a number.
    for cast in (int, float):
        try:
            item = getattr(value, "item", None)
            if callable(item):
                return json_safe(item())
            return cast(value)  # type: ignore[arg-type]
        except (TypeError, ValueError):
            continue
    return None


def _score_of(entry: Any) -> float | None:
    """A route's score, whether the tool gave a number or a named set."""
    value = json_safe(entry)
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, dict):
        for item in value.values():
            if isinstance(item, (int, float)):
                return float(item)
    return None


class RouteFinder:
    """Builds the model once, then runs searches against it.

    Args:
        config_path: AiZynthFinder's config.yml.
        finder_factory: Builds the finder. Injected in tests, and so the
            import happens only where it can succeed.
        route_limit: Hard ceiling on routes returned.
    """

    def __init__(
        self,
        config_path: str | None,
        finder_factory: Callable[[], Any] | None = None,
        route_limit: int = 25,
    ) -> None:
        self._config_path = config_path
        self._factory = finder_factory
        self._route_limit = route_limit
        self._finder: Any | None = None
        self._lock = threading.Lock()

    @property
    def ready(self) -> bool:
        """True when a model is configured, whether or not it is built yet."""
        return bool(self._config_path) or self._factory is not None

    def _build(self) -> Any:
        if self._factory is not None:
            return self._factory()
        if not self._config_path:
            raise ModelUnavailable(MISSING_MODEL)
        from aizynthfinder.aizynthfinder import AiZynthFinder

        return AiZynthFinder(configfile=self._config_path)

    def load(self) -> None:
        """Build the model now, so the first request does not pay for it."""
        with self._lock:
            if self._finder is None:
                self._finder = self._build()

    def search(self, smiles: str, max_routes: int | None = None) -> SearchResult:
        """Search for routes to one target.

        Args:
            smiles: The target structure.
            max_routes: How many routes to keep.

        Returns:
            The trees and their scores.

        Raises:
            ModelUnavailable: If no model is configured.
        """
        if not self.ready:
            raise ModelUnavailable(MISSING_MODEL)

        keep = min(max_routes or self._route_limit, self._route_limit)

        # One search at a time: the finder holds the search state.
        with self._lock:
            if self._finder is None:
                self._finder = self._build()
            finder = self._finder

            started = time.perf_counter()
            finder.target_smiles = smiles
            finder.tree_search()
            finder.build_routes()
            elapsed = time.perf_counter() - started

            trees = list(getattr(finder.routes, "dicts", None) or [])[:keep]
            raw_scores = list(getattr(finder.routes, "scores", None) or [])

        scores = [_score_of(raw_scores[i]) if i < len(raw_scores) else None for i in range(len(trees))]
        return SearchResult(
            trees=[json_safe(tree) for tree in trees],
            scores=scores,
            search_time_s=round(elapsed, 3),
        )
