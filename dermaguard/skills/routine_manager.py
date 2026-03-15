"""
Routine Manager Skill - Skincare routine tracking and management.

Helps users create, track, and optimize their morning and evening
skincare routines.
"""

from typing import Dict, Any, Optional, List
from datetime import datetime, date

from .base import Skill, SkillContext, SkillResult, register_skill
from ..storage.models import Routine, RoutineStep, ProductCategory


@register_skill
class RoutineManagerSkill(Skill):
    """
    Manage skincare routines (morning/evening).

    Features:
    - Create and edit routines
    - Track routine adherence
    - Get routine recommendations based on skin condition
    """

    name = "routine_manager"
    description = "Manage and track morning/evening skincare routines"
    version = "1.0.0"

    # Recommended order of skincare steps
    STEP_ORDER = {
        ProductCategory.CLEANSER: 1,
        ProductCategory.TONER: 2,
        ProductCategory.SERUM: 3,
        ProductCategory.EYE_CREAM: 4,
        ProductCategory.MOISTURIZER: 5,
        ProductCategory.SUNSCREEN: 6,  # Morning only
        ProductCategory.TREATMENT: 3,  # Usually after toner
        ProductCategory.MASK: 7,       # Weekly
    }

    @property
    def parameters_schema(self) -> Dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": ["create", "update", "delete", "list", "get", "log_usage", "suggest"],
                    "description": "Action to perform"
                },
                "routine_id": {
                    "type": "integer",
                    "description": "Routine ID for update/delete/get operations"
                },
                "routine_name": {
                    "type": "string",
                    "description": "Name for new routine (e.g., 'Morning', 'Evening')"
                },
                "steps": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "product_name": {"type": "string"},
                            "category": {"type": "string"},
                            "wait_time_seconds": {"type": "integer"}
                        }
                    }
                },
                "skin_concerns": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Skin concerns for routine suggestions"
                }
            },
            "required": ["action"]
        }

    def execute(
        self,
        context: SkillContext,
        action: str,
        routine_id: Optional[int] = None,
        routine_name: Optional[str] = None,
        steps: Optional[List[Dict]] = None,
        skin_concerns: Optional[List[str]] = None
    ) -> SkillResult:
        """Execute routine management action."""

        if action == "create":
            return self._create_routine(routine_name, steps)
        elif action == "update":
            return self._update_routine(routine_id, routine_name, steps)
        elif action == "delete":
            return self._delete_routine(routine_id)
        elif action == "list":
            return self._list_routines()
        elif action == "get":
            return self._get_routine(routine_id)
        elif action == "log_usage":
            return self._log_routine_usage(routine_id)
        elif action == "suggest":
            return self._suggest_routine(skin_concerns, routine_name)
        else:
            return SkillResult.fail(f"Unknown action: {action}")

    def _create_routine(
        self,
        name: Optional[str],
        steps_data: Optional[List[Dict]]
    ) -> SkillResult:
        """Create a new skincare routine."""
        if not self._repository:
            return SkillResult.fail("Repository not configured")

        if not name:
            return SkillResult.fail("Routine name is required")

        # Parse steps
        steps = []
        if steps_data:
            for i, step_data in enumerate(steps_data):
                category = step_data.get("category", "other")
                try:
                    cat_enum = ProductCategory(category.lower())
                except ValueError:
                    cat_enum = ProductCategory.OTHER

                step = RoutineStep(
                    order=step_data.get("order", i + 1),
                    product_name=step_data.get("product_name", f"Step {i + 1}"),
                    category=cat_enum,
                    wait_time_seconds=step_data.get("wait_time_seconds"),
                    notes=step_data.get("notes")
                )
                steps.append(step)

        # Sort by recommended order if no explicit order
        if steps and all(s.order == i + 1 for i, s in enumerate(steps)):
            steps.sort(key=lambda s: self.STEP_ORDER.get(ProductCategory(s.category), 99))
            for i, step in enumerate(steps):
                step.order = i + 1

        routine = Routine(name=name, steps=steps)
        saved = self._repository.save_routine(routine)

        return SkillResult.ok(
            data={"routine": saved.model_dump()},
            message=f"Created routine '{name}' with {len(steps)} steps"
        )

    def _update_routine(
        self,
        routine_id: Optional[int],
        name: Optional[str],
        steps_data: Optional[List[Dict]]
    ) -> SkillResult:
        """Update an existing routine."""
        if not self._repository:
            return SkillResult.fail("Repository not configured")

        if not routine_id:
            return SkillResult.fail("Routine ID is required")

        existing = self._repository.get_routine(routine_id)
        if not existing:
            return SkillResult.fail(f"Routine {routine_id} not found")

        # Update name if provided
        if name:
            existing.name = name

        # Update steps if provided
        if steps_data is not None:
            steps = []
            for i, step_data in enumerate(steps_data):
                category = step_data.get("category", "other")
                try:
                    cat_enum = ProductCategory(category.lower())
                except ValueError:
                    cat_enum = ProductCategory.OTHER

                step = RoutineStep(
                    order=step_data.get("order", i + 1),
                    product_name=step_data.get("product_name", f"Step {i + 1}"),
                    category=cat_enum,
                    wait_time_seconds=step_data.get("wait_time_seconds"),
                    notes=step_data.get("notes")
                )
                steps.append(step)
            existing.steps = steps

        saved = self._repository.save_routine(existing)

        return SkillResult.ok(
            data={"routine": saved.model_dump()},
            message=f"Updated routine '{saved.name}'"
        )

    def _delete_routine(self, routine_id: Optional[int]) -> SkillResult:
        """Delete a routine."""
        if not self._repository:
            return SkillResult.fail("Repository not configured")

        if not routine_id:
            return SkillResult.fail("Routine ID is required")

        self._repository.delete_routine(routine_id)
        return SkillResult.ok(message=f"Deleted routine {routine_id}")

    def _list_routines(self) -> SkillResult:
        """List all routines."""
        if not self._repository:
            return SkillResult.fail("Repository not configured")

        routines = self._repository.get_routines()
        return SkillResult.ok(
            data={"routines": [r.model_dump() for r in routines]},
            message=f"Found {len(routines)} routines"
        )

    def _get_routine(self, routine_id: Optional[int]) -> SkillResult:
        """Get a specific routine."""
        if not self._repository:
            return SkillResult.fail("Repository not configured")

        if not routine_id:
            return SkillResult.fail("Routine ID is required")

        routine = self._repository.get_routine(routine_id)
        if not routine:
            return SkillResult.fail(f"Routine {routine_id} not found")

        return SkillResult.ok(data={"routine": routine.model_dump()})

    def _log_routine_usage(self, routine_id: Optional[int]) -> SkillResult:
        """Log that a routine was used today."""
        # This would integrate with the daily log system
        return SkillResult.ok(
            data={"logged_at": datetime.now().isoformat()},
            message="Routine usage logged"
        )

    def _suggest_routine(
        self,
        skin_concerns: Optional[List[str]],
        routine_type: Optional[str]
    ) -> SkillResult:
        """Suggest a routine based on skin concerns."""
        concerns = skin_concerns or []
        is_morning = routine_type and "morning" in routine_type.lower()

        suggested_steps = []

        # Always start with cleanser
        suggested_steps.append({
            "category": "cleanser",
            "product_name": "Gentle Foaming Cleanser" if is_morning else "Oil-based Cleanser (first cleanse)",
            "order": 1
        })

        if not is_morning:
            suggested_steps.append({
                "category": "cleanser",
                "product_name": "Water-based Cleanser (second cleanse)",
                "order": 2
            })

        # Toner
        suggested_steps.append({
            "category": "toner",
            "product_name": "Hydrating Toner",
            "order": len(suggested_steps) + 1
        })

        # Treatments based on concerns
        if "acne" in concerns or "breakouts" in concerns:
            suggested_steps.append({
                "category": "treatment",
                "product_name": "Salicylic Acid Treatment (PM only)" if not is_morning else "Niacinamide Serum",
                "order": len(suggested_steps) + 1,
                "notes": "Target problem areas"
            })

        if "redness" in concerns or "sensitivity" in concerns:
            suggested_steps.append({
                "category": "serum",
                "product_name": "Centella/Cica Serum",
                "order": len(suggested_steps) + 1
            })

        if "pigmentation" in concerns or "dark spots" in concerns:
            suggested_steps.append({
                "category": "serum",
                "product_name": "Vitamin C Serum" if is_morning else "Retinol (start slow)",
                "order": len(suggested_steps) + 1
            })

        if "dryness" in concerns or "dehydration" in concerns:
            suggested_steps.append({
                "category": "serum",
                "product_name": "Hyaluronic Acid Serum",
                "order": len(suggested_steps) + 1
            })

        # Moisturizer
        suggested_steps.append({
            "category": "moisturizer",
            "product_name": "Lightweight Gel Moisturizer" if is_morning else "Rich Night Cream",
            "order": len(suggested_steps) + 1
        })

        # Sunscreen (morning only)
        if is_morning:
            suggested_steps.append({
                "category": "sunscreen",
                "product_name": "Broad Spectrum SPF 50",
                "order": len(suggested_steps) + 1,
                "notes": "Apply generously, reapply every 2 hours if outdoors"
            })

        routine_name = "Morning Routine" if is_morning else "Evening Routine"

        return SkillResult.ok(
            data={
                "suggested_routine": {
                    "name": routine_name,
                    "steps": suggested_steps,
                    "based_on_concerns": concerns
                }
            },
            message=f"Suggested {len(suggested_steps)}-step {routine_name.lower()}"
        )
