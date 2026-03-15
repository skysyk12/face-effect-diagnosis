"""
Skin Analysis Skill - Deep skin texture and condition analysis.

This is the highest priority feature, providing comprehensive skin analysis
including redness, acne, pores, texture, pigmentation, and hydration.
"""

from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field
from datetime import datetime

from .base import Skill, SkillContext, SkillResult, register_skill
from ..models.base import ImageInput, get_provider
from ..storage.models import SkinCondition, SkinAnalysisResult


class SkinMetricsSchema(BaseModel):
    """Schema for AI-extracted skin metrics."""
    redness_score: int = Field(ge=0, le=10, description="Redness severity 0-10")
    acne_count: int = Field(ge=0, description="Number of active acne lesions")
    pore_visibility: int = Field(default=5, ge=0, le=10, description="Pore visibility 0-10")
    texture_score: int = Field(default=5, ge=0, le=10, description="Skin texture quality 0-10")
    pigmentation_score: int = Field(default=0, ge=0, le=10, description="Pigmentation/dark spots 0-10")
    hydration_estimate: int = Field(default=5, ge=0, le=10, description="Estimated hydration 0-10")
    summary: str = Field(description="Brief summary of skin condition")
    areas_of_concern: List[str] = Field(default_factory=list, description="Specific facial areas with issues")


@register_skill
class SkinAnalysisSkill(Skill):
    """
    Comprehensive skin analysis using AI vision models.

    Analyzes facial images for:
    - Redness/inflammation levels
    - Acne count and severity
    - Pore visibility
    - Skin texture quality
    - Pigmentation/dark spots
    - Hydration estimation
    """

    name = "skin_analysis"
    description = "Deep skin texture and condition analysis from facial photos"
    version = "2.0.0"

    ANALYSIS_PROMPT = """
You are an expert dermatologist AI analyzing a facial skin photo.

Analyze the image carefully and provide a detailed assessment of:

1. **Redness (0-10)**: Overall facial redness/inflammation level
   - 0 = No redness
   - 5 = Moderate redness
   - 10 = Severe inflammation

2. **Acne Count**: Count visible active acne lesions (pimples, whiteheads, cysts)

3. **Pore Visibility (0-10)**: How visible/enlarged the pores appear
   - 0 = Barely visible
   - 10 = Very enlarged and visible

4. **Texture Score (0-10)**: Overall skin texture quality
   - 10 = Smooth, even texture
   - 0 = Very rough, uneven

5. **Pigmentation (0-10)**: Dark spots, hyperpigmentation, uneven skin tone
   - 0 = Even skin tone
   - 10 = Severe hyperpigmentation

6. **Hydration Estimate (0-10)**: Estimated skin hydration level
   - 0 = Very dry, flaky
   - 10 = Well hydrated, dewy

7. **Areas of Concern**: List specific facial areas with issues
   Examples: "forehead", "jawline", "cheeks", "nose", "chin", "under-eyes"

8. **Summary**: Brief 2-3 sentence summary of overall skin condition

Respond in JSON format only.
"""

    @property
    def parameters_schema(self) -> Dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "image_path": {
                    "type": "string",
                    "description": "Path to the facial image to analyze"
                },
                "model_provider": {
                    "type": "string",
                    "enum": ["gemini", "claude", "openai"],
                    "description": "AI model to use for analysis"
                },
                "include_recommendations": {
                    "type": "boolean",
                    "default": False,
                    "description": "Whether to include skincare recommendations"
                }
            },
            "required": ["image_path"]
        }

    def execute(
        self,
        context: SkillContext,
        image_path: str,
        model_provider: Optional[str] = None,
        include_recommendations: bool = False
    ) -> SkillResult:
        """
        Analyze a facial image for skin condition.

        Args:
            context: Execution context
            image_path: Path to the image file
            model_provider: Which AI provider to use (default: from settings)
            include_recommendations: Whether to include care recommendations

        Returns:
            SkillResult with skin analysis data
        """
        try:
            # Get model provider
            provider = self._model_provider or get_provider(
                model_provider or context.model_provider
            )

            # Prepare image
            image = ImageInput.from_path(image_path)

            # Build prompt
            prompt = self.ANALYSIS_PROMPT
            if include_recommendations:
                prompt += "\n\nAlso provide 3-5 specific skincare recommendations based on the analysis."

            # Get structured response
            metrics = provider.generate_structured(
                prompt=prompt,
                schema=SkinMetricsSchema,
                images=[image]
            )

            # Build SkinCondition
            condition = SkinCondition(
                redness_score=metrics.redness_score,
                acne_count=metrics.acne_count,
                pore_visibility=metrics.pore_visibility,
                texture_score=metrics.texture_score,
                pigmentation_score=metrics.pigmentation_score,
                hydration_estimate=metrics.hydration_estimate
            )

            # Build result
            result_data = {
                "condition": condition.model_dump(),
                "summary": metrics.summary,
                "areas_of_concern": metrics.areas_of_concern,
                "analyzed_at": datetime.now().isoformat(),
                "model_used": provider.model_id
            }

            return SkillResult.ok(data=result_data, message=metrics.summary)

        except FileNotFoundError as e:
            return SkillResult.fail(f"Image not found: {e}")
        except Exception as e:
            return SkillResult.fail(f"Analysis failed: {str(e)}")

    def quick_analyze(self, image_path: str) -> Optional[SkinCondition]:
        """
        Quick analysis returning just the SkinCondition.

        Convenience method for simple use cases.
        """
        result = self.execute(SkillContext(), image_path=image_path)
        if result.success:
            return SkinCondition(**result.data["condition"])
        return None


@register_skill
class SkinComparisonSkill(Skill):
    """
    Compare skin condition across multiple images/dates.

    Useful for tracking progress over time.
    """

    name = "skin_comparison"
    description = "Compare skin condition between multiple photos or time periods"
    version = "1.0.0"

    COMPARISON_PROMPT = """
You are an expert dermatologist comparing two facial skin photos.

BEFORE image is from an earlier date, AFTER image is from a later date.

Analyze both images and provide:
1. **Overall Improvement Score (-5 to +5)**:
   - -5 = Significantly worse
   - 0 = No change
   - +5 = Significantly improved

2. **Category Changes**: For each category, note if it improved, stayed same, or worsened:
   - Redness
   - Acne
   - Pores
   - Texture
   - Pigmentation
   - Hydration

3. **Key Observations**: What specific changes are visible?

4. **Recommendations**: Based on the progress, what should the user focus on?

Respond in JSON format.
"""

    @property
    def parameters_schema(self) -> Dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "before_image": {"type": "string"},
                "after_image": {"type": "string"},
                "days_between": {"type": "integer"}
            },
            "required": ["before_image", "after_image"]
        }

    def execute(
        self,
        context: SkillContext,
        before_image: str,
        after_image: str,
        days_between: Optional[int] = None
    ) -> SkillResult:
        """Compare two skin images."""
        try:
            provider = self._model_provider or get_provider(context.model_provider)

            images = [
                ImageInput.from_path(before_image),
                ImageInput.from_path(after_image)
            ]

            prompt = self.COMPARISON_PROMPT
            if days_between:
                prompt = f"The photos are {days_between} days apart.\n\n" + prompt

            response = provider.generate(
                prompt=prompt,
                images=images
            )

            return SkillResult.ok(
                data={"comparison": response.text},
                message="Comparison complete"
            )

        except Exception as e:
            return SkillResult.fail(f"Comparison failed: {str(e)}")
