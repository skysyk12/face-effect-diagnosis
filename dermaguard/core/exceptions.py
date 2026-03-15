"""
Custom exceptions for DermaGuard AI.
"""


class DermaGuardError(Exception):
    """Base exception for all DermaGuard errors."""
    pass


# --- Model Errors ---

class ModelError(DermaGuardError):
    """Base exception for AI model errors."""
    pass


class ModelNotConfiguredError(ModelError):
    """Raised when trying to use a model without proper configuration."""

    def __init__(self, provider: str, missing_key: str):
        self.provider = provider
        self.missing_key = missing_key
        super().__init__(f"Model provider '{provider}' requires {missing_key} to be configured")


class ModelRequestError(ModelError):
    """Raised when a model API request fails."""

    def __init__(self, provider: str, message: str, status_code: int = None):
        self.provider = provider
        self.status_code = status_code
        super().__init__(f"[{provider}] API error: {message}")


class ModelResponseError(ModelError):
    """Raised when model response cannot be parsed."""

    def __init__(self, provider: str, message: str):
        self.provider = provider
        super().__init__(f"[{provider}] Response parsing error: {message}")


class ModelRateLimitError(ModelError):
    """Raised when hitting API rate limits."""

    def __init__(self, provider: str, retry_after: int = None):
        self.provider = provider
        self.retry_after = retry_after
        msg = f"[{provider}] Rate limit exceeded"
        if retry_after:
            msg += f", retry after {retry_after} seconds"
        super().__init__(msg)


# --- Skill Errors ---

class SkillError(DermaGuardError):
    """Base exception for skill-related errors."""
    pass


class SkillNotFoundError(SkillError):
    """Raised when a requested skill is not registered."""

    def __init__(self, skill_name: str):
        self.skill_name = skill_name
        super().__init__(f"Skill '{skill_name}' not found in registry")


class SkillExecutionError(SkillError):
    """Raised when skill execution fails."""

    def __init__(self, skill_name: str, message: str):
        self.skill_name = skill_name
        super().__init__(f"Skill '{skill_name}' execution failed: {message}")


# --- Storage Errors ---

class StorageError(DermaGuardError):
    """Base exception for storage-related errors."""
    pass


class DatabaseError(StorageError):
    """Raised when database operations fail."""
    pass


class RecordNotFoundError(StorageError):
    """Raised when a requested record doesn't exist."""

    def __init__(self, entity_type: str, identifier: str):
        self.entity_type = entity_type
        self.identifier = identifier
        super().__init__(f"{entity_type} with identifier '{identifier}' not found")


# --- Image Processing Errors ---

class ImageError(DermaGuardError):
    """Base exception for image processing errors."""
    pass


class UnsupportedImageFormatError(ImageError):
    """Raised when image format is not supported."""

    def __init__(self, format: str, supported: list):
        self.format = format
        self.supported = supported
        super().__init__(f"Image format '{format}' not supported. Supported: {supported}")


class ImageProcessingError(ImageError):
    """Raised when image processing fails."""
    pass


# --- Validation Errors ---

class ValidationError(DermaGuardError):
    """Raised when input validation fails."""
    pass


class InvalidDateError(ValidationError):
    """Raised when date is invalid or out of range."""
    pass


class InvalidScoreError(ValidationError):
    """Raised when a score is out of valid range."""

    def __init__(self, field: str, value: int, min_val: int, max_val: int):
        self.field = field
        self.value = value
        super().__init__(f"{field} must be between {min_val} and {max_val}, got {value}")
