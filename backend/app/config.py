"""Central configuration.

Everything that touches an external service is configurable so that an
institution can run Sanjeevani fully on-premise (local embeddings + local
LLM via Ollama/vLLM) when their research agreements forbid sending
unpublished work to a third party.
"""

from __future__ import annotations

from enum import StrEnum
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class LLMProvider(StrEnum):
    """Where the reasoning models run."""

    NVIDIA = "nvidia"  # Nemotron family via NVIDIA's OpenAI-compatible endpoint
    OLLAMA = "ollama"  # local dev / on-premise, OpenAI-compatible
    VLLM = "vllm"  # self-hosted production serving, OpenAI-compatible
    OPENAI = "openai"


class EmbeddingProvider(StrEnum):
    OPENAI = "openai"
    # Local sentence-transformers / TEI. Preferred for unpublished documents:
    # the text never leaves the institution's network.
    LOCAL = "local"


class ConfigError(RuntimeError):
    """Raised at startup when the configuration is unsafe to run."""


DEFAULT_SALT = "change-me-per-deployment"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_prefix="SANJEEVANI_", extra="ignore"
    )

    # ---- Deployment --------------------------------------------------
    env: str = "development"  # development | staging | production

    # Shared secret between the Next.js proxy and this API. When set, every
    # route except /health requires it in the X-Internal-Token header.
    internal_token: str | None = None

    # Upload and parsing limits (security review H1, H2).
    max_upload_mb: int = 25
    max_pdf_pages: int = 200
    parse_timeout_s: float = 30.0

    # ---- Route search -------------------------------------------------
    # AiZynthFinder needs Python 3.10 to 3.12, so it runs in its own worker.
    route_backend: str = "none"  # none | worker | aizynthfinder
    aizynthfinder_config: str | None = None
    # The worker's base URL, e.g. http://route-worker:8090
    route_worker_url: str | None = None
    route_worker_token: str | None = None
    # A tree search is slow by nature; this is the ceiling, not the target.
    route_worker_timeout_s: float = 150.0

    # Job retention (security review M3).
    max_jobs: int = 1000
    job_ttl_s: int = 3600

    # Identifier of the written zero-retention agreement that permits sending
    # manuscript text to a hosted model (rules.md, privacy rule 3).
    hosted_processing_agreement: str | None = None

    @property
    def is_production(self) -> bool:
        return self.env.lower() in {"production", "staging"}

    # ---- LLM routing -------------------------------------------------
    llm_provider: LLMProvider = LLMProvider.OLLAMA

    # A big reasoning model reads patent claims and decides Markush coverage.
    reasoning_model: str = "nvidia/llama-3.1-nemotron-ultra-253b-v1"
    # A cheaper model does extraction, tagging and chunk labelling.
    extraction_model: str = "qwen2.5:14b-instruct"

    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_api_key: str | None = None

    ollama_base_url: str = "http://localhost:11434/v1"
    vllm_base_url: str = "http://localhost:8000/v1"
    openai_api_key: str | None = None

    llm_timeout_s: float = 300.0
    llm_max_retries: int = 2

    # ---- Embeddings --------------------------------------------------
    embedding_provider: EmbeddingProvider = EmbeddingProvider.LOCAL
    openai_embedding_model: str = "text-embedding-3-large"
    # BGE-M3 is multilingual (useful for Indian-language journals), handles
    # 8k tokens, and produces both dense and sparse vectors from one pass.
    local_embedding_model: str = "BAAI/bge-m3"
    embedding_dim: int = 1024
    embedding_batch_size: int = 32

    # ---- Vector store ------------------------------------------------
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: str | None = None
    qdrant_collection: str = "sanjeevani_prior_art"
    qdrant_timeout_s: float = 60.0

    # ---- Retrieval ---------------------------------------------------
    retrieval_candidates: int = 60  # fetched before reranking
    retrieval_top_k: int = 12  # kept after reranking
    rerank_model: str = "BAAI/bge-reranker-v2-m3"
    # Weight of the dense score when fusing dense + sparse results.
    hybrid_dense_weight: float = 0.6

    # ---- Chunking ----------------------------------------------------
    chunk_target_tokens: int = 420
    chunk_max_tokens: int = 900
    chunk_overlap_sentences: int = 1
    # Cosine distance above which a sentence starts a new chunk.
    semantic_breakpoint_percentile: float = 92.0

    # ---- Chemistry ---------------------------------------------------
    morgan_radius: int = 2
    morgan_bits: int = 2048
    similarity_hit_threshold: float = 0.85  # Tanimoto, "probably the same series"
    similarity_watch_threshold: float = 0.70  # worth a human look

    # ---- Privacy -----------------------------------------------------
    # When true, no document text is persisted, only vectors + hashes.
    ephemeral_documents: bool = True
    registry_salt: str = Field(
        default="change-me-per-deployment",
        description="Deployment-wide salt for registry hash commitments.",
    )

    @property
    def llm_base_url(self) -> str | None:
        return {
            LLMProvider.NVIDIA: self.nvidia_base_url,
            LLMProvider.OLLAMA: self.ollama_base_url,
            LLMProvider.VLLM: self.vllm_base_url,
            LLMProvider.OPENAI: None,
        }[self.llm_provider]

    @property
    def llm_api_key(self) -> str:
        key = {
            LLMProvider.NVIDIA: self.nvidia_api_key,
            LLMProvider.OLLAMA: "ollama",  # ignored by Ollama, must be non-empty
            LLMProvider.VLLM: "vllm",
            LLMProvider.OPENAI: self.openai_api_key,
        }[self.llm_provider]
        return key or "unset"


def validate_settings(settings: Settings) -> Settings:
    """Refuse to start with a configuration that breaks a security rule.

    Raises:
        ConfigError: When the registry salt is the default outside
            development, or when manuscript text would go to a hosted model
            with no recorded zero-retention agreement.
    """
    if settings.is_production and settings.registry_salt == DEFAULT_SALT:
        raise ConfigError(
            "registry_salt is still the default. Set SANJEEVANI_REGISTRY_SALT to a "
            "secret, per-deployment value before running in production."
        )

    hosted = settings.llm_provider in {LLMProvider.NVIDIA, LLMProvider.OPENAI} or (
        settings.embedding_provider is EmbeddingProvider.OPENAI
    )
    if hosted and not settings.hosted_processing_agreement:
        raise ConfigError(
            "A hosted model is configured but no zero-retention agreement is recorded. "
            "Set SANJEEVANI_HOSTED_PROCESSING_AGREEMENT to the agreement's reference, "
            "or use ollama / vllm / local embeddings."
        )
    return settings


@lru_cache
def get_settings() -> Settings:
    return Settings()
