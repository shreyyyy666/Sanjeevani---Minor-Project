"""HTTP API.

Runs are stateful and slow, and pause for human structure confirmation, so
the API is job-shaped: submit -> poll -> confirm -> analyse -> report.

Hardening from the security review (docs/memory.md):
  H1  uploads streamed with a hard cap; PDFs checked by magic bytes; an
      internal token required when configured.
  H2  parsing runs off the event loop, with a timeout and a page cap.
  M3  jobs bounded and expiring; manuscript text dropped after the report.
  L4  /analyse refuses to run twice.
  I2  OpenAPI docs hidden outside development.
"""

from __future__ import annotations

import asyncio
import hmac
import logging
import tempfile
import uuid
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Annotated, Any, TypeVar

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.chem.detect import detect_molecules
from app.chem.profile import profile_molecule
from app.chem.structures import StructureError
from app.config import get_settings, validate_settings
from app.ingest.documents import ParsedDocument, parse_pdf, parse_text
from app.jobs import JobStore
from app.legal.clock import DisclosureKind, assess_window
from app.pipeline import (
    AnalysisState,
    Stage,
    cleanup,
    confirm_structure,
    forget_document,
    run_clock,
    run_extraction,
    run_report,
    run_search,
)
from app.rag.embeddings import get_embedder
from app.rag.store import PriorArtStore
from app.routes.backends import RouteSearchStatus, SearchUnavailable, get_backend as get_route_backend
from app.routes.feasibility import assess_route

T = TypeVar("T")
logger = logging.getLogger("sanjeevani.api")

PDF_MAGIC = b"%PDF-"
READ_CHUNK = 64 * 1024


class ParseTimeout(RuntimeError):
    """Raised when parsing a document takes longer than allowed."""


async def run_blocking(fn: Callable[..., T], *args: Any, timeout_s: float) -> T:
    """Run CPU-bound work in a thread so the event loop stays responsive.

    The thread can't be killed on timeout, but the request is released and
    the caller gets a clean error instead of a hung API.
    """
    try:
        return await asyncio.wait_for(asyncio.to_thread(fn, *args), timeout=timeout_s)
    except TimeoutError as exc:
        raise ParseTimeout(f"parsing took longer than {timeout_s:.0f}s") from exc


JOBS: JobStore[AnalysisState] = JobStore(
    max_jobs=get_settings().max_jobs, ttl_s=get_settings().job_ttl_s
)
_store: PriorArtStore | None = None


def _get_store() -> PriorArtStore:
    global _store
    if _store is None:
        _store = PriorArtStore()
    return _store


async def require_internal_token(x_internal_token: Annotated[str | None, Header()] = None) -> None:
    """Reject callers other than the frontend proxy, when a token is configured."""
    expected = get_settings().internal_token
    if not expected:
        return
    if not x_internal_token or not hmac.compare_digest(x_internal_token, expected):
        raise HTTPException(401, "missing or invalid internal token")


async def read_capped(upload: UploadFile, max_bytes: int) -> bytes:
    """Read an upload in chunks, stopping as soon as it exceeds the cap."""
    buffer = bytearray()
    while chunk := await upload.read(READ_CHUNK):
        buffer.extend(chunk)
        if len(buffer) > max_bytes:
            raise HTTPException(413, f"file is larger than {max_bytes // (1024 * 1024)} MB")
    return bytes(buffer)


def _count_pages(path: Path) -> int:
    import pymupdf

    with pymupdf.open(str(path)) as doc:
        return doc.page_count


# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------


class ClockRequest(BaseModel):
    disclosure: DisclosureKind
    disclosure_date: date | None = None
    provisional_filed_on: date | None = None


class ClockResponse(BaseModel):
    urgency: str
    india_deadline: date | None
    days_remaining: int | None
    foreign_rights_available: bool
    recommended_action: str
    caveats: list[str]


class StructureToConfirm(BaseModel):
    label: str
    smiles: str
    source: str
    confirmed: bool
    inchikey: str


class JobStatus(BaseModel):
    job_id: str
    stage: Stage
    urgency: str | None = None
    structures_to_confirm: list[StructureToConfirm] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)
    report: dict | None = None


class DetectRequest(BaseModel):
    text: str = Field(min_length=1, max_length=200_000)


class ProfileRequest(BaseModel):
    """A structure, or a name for OPSIN to convert."""

    smiles: str | None = Field(default=None, max_length=4000)
    name: str | None = Field(default=None, max_length=300)


class RoutesRequest(BaseModel):
    smiles: str = Field(min_length=1, max_length=4000)


class ConfirmRequest(BaseModel):
    label: str = Field(max_length=40)
    smiles: str = Field(max_length=2000)
    confirmed_by: str = Field(max_length=200)


def _status(job_id: str, state: AnalysisState) -> JobStatus:
    return JobStatus(
        job_id=job_id,
        stage=state.stage,
        urgency=state.filing_window.urgency.value if state.filing_window else None,
        structures_to_confirm=[
            StructureToConfirm(
                label=s.label,
                smiles=s.structure.smiles,
                source=s.source,
                confirmed=s.is_confirmed,
                inchikey=s.structure.inchikey,
            )
            for s in state.structures
        ],
        notes=state.notes,
        report=state.report.model_dump() if state.report else None,
    )


def _job(job_id: str) -> AnalysisState:
    state = JOBS.get(job_id)
    if state is None:
        raise HTTPException(404, "unknown or expired job")
    return state


# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------


def create_app() -> FastAPI:
    settings = validate_settings(get_settings())
    docs = not settings.is_production

    application = FastAPI(
        title="Sanjeevani",
        version="0.2.0",
        summary="Protect before you publish: pre-disclosure patentability screening.",
        docs_url="/docs" if docs else None,
        redoc_url="/redoc" if docs else None,
        openapi_url="/openapi.json" if docs else None,
    )
    guarded = [Depends(require_internal_token)]

    @application.get("/health")
    async def health() -> dict[str, object]:
        s = get_settings()
        return {
            "status": "ok",
            "llm_provider": s.llm_provider.value,
            "embedding_provider": s.embedding_provider.value,
            "ephemeral_documents": s.ephemeral_documents,
        }

    @application.post("/clock", response_model=ClockResponse, dependencies=guarded)
    async def clock(request: ClockRequest) -> ClockResponse:
        window = assess_window(
            disclosure=request.disclosure,
            disclosure_date=request.disclosure_date,
            provisional_filed_on=request.provisional_filed_on,
        )
        return ClockResponse(
            urgency=window.urgency.value,
            india_deadline=window.india_deadline,
            days_remaining=window.days_remaining,
            foreign_rights_available=window.foreign_rights_available,
            recommended_action=window.recommended_action,
            caveats=window.caveats,
        )

    # ---- Analysis: the product. Synchronous, because the workspace waits. --

    @application.post("/analysis/detect", dependencies=guarded)
    async def detect(request: DetectRequest) -> dict[str, object]:
        """Find the molecules in a piece of manuscript text."""
        if not request.text.strip():
            raise HTTPException(422, "There is no text to read.")
        result = await run_blocking(
            detect_molecules, request.text, timeout_s=get_settings().parse_timeout_s
        )
        return result.to_dict()

    @application.post("/analysis/profile", dependencies=guarded)
    async def profile(request: ProfileRequest) -> dict[str, object]:
        """Identity, drug likeness and a drawing for one structure."""
        source = request.smiles or ""
        if not source and request.name:
            from app.chem.detect import _resolve_names  # one name, same OPSIN path

            resolved, available = await run_blocking(
                _resolve_names, [request.name.strip()], timeout_s=get_settings().parse_timeout_s
            )
            if not available:
                raise HTTPException(503, "Name lookup is unavailable: OPSIN needs a Java runtime.")
            source = resolved.get(request.name.strip(), "")
            if not source:
                raise HTTPException(
                    422,
                    f"{request.name!r} was not recognised. Names are read as systematic "
                    "nomenclature (2-acetyloxybenzoic acid), not trade names (aspirin). "
                    "You can paste a SMILES string instead.",
                )
        if not source:
            raise HTTPException(422, "Send either a structure or a name.")

        try:
            return (await run_blocking(profile_molecule, source, timeout_s=15)).to_dict()
        except StructureError as exc:
            raise HTTPException(422, f"That structure could not be read: {exc}") from exc

    @application.post("/analysis/routes", dependencies=guarded)
    async def routes(request: RoutesRequest) -> dict[str, object]:
        """Ask the retrosynthesis backend how the molecule could be made.

        An empty result is reported as an empty result. It is never read as
        proof that a molecule cannot be made.
        """
        backend = get_route_backend()
        if backend.status is not RouteSearchStatus.READY:
            try:
                backend.find_routes(request.smiles)
            except SearchUnavailable as exc:
                return {"status": "not_configured", "message": str(exc), "routes": []}

        try:
            found = await run_blocking(backend.find_routes, request.smiles, timeout_s=120)
        except SearchUnavailable as exc:
            return {"status": "not_configured", "message": str(exc), "routes": []}
        except ParseTimeout:
            raise HTTPException(504, "The route search took too long. Try a simpler target.") from None
        except Exception as exc:
            logger.error("route search failed: %s", type(exc).__name__)
            raise HTTPException(502, "The route search failed. Try again in a minute.") from exc

        if not found:
            return {
                "status": "no_routes_found",
                "message": (
                    "The search found no route to this molecule. That does not mean it cannot be "
                    "made: it means this tool, with these starting materials, did not find one."
                ),
                "routes": [],
            }

        return {
            "status": "ready",
            "message": "",
            "routes": [
                {"route": route.to_dict(), "feasibility": assess_route(route).to_dict()}
                for route in found
            ],
        }

    @application.post("/submissions", response_model=JobStatus, dependencies=guarded)
    async def submit(
        disclosure: Annotated[DisclosureKind, Form()] = DisclosureKind.NOT_YET_DISCLOSED,
        disclosure_date: Annotated[date | None, Form()] = None,
        provisional_filed_on: Annotated[date | None, Form()] = None,
        text: Annotated[str | None, Form(max_length=1_000_000)] = None,
        file: Annotated[UploadFile | None, File()] = None,
    ) -> JobStatus:
        s = get_settings()
        if not text and file is None:
            raise HTTPException(400, "supply either 'text' or a 'file'")

        job_id = str(uuid.uuid4())
        state = AnalysisState(submission_id=f"submission:{job_id}")
        await run_clock(
            state,
            disclosure=disclosure,
            disclosure_date=disclosure_date,
            provisional_filed_on=provisional_filed_on,
        )

        try:
            document = await _parse_submission(text, file, s.max_upload_mb, s.max_pdf_pages, s.parse_timeout_s)
        except ParseTimeout as exc:
            raise HTTPException(422, f"{exc}; try a smaller document") from exc

        try:
            await run_extraction(state, document)
        except Exception as exc:
            # Load test finding: a model outage surfaced as a bare 500 after
            # ~8s. Report it as a retryable 503, log only the error type (never
            # document content), and don't keep the half-built job.
            logger.error("extraction unavailable: %s", type(exc).__name__)
            raise HTTPException(
                503,
                "The extraction service is unavailable right now. Nothing was kept; "
                "try again in a few minutes.",
                headers={"Retry-After": "120"},
            ) from exc
        JOBS.put(job_id, state)
        return _status(job_id, state)

    @application.get("/submissions/{job_id}", response_model=JobStatus, dependencies=guarded)
    async def get_job(job_id: str) -> JobStatus:
        return _status(job_id, _job(job_id))

    @application.post("/submissions/{job_id}/confirm", response_model=JobStatus, dependencies=guarded)
    async def confirm(job_id: str, request: ConfirmRequest) -> JobStatus:
        state = _job(job_id)
        try:
            confirm_structure(state, label=request.label, smiles=request.smiles, confirmed_by=request.confirmed_by)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        return _status(job_id, state)

    @application.post("/submissions/{job_id}/analyse", response_model=JobStatus, dependencies=guarded)
    async def analyse(job_id: str, priority_date: date | None = None) -> JobStatus:
        state = _job(job_id)
        if state.stage is not Stage.AWAIT_CONFIRMATION:
            raise HTTPException(409, f"this job is already at stage '{state.stage.value}'")

        store = _get_store()
        await store.ensure_collection(text_dim=get_embedder().dimension)
        try:
            await run_search(state, store, priority_date=priority_date)
            await run_report(state)
        except RuntimeError as exc:
            raise HTTPException(409, str(exc)) from exc
        finally:
            await cleanup(state, store)
            if get_settings().ephemeral_documents:
                forget_document(state)
        return _status(job_id, state)

    @application.on_event("shutdown")
    async def _shutdown() -> None:
        if _store is not None:
            await _store.close()

    return application


async def _parse_submission(
    text: str | None,
    file: UploadFile | None,
    max_upload_mb: int,
    max_pages: int,
    timeout_s: float,
) -> ParsedDocument:
    if file is None:
        return await run_blocking(parse_text, text or "", timeout_s=timeout_s)

    raw = await read_capped(file, max_upload_mb * 1024 * 1024)

    if raw.startswith(PDF_MAGIC):
        with tempfile.TemporaryDirectory() as tmp:
            pdf_path = Path(tmp) / "submission.pdf"
            pdf_path.write_bytes(raw)
            try:
                pages = await run_blocking(_count_pages, pdf_path, timeout_s=timeout_s)
            except ParseTimeout:
                raise
            except Exception as exc:
                raise HTTPException(422, "the PDF could not be opened") from exc
            if pages > max_pages:
                raise HTTPException(413, f"the PDF has {pages} pages; the limit is {max_pages}")
            try:
                return await run_blocking(parse_pdf, pdf_path, timeout_s=timeout_s)
            except RuntimeError as exc:
                raise HTTPException(422, str(exc)) from exc

    if (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(415, "the file is named .pdf but is not a PDF")
    try:
        decoded = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise HTTPException(415, "upload a PDF or UTF-8 text") from exc
    return await run_blocking(parse_text, decoded, timeout_s=timeout_s)


app = create_app()
