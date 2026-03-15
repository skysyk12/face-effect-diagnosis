"""
Anthropic Claude model provider implementation.

Supports Claude's vision capabilities for skin analysis.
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


class ClaudeProvider(ModelProvider):
    """Anthropic Claude API provider."""

    API_URL = "https://api.anthropic.com/v1/messages"
    API_VERSION = "2023-06-01"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout: int = None
    ):
        self._api_key = api_key or settings.model.anthropic_api_key
        self._model = model or settings.model.claude_model
        self._timeout = timeout or settings.model.request_timeout

    @property
    def name(self) -> str:
        return "claude"

    @property
    def model_id(self) -> str:
        return self._model

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def validate_config(self) -> None:
        if not self._api_key:
            raise ModelNotConfiguredError("claude", "ANTHROPIC_API_KEY")

    def _build_image_content(self, image: ImageInput) -> dict:
        """Convert ImageInput to Claude's image content format."""
        return {
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": image.mime_type,
                "data": image.to_base64()
            }
        }

    def _http_request(self, payload: dict) -> tuple[dict, int]:
        """Make HTTP request to Claude API."""
        self.validate_config()

        data = json.dumps(payload).encode("utf-8")
        headers = {
            "Content-Type": "application/json",
            "x-api-key": self._api_key,
            "anthropic-version": self.API_VERSION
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
        """Extract text from Claude response."""
        content = resp_json.get("content", [])
        texts = []
        for block in content:
            if block.get("type") == "text":
                texts.append(block.get("text", ""))
        return "\n".join(texts).strip()

    def generate(
        self,
        prompt: str,
        images: Optional[List[ImageInput]] = None,
        system_instruction: Optional[str] = None,
        history: Optional[List[ChatMessage]] = None
    ) -> ModelResponse:
        """Generate text response from Claude."""

        # Build messages array
        messages = []

        # Add history
        for msg in (history or []):
            role = msg.role if msg.role in ["user", "assistant"] else "user"
            content = []

            # Add images first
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
            "max_tokens": 4096,
            "messages": messages
        }
        if system_instruction:
            payload["system"] = system_instruction

        resp_json, status = self._http_request(payload)

        # Handle errors
        if status == 0:
            raise ModelRequestError("claude", "Network failure")
        if status == 429:
            raise ModelRateLimitError("claude")
        if status >= 400:
            error = resp_json.get("error", {})
            raise ModelRequestError(
                "claude",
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
        """Generate structured JSON response."""

        # Add JSON formatting instruction
        json_instruction = f"""
You must respond with valid JSON only, no other text.
The JSON must conform to this schema:
{schema.model_json_schema()}
"""
        full_system = f"{system_instruction}\n\n{json_instruction}" if system_instruction else json_instruction

        # Build message content
        content = []
        for img in (images or []):
            content.append(self._build_image_content(img))
        content.append({"type": "text", "text": prompt})

        payload = {
            "model": self._model,
            "max_tokens": 4096,
            "system": full_system,
            "messages": [{"role": "user", "content": content}]
        }

        resp_json, status = self._http_request(payload)

        if status == 0:
            raise ModelRequestError("claude", "Network failure")
        if status >= 400:
            error = resp_json.get("error", {})
            raise ModelRequestError(
                "claude",
                error.get("message", json.dumps(resp_json)),
                status
            )

        text = self._extract_text(resp_json)

        # Parse JSON from response
        try:
            # Handle potential markdown code blocks
            if "```json" in text:
                text = text.split("```json")[1].split("```")[0].strip()
            elif "```" in text:
                text = text.split("```")[1].split("```")[0].strip()

            data = json.loads(text)
            return schema(**data)
        except json.JSONDecodeError as e:
            raise ModelResponseError("claude", f"Invalid JSON response: {e}")
        except Exception as e:
            raise ModelResponseError("claude", f"Schema validation failed: {e}")
