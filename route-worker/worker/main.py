"""The retrosynthesis worker.

A thin HTTP service around AiZynthFinder. It runs on Python 3.12, which the
main API cannot, and it returns route trees without interpreting them: the
API owns the parsing and the feasibility judgement, so there is one place
where that logic lives.

It holds no manuscript text. It receives one structure and returns routes.
"""

from __future__ import annotations

import hmac
import logging
from collections.abc import Callable
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from worker.finder import MISSING_MODEL, ModelUnavailable, RouteFinder
from worker.settings import Settings

logger = logging.getLogger("sanjeevani.route-worker")


class RouteRequest(BaseModel):
    smiles: str = Field(min_length=1, max_length=4000)
    max_routes: int | None = Field(default=None, ge=1, le=25)


class RouteResponse(BaseModel):
    trees: list[dict[str, Any]]
    scores: list[float | None]
    search_time_s: float


def _valid_structure(smiles: str) -> bool:
    """Check the target before spending a tree search on it."""
    try:
        from rdkit import Chem, RDLogger

        RDLogger.DisableLog("rdApp.*")
        return Chem.MolFromSmiles(smiles) is not None
    except ImportError:
        # RDKit ships with AiZynthFinder; without it, let the search decide.
        return True


def create_app(settings: Settings | None = None, finder_factory: Callable[[], Any] | None = None) -> FastAPI:
    """Build the worker app.

    Args:
        settings: Configuration. Read from the environment when omitted.
        finder_factory: Builds the AiZynthFinder instance. Injected in tests.
    """
    config = settings or Settings()
    finder = RouteFinder(
        config_path=config.config_path,
        finder_factory=finder_factory,
        route_limit=config.route_limit,
        expansion_policy=config.expansion_policy,
        filter_policy=config.filter_policy,
        stock=config.stock,
    )

    application = FastAPI(
        title="Sanjeevani route worker",
        version="0.1.0",
        summary="Retrosynthesis search, so the API does not have to run AiZynthFinder.",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    async def require_token(x_internal_token: Annotated[str | None, Header()] = None) -> None:
        if not config.internal_token:
            return
        if not x_internal_token or not hmac.compare_digest(x_internal_token, config.internal_token):
            raise HTTPException(401, "missing or invalid internal token")

    @application.get("/health")
    async def health() -> dict[str, object]:
        """Open, so a load balancer can reach it."""
        if not finder.ready:
            return {"status": "no_model", "message": MISSING_MODEL, "config_path": None}
        return {"status": "ok", "message": "", "config_path": config.config_path}

    @application.post("/routes", response_model=RouteResponse, dependencies=[Depends(require_token)])
    async def routes(request: RouteRequest) -> RouteResponse:
        """Search for routes to one target structure."""
        smiles = request.smiles.strip()
        if not smiles:
            raise HTTPException(422, "No structure was sent.")
        if not _valid_structure(smiles):
            raise HTTPException(422, f"That structure could not be read: {smiles[:80]!r}")

        try:
            # The search blocks, so it runs off the event loop.
            import anyio

            result = await anyio.to_thread.run_sync(finder.search, smiles, request.max_routes)
        except ModelUnavailable as exc:
            raise HTTPException(503, str(exc)) from exc
        except Exception as exc:
            # The model's own errors name file paths and internals, so the
            # caller gets a plain message and the detail goes to the log.
            logger.exception("route search failed")
            raise HTTPException(502, "The route search failed. The worker logged the reason.") from exc

        return RouteResponse(trees=result.trees, scores=result.scores, search_time_s=result.search_time_s)

    @application.on_event("startup")
    async def _warm() -> None:
        """Build the model at startup, so the first search is not the slow one."""
        if finder.ready:
            try:
                finder.load()
                logger.info("retrosynthesis model loaded")
            except Exception:
                logger.exception("could not load the retrosynthesis model at startup")

    return application


app = create_app()
