"""
Ingredient Analyzer Skill - Product ingredient analysis.

Analyzes skincare product ingredients for safety, effectiveness,
and compatibility with user's skin concerns.
"""

from typing import Dict, Any, Optional, List
from pydantic import BaseModel, Field

from .base import Skill, SkillContext, SkillResult, register_skill
from ..models.base import ImageInput, get_provider
from ..storage.models import Ingredient


class IngredientAnalysisSchema(BaseModel):
    """Schema for AI-analyzed ingredients."""
    ingredients: List[Dict[str, Any]] = Field(
        description="List of ingredients with analysis"
    )
    overall_safety: int = Field(
        ge=1, le=5,
        description="Overall safety rating 1-5"
    )
    comedogenic_risk: str = Field(
        description="Low, Medium, or High"
    )
    key_actives: List[str] = Field(
        default_factory=list,
        description="Key active ingredients"
    )
    potential_irritants: List[str] = Field(
        default_factory=list,
        description="Ingredients that may cause irritation"
    )
    summary: str = Field(
        description="Overall product summary"
    )
    skin_type_suitability: List[str] = Field(
        default_factory=list,
        description="Suitable skin types"
    )


@register_skill
class IngredientAnalyzerSkill(Skill):
    """
    Analyze skincare product ingredients.

    Features:
    - Parse ingredient lists from text or images
    - Identify key active ingredients
    - Assess safety and comedogenic ratings
    - Check for potential irritants
    - Recommend for specific skin types
    """

    name = "ingredient_analyzer"
    description = "Analyze skincare product ingredients for safety and effectiveness"
    version = "1.0.0"

    TEXT_ANALYSIS_PROMPT = """
You are an expert cosmetic chemist analyzing a skincare product ingredient list.

Analyze the following ingredient list and provide:

1. **Ingredients Analysis**: For each significant ingredient, provide:
   - Name (common and INCI if known)
   - Function (what it does in the product)
   - Safety rating (1-5, where 5 is safest)
   - Comedogenic rating (0-5, where 0 is non-comedogenic)
   - Notes (any concerns or benefits)

2. **Overall Safety Rating (1-5)**: Based on ingredient safety

3. **Comedogenic Risk**: Low, Medium, or High

4. **Key Actives**: List the main active/beneficial ingredients

5. **Potential Irritants**: List any ingredients that may cause sensitivity

6. **Skin Type Suitability**: Which skin types this product is best for
   (oily, dry, combination, sensitive, acne-prone, normal)

7. **Summary**: Brief overall assessment of the product

INGREDIENT LIST:
{ingredients}

Respond in JSON format.
"""

    IMAGE_ANALYSIS_PROMPT = """
You are an expert cosmetic chemist. I'm showing you an image of a skincare product's ingredient list.

Please:
1. Read and extract all ingredients from the image
2. Analyze each significant ingredient for:
   - Function
   - Safety rating (1-5)
   - Comedogenic rating (0-5)

3. Provide:
   - Overall safety rating (1-5)
   - Comedogenic risk (Low/Medium/High)
   - Key active ingredients
   - Potential irritants
   - Suitable skin types
   - Brief summary

Respond in JSON format.
"""

    # Common ingredient database for quick lookups
    KNOWN_INGREDIENTS = {
        "niacinamide": {
            "function": "Brightening, pore-minimizing, anti-inflammatory",
            "safety_rating": 5,
            "comedogenic_rating": 0,
            "skin_types": ["all"]
        },
        "salicylic acid": {
            "function": "BHA exfoliant, anti-acne",
            "safety_rating": 4,
            "comedogenic_rating": 0,
            "skin_types": ["oily", "acne-prone"]
        },
        "hyaluronic acid": {
            "function": "Hydration, moisture retention",
            "safety_rating": 5,
            "comedogenic_rating": 0,
            "skin_types": ["all"]
        },
        "retinol": {
            "function": "Anti-aging, cell turnover",
            "safety_rating": 3,
            "comedogenic_rating": 0,
            "skin_types": ["normal", "oily", "combination"]
        },
        "vitamin c": {
            "function": "Antioxidant, brightening",
            "safety_rating": 4,
            "comedogenic_rating": 0,
            "skin_types": ["all"]
        },
        "fragrance": {
            "function": "Scent",
            "safety_rating": 2,
            "comedogenic_rating": 1,
            "skin_types": ["normal"],
            "notes": "Potential irritant, avoid for sensitive skin"
        },
        "alcohol denat": {
            "function": "Solvent, quick-dry",
            "safety_rating": 2,
            "comedogenic_rating": 0,
            "skin_types": ["oily"],
            "notes": "May be drying for sensitive/dry skin"
        },
        "coconut oil": {
            "function": "Emollient, moisturizing",
            "safety_rating": 5,
            "comedogenic_rating": 4,
            "skin_types": ["dry"],
            "notes": "Highly comedogenic, avoid for acne-prone skin"
        }
    }

    @property
    def parameters_schema(self) -> Dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "ingredients_text": {
                    "type": "string",
                    "description": "Text of ingredient list"
                },
                "image_path": {
                    "type": "string",
                    "description": "Path to image of ingredient list"
                },
                "skin_concerns": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "User's skin concerns for compatibility check"
                },
                "use_ai": {
                    "type": "boolean",
                    "default": True,
                    "description": "Whether to use AI for analysis"
                }
            }
        }

    def execute(
        self,
        context: SkillContext,
        ingredients_text: Optional[str] = None,
        image_path: Optional[str] = None,
        skin_concerns: Optional[List[str]] = None,
        use_ai: bool = True
    ) -> SkillResult:
        """Analyze ingredients from text or image."""

        if not ingredients_text and not image_path:
            return SkillResult.fail("Either ingredients_text or image_path is required")

        try:
            if use_ai and (image_path or len(ingredients_text or "") > 50):
                return self._ai_analysis(
                    ingredients_text, image_path, skin_concerns, context
                )
            else:
                return self._quick_analysis(ingredients_text, skin_concerns)

        except Exception as e:
            return SkillResult.fail(f"Analysis failed: {str(e)}")

    def _ai_analysis(
        self,
        ingredients_text: Optional[str],
        image_path: Optional[str],
        skin_concerns: Optional[List[str]],
        context: SkillContext
    ) -> SkillResult:
        """Use AI model for comprehensive analysis."""

        provider = self._model_provider or get_provider(context.model_provider)

        if image_path:
            # Image-based analysis
            image = ImageInput.from_path(image_path)
            result = provider.generate_structured(
                prompt=self.IMAGE_ANALYSIS_PROMPT,
                schema=IngredientAnalysisSchema,
                images=[image]
            )
        else:
            # Text-based analysis
            prompt = self.TEXT_ANALYSIS_PROMPT.format(ingredients=ingredients_text)
            result = provider.generate_structured(
                prompt=prompt,
                schema=IngredientAnalysisSchema
            )

        # Check compatibility with user concerns
        compatibility_notes = []
        if skin_concerns:
            compatibility_notes = self._check_compatibility(
                result.potential_irritants,
                result.skin_type_suitability,
                skin_concerns
            )

        return SkillResult.ok(
            data={
                "ingredients": result.ingredients,
                "overall_safety": result.overall_safety,
                "comedogenic_risk": result.comedogenic_risk,
                "key_actives": result.key_actives,
                "potential_irritants": result.potential_irritants,
                "skin_type_suitability": result.skin_type_suitability,
                "summary": result.summary,
                "compatibility_notes": compatibility_notes
            },
            message=result.summary
        )

    def _quick_analysis(
        self,
        ingredients_text: str,
        skin_concerns: Optional[List[str]]
    ) -> SkillResult:
        """Quick analysis using built-in ingredient database."""

        # Parse ingredient list
        ingredients = self._parse_ingredients(ingredients_text)

        analyzed = []
        key_actives = []
        potential_irritants = []
        safety_scores = []
        comedogenic_scores = []

        for ing in ingredients:
            ing_lower = ing.lower().strip()

            # Check against known ingredients
            for known, info in self.KNOWN_INGREDIENTS.items():
                if known in ing_lower:
                    analyzed.append({
                        "name": ing,
                        "function": info["function"],
                        "safety_rating": info["safety_rating"],
                        "comedogenic_rating": info["comedogenic_rating"],
                        "notes": info.get("notes")
                    })
                    safety_scores.append(info["safety_rating"])
                    comedogenic_scores.append(info["comedogenic_rating"])

                    if info["safety_rating"] >= 4:
                        key_actives.append(ing)
                    if info["safety_rating"] <= 2:
                        potential_irritants.append(ing)
                    break

        # Calculate overall scores
        avg_safety = sum(safety_scores) / len(safety_scores) if safety_scores else 3
        max_comedogenic = max(comedogenic_scores) if comedogenic_scores else 2

        comedogenic_risk = "Low"
        if max_comedogenic >= 3:
            comedogenic_risk = "High"
        elif max_comedogenic >= 2:
            comedogenic_risk = "Medium"

        return SkillResult.ok(
            data={
                "ingredients": analyzed,
                "overall_safety": round(avg_safety),
                "comedogenic_risk": comedogenic_risk,
                "key_actives": key_actives,
                "potential_irritants": potential_irritants,
                "analyzed_count": len(analyzed),
                "total_count": len(ingredients)
            },
            message=f"Analyzed {len(analyzed)} of {len(ingredients)} ingredients"
        )

    def _parse_ingredients(self, text: str) -> List[str]:
        """Parse ingredient list from text."""
        # Split by common delimiters
        text = text.replace("\n", ",")
        ingredients = [i.strip() for i in text.split(",") if i.strip()]
        return ingredients

    def _check_compatibility(
        self,
        irritants: List[str],
        suitable_types: List[str],
        concerns: List[str]
    ) -> List[str]:
        """Check product compatibility with user's concerns."""
        notes = []

        concern_map = {
            "sensitive": "sensitive",
            "acne": "acne-prone",
            "breakouts": "acne-prone",
            "oily": "oily",
            "dry": "dry",
            "redness": "sensitive"
        }

        for concern in concerns:
            skin_type = concern_map.get(concern.lower())
            if skin_type and skin_type not in [s.lower() for s in suitable_types]:
                notes.append(f"May not be ideal for {concern} skin")

            if concern.lower() in ["sensitive", "redness"] and irritants:
                notes.append(f"Contains potential irritants: {', '.join(irritants[:3])}")

        return notes


@register_skill
class IngredientLookupSkill(Skill):
    """
    Quick lookup of individual ingredients.
    """

    name = "ingredient_lookup"
    description = "Look up information about a specific skincare ingredient"
    version = "1.0.0"

    @property
    def parameters_schema(self) -> Dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "ingredient_name": {"type": "string"}
            },
            "required": ["ingredient_name"]
        }

    def execute(
        self,
        context: SkillContext,
        ingredient_name: str
    ) -> SkillResult:
        """Look up a specific ingredient."""

        provider = self._model_provider or get_provider(context.model_provider)

        prompt = f"""
Provide detailed information about the skincare ingredient: {ingredient_name}

Include:
1. Full name and INCI name
2. What it does (function)
3. Benefits for skin
4. Potential side effects or concerns
5. Who should use it (skin types)
6. Who should avoid it
7. Recommended concentration
8. Common products it's found in

Format as structured text.
"""

        response = provider.generate(prompt=prompt)

        return SkillResult.ok(
            data={"ingredient": ingredient_name, "info": response.text},
            message=f"Found information for {ingredient_name}"
        )
