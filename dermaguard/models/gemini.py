"""
Google Gemini model provider implementation.

Migrated and enhanced from the original ai_advisor.py.
Uses direct HTTP calls for flexibility with proxy support.
"""

import json
import urllib.parse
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


class GeminiProvider(ModelProvider):
    """Google Gemini API provider with proxy support."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        proxy_url: Optional[str] = None,
        timeout: int = None
    ):
        self._api_key = api_key or settings.model.google_api_key
        self._model = model or settings.model.gemini_model
        self._proxy_url = proxy_url or settings.model.gemini_proxy_url
        self._timeout = timeout or settings.model.request_timeout
        self._api_version = "v1beta"

    @property
    def name(self) -> str:
        return "gemini"

    @property
    def model_id(self) -> str:
        return self._model

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def validate_config(self) -> None:
        if not self._api_key:
            raise ModelNotConfiguredError("gemini", "GOOGLE_API_KEY")

    def _get_base_url(self) -> str:
        """Get the API base URL, using proxy if configured."""
        if self._proxy_url:
            host = self._sanitize_endpoint(self._proxy_url)
            return f"https://{host}/{self._api_version}"
        return f"https://generativelanguage.googleapis.com/{self._api_version}"

    @staticmethod
    def _sanitize_endpoint(endpoint: str) -> str:
        """Clean up endpoint URL."""
        endpoint = (endpoint or "").strip()
        endpoint = endpoint.removeprefix("https://").removeprefix("http://")
        endpoint = endpoint.split("/", 1)[0]
        return endpoint.rstrip("/")

    def _http_request(self, url: str, payload: dict) -> tuple[dict, int]:
        """Make HTTP request to Gemini API."""
        self.validate_config()

        # Add API key to URL
        parsed = urllib.parse.urlparse(url)
        q = dict(urllib.parse.parse_qsl(parsed.query, keep_blank_values=True))
        if "key" not in q:
            q["key"] = self._api_key
        new_url = urllib.parse.urlunparse(parsed._replace(query=urllib.parse.urlencode(q)))

        data = json.dumps(payload).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        req = urllib.request.Request(new_url, data=data, method="POST", headers=headers)

        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                try:
                    return json.loads(raw), resp.status
                except json.JSONDecodeError:
                    return {"_non_json": True, "raw": raw}, 502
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
        """Extract text from Gemini response."""
        if resp_json.get("_non_json"):
            raise ModelResponseError(
                "gemini",
                "Received non-JSON response. Check proxy configuration."
            )

        candidates = resp_json.get("candidates") or []
        if not candidates:
            err = (resp_json.get("error") or {}).get("message")
            if err:
                raise ModelResponseError("gemini", err)
            return ""

        content = (candidates[0].get("content") or {})
        parts = content.get("parts") or []
        texts = [p.get("text") for p in parts if p.get("text")]
        return "\n".join(texts).strip()

    def _build_image_part(self, image: ImageInput) -> dict:
        """Convert ImageInput to Gemini inline_data format."""
        return {
            "inline_data": {
                "mime_type": image.mime_type,
                "data": image.to_base64()
            }
        }

    def _generate_content(self, payload: dict) -> tuple[str, int, dict]:
        """Generate content with API version fallback."""
        versions = [self._api_version]
        if self._api_version != "v1":
            versions.append("v1")
        if self._api_version != "v1beta":
            versions.append("v1beta")

        last_json, last_status = {}, 0

        for v in versions:
            self._api_version = v
            base_url = self._get_base_url()
            url = f"{base_url}/models/{self._model}:generateContent"
            resp_json, status = self._http_request(url, payload)

            last_json, last_status = resp_json, status

            # Retry with different version if model not found
            if status == 404:
                error_msg = json.dumps(resp_json, ensure_ascii=False)
                if "not found for API version" in error_msg or "ListModels" in error_msg:
                    continue

            break

        return last_json, last_status

    def generate(
        self,
        prompt: str,
        images: Optional[List[ImageInput]] = None,
        system_instruction: Optional[str] = None,
        history: Optional[List[ChatMessage]] = None
    ) -> ModelResponse:
        """Generate text response from Gemini."""

        # Build contents array from history
        contents = []
        for msg in (history or []):
            role = "user" if msg.role == "user" else "model"
            parts = [{"text": msg.content}]
            for img in msg.images:
                parts.append(self._build_image_part(img))
            contents.append({"role": role, "parts": parts})

        # Add current prompt
        current_parts = [{"text": prompt}]
        for img in (images or []):
            current_parts.append(self._build_image_part(img))
        contents.append({"role": "user", "parts": current_parts})

        # Build payload
        payload = {"contents": contents}
        if system_instruction:
            payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        resp_json, status = self._generate_content(payload)

        # Handle errors
        if status == 0:
            raise ModelRequestError("gemini", "Network failure")
        if status == 429:
            raise ModelRateLimitError("gemini")
        if status >= 400:
            error_msg = json.dumps(resp_json, ensure_ascii=False)
            if "User location is not supported" in error_msg:
                raise ModelRequestError(
                    "gemini",
                    "User location is not supported. Check Google AI Studio project settings.",
                    status
                )
            raise ModelRequestError("gemini", error_msg, status)

        text = self._extract_text(resp_json)
        usage = resp_json.get("usageMetadata")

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
        """Generate structured JSON response conforming to a Pydantic schema."""

        # Build contents
        current_parts = [{"text": prompt}]
        for img in (images or []):
            current_parts.append(self._build_image_part(img))

        payload = {
            "contents": [{"role": "user", "parts": current_parts}],
            "generationConfig": {"responseMimeType": "application/json"}
        }
        if system_instruction:
            payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        resp_json, status = self._generate_content(payload)

        if status == 0:
            raise ModelRequestError("gemini", "Network failure")
        if status >= 400:
            raise ModelRequestError("gemini", json.dumps(resp_json), status)

        text = self._extract_text(resp_json)

        try:
            data = json.loads(text)
            return schema(**data)
        except json.JSONDecodeError as e:
            raise ModelResponseError("gemini", f"Invalid JSON response: {e}")
        except Exception as e:
            raise ModelResponseError("gemini", f"Schema validation failed: {e}")
