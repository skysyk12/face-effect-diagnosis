"""
Plugin-style skill system for DermaGuard AI.

Skills are modular, self-contained units of functionality that can be
dynamically registered and executed by the Agent.
"""

from abc import ABC, abstractmethod
from typing import Dict, Type, List, Any, Optional
from pydantic import BaseModel


class SkillContext(BaseModel):
    """Context passed to skill execution."""
    user_id: Optional[str] = None
    model_provider: Optional[str] = None
    extra: Dict[str, Any] = {}

    class Config:
        arbitrary_types_allowed = True


class SkillResult(BaseModel):
    """Result from skill execution."""
    success: bool
    data: Dict[str, Any] = {}
    message: Optional[str] = None
    error: Optional[str] = None

    @classmethod
    def ok(cls, data: Dict[str, Any] = None, message: str = None) -> "SkillResult":
        """Create a successful result."""
        return cls(success=True, data=data or {}, message=message)

    @classmethod
    def fail(cls, error: str) -> "SkillResult":
        """Create a failed result."""
        return cls(success=False, error=error)


class Skill(ABC):
    """
    Abstract base class for all skills.

    Skills are the building blocks of the Agent's capabilities.
    Each skill encapsulates a specific piece of functionality.
    """

    # These should be overridden by subclasses
    name: str = "base_skill"
    description: str = "Base skill"
    version: str = "1.0.0"

    def __init__(self):
        self._model_provider = None
        self._repository = None

    def set_model_provider(self, provider) -> None:
        """Inject model provider for AI-powered skills."""
        self._model_provider = provider

    def set_repository(self, repository) -> None:
        """Inject repository for data-backed skills."""
        self._repository = repository

    @property
    @abstractmethod
    def parameters_schema(self) -> Dict[str, Any]:
        """
        Return JSON Schema for skill parameters.

        This is used for validation and documentation.
        """
        pass

    @abstractmethod
    def execute(self, context: SkillContext, **kwargs) -> SkillResult:
        """
        Execute the skill with given parameters.

        Args:
            context: Execution context
            **kwargs: Skill-specific parameters

        Returns:
            SkillResult with execution outcome
        """
        pass

    def validate_params(self, **kwargs) -> Optional[str]:
        """
        Validate parameters before execution.

        Returns error message if validation fails, None otherwise.
        """
        return None


class SkillRegistry:
    """
    Central registry for all available skills.

    Provides registration, discovery, and instantiation of skills.
    """

    _skills: Dict[str, Type[Skill]] = {}
    _instances: Dict[str, Skill] = {}

    @classmethod
    def register(cls, skill_class: Type[Skill]) -> Type[Skill]:
        """
        Register a skill class.

        Can be used as a decorator:
            @SkillRegistry.register
            class MySkill(Skill):
                ...
        """
        cls._skills[skill_class.name] = skill_class
        return skill_class

    @classmethod
    def get_class(cls, name: str) -> Optional[Type[Skill]]:
        """Get a skill class by name."""
        return cls._skills.get(name)

    @classmethod
    def get_instance(cls, name: str) -> Optional[Skill]:
        """
        Get a skill instance by name.

        Creates and caches instances for reuse.
        """
        if name not in cls._instances:
            skill_class = cls._skills.get(name)
            if skill_class is None:
                return None
            cls._instances[name] = skill_class()
        return cls._instances[name]

    @classmethod
    def list_all(cls) -> List[str]:
        """List all registered skill names."""
        return list(cls._skills.keys())

    @classmethod
    def list_skills(cls) -> List[Dict[str, str]]:
        """List all skills with their metadata."""
        return [
            {
                "name": skill_class.name,
                "description": skill_class.description,
                "version": skill_class.version
            }
            for skill_class in cls._skills.values()
        ]

    @classmethod
    def clear(cls) -> None:
        """Clear all registered skills (for testing)."""
        cls._skills.clear()
        cls._instances.clear()


def register_skill(skill_class: Type[Skill]) -> Type[Skill]:
    """Convenience decorator for skill registration."""
    return SkillRegistry.register(skill_class)


def get_skill(name: str) -> Optional[Skill]:
    """Get a skill instance by name."""
    return SkillRegistry.get_instance(name)


def list_skills() -> List[Dict[str, str]]:
    """List all available skills."""
    return SkillRegistry.list_skills()


def auto_discover_skills():
    """
    Automatically discover and register skills from the skills package.

    This imports all skill modules to trigger their registration.
    """
    from . import skin_analysis
    from . import routine_manager
    from . import ingredient_analyzer
    # Add more skill imports as they are created
