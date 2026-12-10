"""Model routing for Pydantic AI.

Every provider here speaks the OpenAI wire format, so one adapter covers all
of them and a deployment can switch by config alone:

* NVIDIA endpoint -- Nemotron Ultra for claim reading. Strong long-context
  reasoning, and it will follow a "cite or say you cannot tell" instruction.
* vLLM -- the same open weights self-hosted, for institutions that cannot
  send unpublished text off-site. This is the production on-premise path;
  it batches far better than Ollama under real load.
* Ollama -- local development, and small deployments. Easiest to run.
* OpenAI -- available, but not the default for unpublished documents.

Two model sizes are used deliberately. Extraction and tagging run on a small
model many times; claim interpretation runs on the large one a few times.
Using the large model for everything is the easy mistake that makes this
pipeline cost more than it needs to.
"""

from __future__ import annotations

from functools import lru_cache

from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider

from app.config import LLMProvider, get_settings


def _provider() -> OpenAIProvider:
    settings = get_settings()
    base_url = settings.llm_base_url
    if base_url is None:  # OpenAI's own endpoint
        return OpenAIProvider(api_key=settings.llm_api_key)
    return OpenAIProvider(base_url=base_url, api_key=settings.llm_api_key)


@lru_cache
def reasoning_model() -> OpenAIChatModel:
    """The large model: claim interpretation, Markush coverage, drafting."""
    settings = get_settings()
    name = settings.reasoning_model
    # Ollama cannot serve a 253B model; fall back to its best local option
    # rather than failing at request time.
    if settings.llm_provider is LLMProvider.OLLAMA and "nemotron" in name.lower():
        name = settings.extraction_model
    return OpenAIChatModel(name, provider=_provider())


@lru_cache
def extraction_model() -> OpenAIChatModel:
    """The small model: entity extraction, tagging, query expansion."""
    return OpenAIChatModel(get_settings().extraction_model, provider=_provider())
