"""Worker configuration.

Everything comes from the environment, because the worker runs as its own
container with its own Python and its own model files.
"""

from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AIZYNTH_", extra="ignore")

    # Path to AiZynthFinder's config.yml, which names the expansion policy
    # and the stock files. Written by `download_public_data`.
    config_path: str | None = None

    # Shared secret with the API. When set, /routes requires it.
    internal_token: str | None = None

    # How many routes to return when the caller does not say.
    default_max_routes: int = 5
    # Hard ceiling, so one request cannot ask for the whole search tree.
    route_limit: int = 25
