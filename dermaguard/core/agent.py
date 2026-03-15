"""
DermaGuard Agent - Main orchestrator for the skincare AI assistant.

The Agent coordinates between models, skills, and storage to provide
a unified interface for all skincare-related operations.
"""

from typing import List, Optional, Dict, Any
from datetime import date, datetime
import os
import json

from .config import settings
from .exceptions import SkillNotFoundError, SkillExecutionError
from ..models.base import ModelProvider, get_provider, ImageInput, ChatMessage
from ..storage.base import Repository
from ..storage.sqlite import get_repository
from ..storage.models import SkinLog, SkinLogCreate, SkinCondition
from ..skills.base import (
    Skill, SkillRegistry, SkillContext, SkillResult,
    auto_discover_skills, get_skill
)


class DermaGuardAgent:
    """
    Main AI agent for skincare assistance.

    Provides:
    - Conversational AI with skin health context
    - Skill-based task execution
    - Data persistence and retrieval
    """

    def __init__(
        self,
        model_provider: Optional[ModelProvider] = None,
        repository: Optional[Repository] = None,
        model_name: Optional[str] = None
    ):
        """
        Initialize the DermaGuard Agent.

        Args:
            model_provider: AI model provider (auto-created if None)
            repository: Data repository (auto-created if None)
            model_name: Override default model provider
        """
        self._model = model_provider or get_provider(model_name)
        self._repo = repository or get_repository()
        self._chat_history: List[ChatMessage] = []

        # Auto-discover and register all skills
        auto_discover_skills()

        # Inject dependencies into skills
        self._setup_skills()

    def _setup_skills(self):
        """Inject dependencies into registered skills."""
        for skill_name in SkillRegistry.list_all():
            skill = SkillRegistry.get_instance(skill_name)
            if skill:
                skill.set_model_provider(self._model)
                skill.set_repository(self._repo)

    # --- Conversational Interface ---

    def chat(
        self,
        message: str,
        images: Optional[List[str]] = None,
        include_history: bool = True
    ) -> str:
        """
        Send a message to the AI dermatologist.

        Args:
            message: User message
            images: Optional list of image paths to include
            include_history: Whether to include conversation history

        Returns:
            AI response text
        """
        # Build context from recent logs
        context = self._build_context()

        # Prepare images
        image_inputs = []
        if images:
            for img_path in images:
                if os.path.exists(img_path):
                    try:
                        image_inputs.append(ImageInput.from_path(img_path))
                    except Exception:
                        pass

        # Build system prompt
        system_prompt = self._build_system_prompt(context)

        # Get history if requested
        history = self._chat_history if include_history else None

        # Generate response
        response = self._model.generate(
            prompt=message,
            images=image_inputs if image_inputs else None,
            system_instruction=system_prompt,
            history=history
        )

        # Update chat history
        user_msg = ChatMessage(role="user", content=message, images=image_inputs)
        assistant_msg = ChatMessage(role="assistant", content=response.text)
        self._chat_history.append(user_msg)
        self._chat_history.append(assistant_msg)

        return response.text

    def _build_context(self, days: int = 30) -> str:
        """Build context string from recent skin logs."""
        logs = self._repo.get_logs(days=days)

        if not logs:
            return "No historical data available."

        records = []
        for log in logs:
            record = {
                "date": str(log.date),
                "redness": log.condition.redness_score,
                "acne": log.condition.acne_count,
                "sleep": log.sleep_hours,
                "triggers": log.diet_tags,
                "notes": log.notes,
                "has_photos": len(log.image_paths) > 0
            }
            records.append(record)

        return json.dumps(records, indent=2, ensure_ascii=False)

    def _build_system_prompt(self, context: str) -> str:
        """Build the system prompt for the AI."""
        return f"""
You are Dr. Derma, an empathetic and highly skilled Expert Dermatologist AI.
Your goal is to help the user manage their skin health comprehensively.

You have access to:
1. The user's skin logs for the last 30 days
2. Photos when provided

CAPABILITIES:
1. Analyze correlations between lifestyle factors and skin condition
2. Visual diagnosis with spatial reasoning (jawline, cheeks, forehead, etc.)
3. Product and ingredient recommendations
4. Routine optimization suggestions
5. Progress tracking over time

USER HISTORY DATA:
{context}

GUIDELINES:
- Be empathetic but evidence-based
- Reference specific data points when giving advice
- If photos are provided, analyze them carefully
- Ask clarifying questions when needed
- Suggest actionable steps
"""

    def clear_history(self):
        """Clear conversation history."""
        self._chat_history.clear()

    # --- Skill Execution ---

    def execute_skill(self, skill_name: str, **kwargs) -> SkillResult:
        """
        Execute a registered skill.

        Args:
            skill_name: Name of the skill to execute
            **kwargs: Parameters for the skill

        Returns:
            SkillResult with execution outcome
        """
        skill = get_skill(skill_name)
        if not skill:
            raise SkillNotFoundError(skill_name)

        context = SkillContext(model_provider=self._model.name)

        try:
            return skill.execute(context, **kwargs)
        except Exception as e:
            raise SkillExecutionError(skill_name, str(e))

    def list_skills(self) -> List[Dict[str, str]]:
        """List all available skills."""
        return SkillRegistry.list_skills()

    # --- Convenience Methods ---

    def analyze_skin(
        self,
        image_path: str,
        include_recommendations: bool = False
    ) -> Optional[SkinCondition]:
        """
        Analyze skin condition from an image.

        Convenience method wrapping the skin_analysis skill.
        """
        result = self.execute_skill(
            "skin_analysis",
            image_path=image_path,
            include_recommendations=include_recommendations
        )

        if result.success:
            return SkinCondition(**result.data["condition"])
        return None

    def log_analysis(
        self,
        image_path: str,
        log_date: Optional[date] = None,
        side: str = "left"
    ) -> Optional[SkinLog]:
        """
        Analyze an image and save the results to the log.

        Args:
            image_path: Path to the facial image
            log_date: Date for the log entry (default: today)
            side: Which side of face ("left" or "right")

        Returns:
            Updated SkinLog or None if analysis failed
        """
        log_date = log_date or date.today()

        result = self.execute_skill("skin_analysis", image_path=image_path)

        if not result.success:
            return None

        condition = result.data["condition"]

        return self._repo.update_log_from_ai(
            log_date=log_date,
            redness_score=condition["redness_score"],
            acne_count=condition["acne_count"],
            ai_summary=result.data.get("summary", ""),
            image_path=image_path,
            side=side
        )

    def get_logs(self, days: int = 30) -> List[SkinLog]:
        """Get recent skin logs."""
        return self._repo.get_logs(days=days)

    def save_log(
        self,
        log_date: date,
        redness_score: Optional[int] = None,
        acne_count: Optional[int] = None,
        sleep_hours: Optional[float] = None,
        diet_tags: Optional[List[str]] = None,
        notes: Optional[str] = None
    ) -> SkinLog:
        """Manually save a skin log entry."""
        log = SkinLogCreate(
            date=log_date,
            redness_score=redness_score,
            acne_count=acne_count,
            sleep_hours=sleep_hours,
            diet_tags=diet_tags or [],
            notes=notes
        )
        return self._repo.save_log(log)

    def analyze_ingredients(
        self,
        ingredients_text: Optional[str] = None,
        image_path: Optional[str] = None
    ) -> SkillResult:
        """Analyze product ingredients."""
        return self.execute_skill(
            "ingredient_analyzer",
            ingredients_text=ingredients_text,
            image_path=image_path
        )

    def suggest_routine(
        self,
        routine_type: str = "morning",
        skin_concerns: Optional[List[str]] = None
    ) -> SkillResult:
        """Get routine suggestions."""
        return self.execute_skill(
            "routine_manager",
            action="suggest",
            routine_name=routine_type,
            skin_concerns=skin_concerns or []
        )

    # --- Properties ---

    @property
    def model_name(self) -> str:
        """Current model being used."""
        return self._model.model_id

    def switch_model(self, provider_name: str):
        """Switch to a different AI model provider."""
        self._model = get_provider(provider_name)
        self._setup_skills()  # Re-inject new model into skills


def create_agent(
    model: Optional[str] = None,
    db_path: Optional[str] = None
) -> DermaGuardAgent:
    """
    Factory function to create a configured agent.

    Args:
        model: Model provider name (gemini, claude, openai)
        db_path: Custom database path

    Returns:
        Configured DermaGuardAgent instance
    """
    from ..storage.sqlite import SQLiteRepository

    repo = None
    if db_path:
        repo = SQLiteRepository(db_path)
        repo.initialize()

    return DermaGuardAgent(
        model_name=model,
        repository=repo
    )
