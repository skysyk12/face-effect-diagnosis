"""
Abstract base class for AI model providers.

This abstraction allows switching between different AI providers (Gemini, Claude, OpenAI)
without changing application logic.
"""

from abc import ABC, abstractmethod
from typing import List, Optional, Type, TypeVar
from pydantic import BaseModel
import base64
import os
from io import BytesIO

from PIL import Image
try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass


class ImageInput(BaseModel):
    """Represents an image input for AI analysis."""
    data: bytes
    mime_type: str = "image/jpeg"
    filename: Optional[str] = None

    @classmethod
    def from_path(cls, path: str, max_size: int = 1024) -> "ImageInput":
        """Create ImageInput from a file path, with optional resizing."""
        if not os.path.exists(path):
            raise FileNotFoundError(f"Image not found: {path}")

        with Image.open(path) as img:
            img = img.convert('RGB')
            img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)

            buffer = BytesIO()
            img.save(buffer, format="JPEG", quality=85)
            data = buffer.getvalue()

        return cls(
            data=data,
            mime_type="image/jpeg",
            filename=os.path.basename(path)
        )

    @classmethod
    def from_base64(cls, b64_data: str, mime_type: str = "image/jpeg") -> "ImageInput":
        """Create ImageInput from base64-encoded data."""
        return cls(data=base64.b64decode(b64_data), mime_type=mime_type)

    def to_base64(self) -> str:
        """Convert image data to base64 string."""
        return base64.b64encode(self.data).decode("utf-8")


class ModelResponse(BaseModel):
    """Response from an AI model."""
    text: str
    raw_response: dict = {}
    usage: Optional[dict] = None
    model: Optional[str] = None

    class Config:
        arbitrary_types_allowed = True


class ChatMessage(BaseModel):
    """A message in a chat conversation."""
    role: str  # "user", "assistant", or "system"
    content: str
    images: List[ImageInput] = []

    class Config:
        arbitrary_types_allowed = True


T = TypeVar("T", bound=BaseModel)


class ModelProvider(ABC):
    """Abstract base class for AI model providers."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Provider name (e.g., 'gemini', 'claude', 'openai')."""
        pass

    @property
    @abstractmethod
    def model_id(self) -> str:
        """The specific model being used."""
        pass

    @abstractmethod
    def generate(
        self,
        prompt: str,
        images: Optional[List[ImageInput]] = None,
        system_instruction: Optional[str] = None,
        history: Optional[List[ChatMessage]] = None
    ) -> ModelResponse:
        """
        Generate a text response from the model.

        Args:
            prompt: The user prompt
            images: Optional list of images to analyze
            system_instruction: Optional system prompt
            history: Optional chat history for multi-turn conversations

        Returns:
            ModelResponse with the generated text
        """
        pass

    @abstractmethod
    def generate_structured(
        self,
        prompt: str,
        schema: Type[T],
        images: Optional[List[ImageInput]] = None,
        system_instruction: Optional[str] = None
    ) -> T:
        """
        Generate a structured response that conforms to a Pydantic schema.

        Args:
            prompt: The user prompt
            schema: Pydantic model class for the expected response structure
            images: Optional list of images to analyze
            system_instruction: Optional system prompt

        Returns:
            Instance of the provided schema class
        """
        pass

    def is_configured(self) -> bool:
        """Check if the provider has all required configuration."""
        return True

    def validate_config(self) -> None:
        """Validate configuration and raise an error if invalid."""
        pass


def get_provider(provider_name: str = None) -> ModelProvider:
    """
    Factory function to get a model provider by name.

    Args:
        provider_name: One of 'gemini', 'claude', 'openai'.
                      If None, uses the default from settings.

    Returns:
        Configured ModelProvider instance
    """
    from ..core.config import settings

    name = provider_name or settings.model.default_provider

    if name == "gemini":
        from .gemini import GeminiProvider
        return GeminiProvider()
    elif name == "claude":
        from .claude import ClaudeProvider
        return ClaudeProvider()
    elif name == "openai":
        from .openai import OpenAIProvider
        return OpenAIProvider()
    else:
        raise ValueError(f"Unknown model provider: {name}")
