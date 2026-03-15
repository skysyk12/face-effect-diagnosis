"""
OpenAI GPT-4 Vision model provider implementation.

Supports GPT-4o and GPT-4 Vision for skin analysis.
"""

import json
import urllib.request
import urllib.error
from typing import List, Optional, Type, TypeVar

from pydantic import BaseModel

from .base import ModelProvider, ModelResponse, ImageInput, ChatMessage
from ..core.config import settings
from ..core.exceptions import (
    ModelNotConfiguredError,
    ModelRequestError,
    ModelResponseError,
    ModelRateLimitError
)


T = TypeVar("T", bound=BaseModel)


class OpenAIProvider(ModelProvider):
    """OpenAI API provider with vision support."""

    API_URL = "https://api.openai.com/v1/chat/completions"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout: int = None
    ):
        self._api_key = api_key or settings.model.openai_api_key
        self._model = model or settings.model.openai_model
        self._timeout = timeout or settings.model.request_timeout

    @property
    def name(self) -> str:
        return "openai"

    @property
    def model_id(self) -> str:
        return self._model

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def validate_config(self) -> None:
        if not self._api_key:
            raise ModelNotConfiguredError("openai", "OPENAI_API_KEY")

    def _build_image_content(self, image: ImageInput) -> dict:
        """Convert ImageInput to OpenAI's image_url format."""
        data_url = f"data:{image.mime_type};base64,{image.to_base64()}"
        return {
            "type": "image_url",
            "image_url": {
                "url": data_url,
                "detail": "high"  # Use high detail for skin analysis
            }
        }

    def _http_request(self, payload: dict) -> tuple[dict, int]:
        """Make HTTP request to OpenAI API."""
        self.validate_config()

        data = json.dumps(payload).encode("utf-8")
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self._api_key}"
        }

        req = urllib.request.Request(self.API_URL, data=data, method="POST", headers=headers)

        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                return json.loads(raw), resp.status
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", errors="replace")
            try:
                body = json.loads(raw)
            except json.JSONDecodeError:
                body = {"error": {"message": raw}}
            return body, e.code
        except Exception as e:
            return {"error": {"message": str(e)}}, 0

    def _extract_text(self, resp_json: dict) -> str:
        """Extract text from OpenAI response."""
        choices = resp_json.get("choices", [])
        if not choices:
            return ""

        message = choices[0].get("message", {})
        return message.get("content", "").strip()

    def generate(
        self,
        prompt: str,
        images: Optional[List[ImageInput]] = None,
        system_instruction: Optional[str] = None,
        history: Optional[List[ChatMessage]] = None
    ) -> ModelResponse:
        """Generate text response from OpenAI."""

        # Build messages array
        messages = []

        # Add system instruction
        if system_instruction:
            messages.append({"role": "system", "content": system_instruction})

        # Add history
        for msg in (history or []):
            role = msg.role if msg.role in ["user", "assistant", "system"] else "user"
            content = []

            # Add images
            for img in msg.images:
                content.append(self._build_image_content(img))

            # Add text
            content.append({"type": "text", "text": msg.content})

            messages.append({"role": role, "content": content})

        # Add current message
        current_content = []
        for img in (images or []):
            current_content.append(self._build_image_content(img))
        current_content.append({"type": "text", "text": prompt})

        messages.append({"role": "user", "content": current_content})

        # Build payload
        payload = {
            "model": self._model,
            "messages": messages,
            "max_tokens": 4096
        }

        resp_json, status = self._http_request(payload)

        # Handle errors
        if status == 0:
            raise ModelRequestError("openai", "Network failure")
        if status == 429:
            raise ModelRateLimitError("openai")
        if status >= 400:
            error = resp_json.get("error", {})
            raise ModelRequestError(
                "openai",
                error.get("message", json.dumps(resp_json)),
                status
            )

        text = self._extract_text(resp_json)
        usage = resp_json.get("usage")

        return ModelResponse(
            text=text,
            raw_response=resp_json,
            usage=usage,
            model=self._model
        )

    def generate_structured(
        self,
        prompt: str,
        schema: Type[T],
        images: Optional[List[ImageInput]] = None,
        system_instruction: Optional[str] = None
    ) -> T:
        """Generate structured JSON response using response_format."""

        # Build message content
        content = []
        for img in (images or []):
            content.append(self._build_image_content(img))
        content.append({"type": "text", "text": prompt})

        messages = []

        # Add system instruction with JSON schema
        json_instruction = f"""
You must respond with valid JSON only.
The JSON must conform to this schema:
{schema.model_json_schema()}
"""
        full_system = f"{system_instruction}\n\n{json_instruction}" if system_instruction else json_instruction
        messages.append({"role": "system", "content": full_system})
        messages.append({"role": "user", "content": content})

        payload = {
            "model": self._model,
            "messages": messages,
            "max_tokens": 4096,
            "response_format": {"type": "json_object"}
        }

        resp_json, status = self._http_request(payload)

        if status == 0:
            raise ModelRequestError("openai", "Network failure")
        if status >= 400:
            error = resp_json.get("error", {})
            raise ModelRequestError(
                "openai",
                error.get("message", json.dumps(resp_json)),
                status
            )

        text = self._extract_text(resp_json)

        try:
            data = json.loads(text)
            return schema(**data)
        except json.JSONDecodeError as e:
            raise ModelResponseError("openai", f"Invalid JSON response: {e}")
        except Exception as e:
            raise ModelResponseError("openai", f"Schema validation failed: {e}")
