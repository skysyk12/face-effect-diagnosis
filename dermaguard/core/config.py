"""
Configuration management for DermaGuard AI.

Centralizes all configuration using environment variables and Pydantic settings.
"""

import os
from typing import Optional, Literal
from pydantic import Field
from pydantic_settings import BaseSettings


class ModelConfig(BaseSettings):
    """AI model configuration."""

    # Gemini
    google_api_key: Optional[str] = Field(default=None, alias="GOOGLE_API_KEY")
    gemini_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_MODEL")
    gemini_proxy_url: Optional[str] = Field(default=None, alias="GEMINI_PROXY_URL")

    # Claude
    anthropic_api_key: Optional[str] = Field(default=None, alias="ANTHROPIC_API_KEY")
    claude_model: str = Field(default="claude-sonnet-4-20250514", alias="CLAUDE_MODEL")

    # OpenAI
    openai_api_key: Optional[str] = Field(default=None, alias="OPENAI_API_KEY")
    openai_model: str = Field(default="gpt-4o", alias="OPENAI_MODEL")

    # Default provider
    default_provider: Literal["gemini", "claude", "openai"] = Field(
        default="gemini", alias="DEFAULT_MODEL_PROVIDER"
    )

    # Request settings
    request_timeout: int = Field(default=30, alias="MODEL_REQUEST_TIMEOUT")
    max_retries: int = Field(default=3, alias="MODEL_MAX_RETRIES")

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


class StorageConfig(BaseSettings):
    """Data storage configuration."""

    db_path: str = Field(default="data/dermaguard.db", alias="DERMAGUARD_DB_PATH")
    images_dir: str = Field(default="images", alias="DERMAGUARD_IMAGES_DIR")
    inbox_dir: str = Field(default="data/inbox", alias="DERMAGUARD_INBOX_DIR")
    processed_dir: str = Field(default="data/processed", alias="DERMAGUARD_PROCESSED_DIR")

    # iCloud integration
    icloud_enabled: bool = Field(default=True, alias="DERMAGUARD_ICLOUD_ENABLED")
    icloud_path: str = Field(
        default="~/Library/Mobile Documents/com~apple~CloudDocs/DermaGuard/inbox",
        alias="DERMAGUARD_ICLOUD_PATH"
    )

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


class AppConfig(BaseSettings):
    """Application-level configuration."""

    debug: bool = Field(default=False, alias="DERMAGUARD_DEBUG")
    log_level: str = Field(default="INFO", alias="DERMAGUARD_LOG_LEVEL")

    # API server settings
    api_host: str = Field(default="127.0.0.1", alias="DERMAGUARD_API_HOST")
    api_port: int = Field(default=8000, alias="DERMAGUARD_API_PORT")

    # Image processing
    max_image_size: int = Field(default=1024, alias="DERMAGUARD_MAX_IMAGE_SIZE")
    supported_image_formats: list = Field(
        default=["jpg", "jpeg", "png", "heic", "heif", "webp"]
    )

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


class Settings:
    """Main settings container aggregating all configurations."""

    _instance: Optional["Settings"] = None

    def __init__(self):
        self.model = ModelConfig()
        self.storage = StorageConfig()
        self.app = AppConfig()

    @classmethod
    def get_instance(cls) -> "Settings":
        """Get singleton instance of settings."""
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def reload(self) -> None:
        """Reload configuration from environment."""
        self.model = ModelConfig()
        self.storage = StorageConfig()
        self.app = AppConfig()


def get_settings() -> Settings:
    """Get the global settings instance."""
    return Settings.get_instance()


# Convenience function for quick access
settings = get_settings()
