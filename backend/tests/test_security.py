"""Regression tests for the security review findings (docs/memory.md).

Each test names the finding it pins down, so a regression points straight at
the review entry.
"""

from __future__ import annotations

import asyncio
import time

import pytest
from fastapi.testclient import TestClient

from app.chem.structures import normalise
from app.config import ConfigError, Settings, get_settings, validate_settings
from app.jobs import JobStore
from app.registry.commitments import (
    MatchScope,
    blind_tokens,
    broker_matches,
    check_overlap,
    new_round_salt,
)

MANUSCRIPT = "## Abstract\nShort test manuscript.\n\n## Experimental\n7b. A solution was heated.\n"


@pytest.fixture
def client(monkeypatch):
    """API client with extraction stubbed so no LLM is needed."""
    monkeypatch.setenv("SANJEEVANI_ENV", "development")
    get_settings.cache_clear()

    import app.api as api

    async def fake_extraction(state, document):
        from app.pipeline import Stage

        state.document = document
        state.stage = Stage.AWAIT_CONFIRMATION
        return state

    monkeypatch.setattr(api, "run_extraction", fake_extraction)
    api.JOBS.clear()
    yield TestClient(api.app)
    get_settings.cache_clear()


# ---------------------------------------------------------------- H1: uploads


def test_h1_upload_over_cap_is_rejected(client, monkeypatch):
    monkeypatch.setenv("SANJEEVANI_MAX_UPLOAD_MB", "1")
    get_settings.cache_clear()
    big = b"%PDF-1.7\n" + b"0" * (2 * 1024 * 1024)
    response = client.post("/submissions", files={"file": ("paper.pdf", big, "application/pdf")})
    assert response.status_code == 413


def test_h1_pdf_is_checked_by_magic_bytes_not_extension(client):
    response = client.post(
        "/submissions", files={"file": ("paper.pdf", b"not really a pdf", "application/pdf")}
    )
    assert response.status_code == 415
    assert "PDF" in response.json()["detail"]


def test_h1_internal_token_required_when_configured(client, monkeypatch):
    monkeypatch.setenv("SANJEEVANI_INTERNAL_TOKEN", "s3cret-token")
    get_settings.cache_clear()
    assert client.post("/submissions", data={"text": MANUSCRIPT}).status_code == 401
    ok = client.post("/submissions", data={"text": MANUSCRIPT}, headers={"x-internal-token": "s3cret-token"})
    assert ok.status_code == 200
    # Health stays open for load balancers.
    assert client.get("/health").status_code == 200


# ------------------------------------------------------- H2: event-loop safety


def test_h2_parsing_does_not_block_the_event_loop():
    """A slow parse must run off the loop, so other requests stay responsive."""
    from app.api import run_blocking

    def slow():
        time.sleep(0.5)
        return "done"

    async def scenario():
        started = time.perf_counter()
        parse = asyncio.create_task(run_blocking(slow, timeout_s=5))
        await asyncio.sleep(0.05)
        responsive_after = time.perf_counter() - started
        assert await parse == "done"
        return responsive_after

    assert asyncio.run(scenario()) < 0.3


def test_h2_parsing_times_out():
    from app.api import ParseTimeout, run_blocking

    async def scenario():
        await run_blocking(time.sleep, 2, timeout_s=0.1)

    with pytest.raises(ParseTimeout):
        asyncio.run(scenario())


# -------------------------------------------------------- M3: job retention


def test_m3_job_store_is_bounded():
    store = JobStore(max_jobs=3, ttl_s=3600)
    for i in range(5):
        store.put(str(i), object())
    assert len(store) == 3
    assert store.get("0") is None
    assert store.get("4") is not None


def test_m3_jobs_expire():
    store = JobStore(max_jobs=10, ttl_s=60)
    store.put("a", object(), now=0)
    assert store.get("a", now=30) is not None
    assert store.get("a", now=61) is None


def test_m3_document_text_dropped_after_report():
    from app.ingest.documents import parse_text
    from app.pipeline import AnalysisState, forget_document

    state = AnalysisState(submission_id="s")
    state.document = parse_text(MANUSCRIPT)
    forget_document(state)
    assert state.document is None
    assert state.chunks == []


# ------------------------------------------------------- L4: analyse and gate


def test_l4_author_smiles_are_prefilled_not_confirmed():
    from app.ingest.documents import parse_text
    from app.pipeline import prefill_author_structures, AnalysisState

    state = AnalysisState(submission_id="s")
    document = parse_text("SMILES: CCO\n")
    prefill_author_structures(state, document)
    assert state.structures
    assert not state.structures[0].is_confirmed


def test_l4_analyse_is_not_rerunnable(client):
    job = client.post("/submissions", data={"text": MANUSCRIPT}).json()["job_id"]
    import app.api as api
    from app.pipeline import Stage

    api.JOBS.get(job).stage = Stage.DONE
    assert client.post(f"/submissions/{job}/analyse").status_code == 409


# ------------------------------------------------------------ I2: API docs


def test_i2_docs_hidden_in_production(monkeypatch):
    monkeypatch.setenv("SANJEEVANI_ENV", "production")
    monkeypatch.setenv("SANJEEVANI_REGISTRY_SALT", "a-real-deployment-salt-value-1234")
    get_settings.cache_clear()
    from app.api import create_app

    app = create_app()
    assert app.docs_url is None and app.openapi_url is None
    get_settings.cache_clear()


# ------------------------------------------------------- L5, L6: config guards


def test_l5_default_salt_refused_in_production():
    with pytest.raises(ConfigError, match="registry_salt"):
        validate_settings(Settings(env="production"))


def test_l6_hosted_llm_needs_a_recorded_agreement():
    with pytest.raises(ConfigError, match="zero.retention"):
        validate_settings(
            Settings(env="development", llm_provider="openai", registry_salt="x" * 32)
        )
    validate_settings(
        Settings(
            env="development",
            llm_provider="openai",
            registry_salt="x" * 32,
            hosted_processing_agreement="DPA-2026-014",
        )
    )


def test_l6_local_providers_need_no_agreement():
    validate_settings(Settings(env="development", llm_provider="ollama", embedding_provider="local"))


# --------------------------------------------------------- M4: registry


def test_m4_parties_learn_only_a_count():
    salt = new_round_salt()
    ours = blind_tokens([normalise("CCO"), normalise("CCN")], round_salt=salt)
    theirs = blind_tokens([normalise("CCO")], round_salt=salt)
    result = check_overlap(ours, theirs, scope=MatchScope.SKELETON, institutions=("a", "b"))
    assert result.overlap_count == 1
    assert not hasattr(result, "matched_tokens")
    # Only the broker can see which tokens matched.
    assert len(broker_matches(ours, theirs)) == 1


def test_m4_token_sets_are_capped():
    from app.registry.commitments import MAX_TOKENS_PER_ROUND, RegistryError

    too_many = [f"{i:064x}" for i in range(MAX_TOKENS_PER_ROUND + 1)]
    with pytest.raises(RegistryError):
        check_overlap(too_many, [], scope=MatchScope.SKELETON, institutions=("a", "b"))


# ------------------------------------------- load test finding: model outage


def test_model_outage_returns_503_not_500(client, monkeypatch):
    """Load test, 2026-12-10: with no LLM reachable every upload became a bare
    500 after ~8s. It must be a clear, retryable 503 instead."""
    import app.api as api

    async def broken_extraction(state, document):
        raise ConnectionError("Connection refused: llm endpoint")

    monkeypatch.setattr(api, "run_extraction", broken_extraction)
    response = client.post("/submissions", data={"text": MANUSCRIPT})
    assert response.status_code == 503
    assert "try again" in response.json()["detail"].lower()
    assert response.headers.get("retry-after")
    # The failed job must not linger in memory.
    assert len(api.JOBS) == 0
