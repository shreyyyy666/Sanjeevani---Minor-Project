"""Where routes come from.

The retrosynthesis itself is AiZynthFinder's job (MIT licensed, runs
locally, no data leaves the machine). This module is the boundary: it hands
a target to the tool and turns what comes back into `SynthesisRoute`s.

**AiZynthFinder needs Python 3.10 to 3.12**, so it cannot be imported into
an API running on 3.13. It belongs in its own worker image, which is why
the adapter takes a `finder_factory` rather than importing at module load.
Set `SANJEEVANI_ROUTE_BACKEND=aizynthfinder` and
`SANJEEVANI_AIZYNTHFINDER_CONFIG=/path/to/config.yml` there.

With no backend configured the product says so. It never invents a route,
and never reads "no route found" as "this cannot be made".
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from enum import StrEnum
from typing import TYPE_CHECKING
from functools import lru_cache
from typing import Any, Protocol

from app.config import get_settings
from app.routes.tree import RouteParseError, SynthesisRoute, parse_route_tree

if TYPE_CHECKING:  # pragma: no cover
    import httpx

logger = logging.getLogger("sanjeevani.routes")

NOT_CONFIGURED_MESSAGE = (
    "Route search is not configured on this deployment. Start the route worker "
    "(route-worker/, Python 3.12 with AiZynthFinder), then set "
    "SANJEEVANI_ROUTE_BACKEND=worker and SANJEEVANI_ROUTE_WORKER_URL to its "
    "address. The worker needs its model files: `download_public_data /models`."
)
WORKER_UNREACHABLE = (
    "The route worker could not be reached. It may still be loading its model, "
    "which takes about a minute from cold."
)
WORKER_FAILED = "The route worker could not complete the search."
WORKER_CONFUSED = "The route worker's reply did not make sense, so nothing is being shown."


class RouteSearchStatus(StrEnum):
    READY = "ready"
    NOT_CONFIGURED = "not_configured"


class SearchUnavailable(RuntimeError):
    """Raised when a route search is asked for but cannot be run."""


class RouteSearchBackend(Protocol):
    """Anything that can propose routes to a target."""

    status: RouteSearchStatus

    def find_routes(self, smiles: str) -> list[SynthesisRoute]:
        """Return candidate routes, best first."""


class NullBackend:
    """The honest default: no search, and it says so."""

    status = RouteSearchStatus.NOT_CONFIGURED

    def find_routes(self, smiles: str) -> list[SynthesisRoute]:
        raise SearchUnavailable(NOT_CONFIGURED_MESSAGE)


def _score_of(entry: Any) -> float | None:
    """AiZynthFinder scores a route as a dict of named scores, or a number."""
    if isinstance(entry, (int, float)):
        return float(entry)
    if isinstance(entry, dict):
        for value in entry.values():
            if isinstance(value, (int, float)):
                return float(value)
    return None


class AiZynthFinderBackend:
    """Adapter over AiZynthFinder's Python API.

    Args:
        config_path: Path to its config.yml, which names the policy model
            and the stock files.
        finder_factory: Builds the finder. Injected so the adapter can be
            tested, and so the import only happens where it can succeed.
    """

    status = RouteSearchStatus.READY

    def __init__(
        self,
        config_path: str | None = None,
        finder_factory: Callable[[], Any] | None = None,
    ) -> None:
        self._config_path = config_path
        self._finder_factory = finder_factory

    def _finder(self) -> Any:
        if self._finder_factory is not None:
            return self._finder_factory()
        try:
            from aizynthfinder.aizynthfinder import AiZynthFinder
        except ImportError as exc:  # pragma: no cover - depends on the image
            raise SearchUnavailable(NOT_CONFIGURED_MESSAGE) from exc
        return AiZynthFinder(configfile=self._config_path)

    def find_routes(self, smiles: str) -> list[SynthesisRoute]:
        """Search for routes to one target.

        Args:
            smiles: The target structure.

        Returns:
            Parsed routes, in the order AiZynthFinder ranked them. An empty
            list means the search found nothing, which is not the same as
            the molecule being impossible to make.
        """
        finder = self._finder()
        finder.target_smiles = smiles
        finder.tree_search()
        finder.build_routes()

        trees = list(getattr(finder.routes, "dicts", []) or [])
        scores = list(getattr(finder.routes, "scores", []) or [])

        routes: list[SynthesisRoute] = []
        for index, tree in enumerate(trees):
            score = _score_of(scores[index]) if index < len(scores) else None
            routes.append(parse_route_tree(tree, score=score))
        return routes


class HttpRouteBackend:
    """Talks to the route worker over HTTP.

    The worker runs AiZynthFinder on Python 3.12, which this process cannot.
    It returns route trees and nothing else: the parsing and the feasibility
    judgement stay here, so there is one place where they live.

    Args:
        base_url: Where the worker listens.
        token: Shared secret, sent as X-Internal-Token.
        timeout_s: Ceiling for one search.
        client_factory: Builds the HTTP client. Injected in tests.
    """

    status = RouteSearchStatus.READY

    def __init__(
        self,
        base_url: str,
        token: str | None = None,
        timeout_s: float = 150.0,
        client_factory: Callable[[float], "httpx.Client"] | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._token = token
        self._timeout_s = timeout_s
        self._client_factory = client_factory

    def _client(self) -> "httpx.Client":
        if self._client_factory is not None:
            return self._client_factory(self._timeout_s)
        import httpx

        return httpx.Client(timeout=self._timeout_s)

    def find_routes(self, smiles: str) -> list[SynthesisRoute]:
        """Ask the worker for routes to one target.

        Returns:
            Parsed routes, best first. An empty list means the search found
            nothing, not that the molecule cannot be made.

        Raises:
            SearchUnavailable: If the worker cannot be reached, has no model,
                or answered with something unusable.
        """
        import httpx

        headers = {"content-type": "application/json"}
        if self._token:
            headers["x-internal-token"] = self._token

        try:
            with self._client() as client:
                response = client.post(
                    f"{self._base_url}/routes", json={"smiles": smiles}, headers=headers
                )
        except httpx.HTTPError as exc:
            logger.error("route worker unreachable: %s", type(exc).__name__)
            raise SearchUnavailable(WORKER_UNREACHABLE) from exc

        if response.status_code == 503:
            # The worker knows exactly what is missing, so pass that through.
            raise SearchUnavailable(_detail_of(response) or NOT_CONFIGURED_MESSAGE)
        if response.status_code >= 400:
            logger.error("route worker returned %s", response.status_code)
            raise SearchUnavailable(WORKER_FAILED)

        try:
            body = response.json()
            trees = list(body["trees"])
            scores = list(body.get("scores") or [])
        except (ValueError, KeyError, TypeError) as exc:
            logger.error("route worker sent an unreadable body")
            raise SearchUnavailable(WORKER_CONFUSED) from exc

        routes: list[SynthesisRoute] = []
        for index, tree in enumerate(trees):
            score = scores[index] if index < len(scores) else None
            try:
                routes.append(parse_route_tree(tree, score=score if isinstance(score, (int, float)) else None))
            except RouteParseError as exc:
                logger.error("route worker sent a tree that is not a route: %s", exc)
                raise SearchUnavailable(WORKER_CONFUSED) from exc
        return routes


def _detail_of(response: "httpx.Response") -> str:
    try:
        detail = response.json().get("detail")
    except ValueError:
        return ""
    return detail if isinstance(detail, str) else ""


def resolve_backend(name: str | None = None, config_path: str | None = None) -> RouteSearchBackend:
    """Build the backend named in the configuration.

    Args:
        name: Backend name. Defaults to the configured one.
        config_path: AiZynthFinder config path, when that backend is used.

    Returns:
        The backend.

    Raises:
        ValueError: If the name is not one this build knows.
    """
    settings = get_settings()
    chosen = (name or settings.route_backend or "none").strip().lower()

    if chosen in {"none", "", "null"}:
        return NullBackend()
    if chosen == "worker":
        if not settings.route_worker_url:
            # Named but not addressed: that is not configured, not broken.
            return NullBackend()
        return HttpRouteBackend(
            base_url=settings.route_worker_url,
            token=settings.route_worker_token,
            timeout_s=settings.route_worker_timeout_s,
        )
    if chosen == "aizynthfinder":
        return AiZynthFinderBackend(config_path or settings.aizynthfinder_config)
    raise ValueError(f"unknown route search backend: {chosen!r}")


@lru_cache(maxsize=1)
def get_backend() -> RouteSearchBackend:
    """The process wide backend."""
    return resolve_backend()
