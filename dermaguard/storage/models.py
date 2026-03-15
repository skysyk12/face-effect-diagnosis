"""
Pydantic data models for DermaGuard AI.

These models define the core data structures used throughout the application,
providing type safety and validation.
"""

from pydantic import BaseModel, Field
from datetime import date, datetime
from typing import List, Optional
from enum import Enum


class ProductCategory(str, Enum):
    """Product categories for skincare routine."""
    CLEANSER = "cleanser"
    TONER = "toner"
    SERUM = "serum"
    MOISTURIZER = "moisturizer"
    SUNSCREEN = "sunscreen"
    TREATMENT = "treatment"
    MASK = "mask"
    EYE_CREAM = "eye_cream"
    OTHER = "other"


class LifestyleTrigger(str, Enum):
    """Common lifestyle factors that may affect skin condition."""
    SUGAR = "sugar"
    DAIRY = "dairy"
    GLUTEN = "gluten"
    ALCOHOL = "alcohol"
    LATE_NIGHT = "late_night"
    NEW_MAKEUP = "new_makeup"
    HORMONAL = "hormonal"
    TRAVEL = "travel"
    STRESS = "stress"


class SkinCondition(BaseModel):
    """Detailed skin condition metrics from AI analysis."""
    redness_score: int = Field(default=0, ge=0, le=10, description="Redness severity 0-10")
    acne_count: int = Field(default=0, ge=0, description="Number of active acne lesions")
    pore_visibility: int = Field(default=5, ge=0, le=10, description="Pore visibility 0-10")
    texture_score: int = Field(default=5, ge=0, le=10, description="Skin texture quality 0-10 (10=smooth)")
    pigmentation_score: int = Field(default=0, ge=0, le=10, description="Pigmentation/dark spots 0-10")
    hydration_estimate: int = Field(default=5, ge=0, le=10, description="Estimated hydration level 0-10")


class SkinLog(BaseModel):
    """Daily skin log entry combining user input and AI analysis."""
    id: Optional[int] = None
    date: date
    condition: SkinCondition = Field(default_factory=SkinCondition)
    image_paths: List[str] = Field(default_factory=list)
    image_path_left: Optional[str] = None
    image_path_right: Optional[str] = None
    sleep_hours: Optional[float] = Field(default=None, ge=0, le=24)
    diet_tags: List[str] = Field(default_factory=list)
    lifestyle_triggers: List[LifestyleTrigger] = Field(default_factory=list)
    notes: Optional[str] = None
    ai_summary: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        use_enum_values = True


class SkinLogCreate(BaseModel):
    """Input model for creating a new skin log."""
    date: date
    redness_score: Optional[int] = Field(default=None, ge=0, le=10)
    acne_count: Optional[int] = Field(default=None, ge=0)
    sleep_hours: Optional[float] = Field(default=None, ge=0, le=24)
    diet_tags: List[str] = Field(default_factory=list)
    notes: Optional[str] = None
    image_path_left: Optional[str] = None
    image_path_right: Optional[str] = None


class RoutineStep(BaseModel):
    """A single step in a skincare routine."""
    order: int = Field(ge=1, description="Step order in routine")
    product_id: Optional[int] = None
    product_name: str
    category: ProductCategory
    wait_time_seconds: Optional[int] = Field(default=None, description="Wait time before next step")
    notes: Optional[str] = None

    class Config:
        use_enum_values = True


class Routine(BaseModel):
    """A complete skincare routine (morning or evening)."""
    id: Optional[int] = None
    name: str = Field(description="Routine name, e.g., 'Morning' or 'Evening'")
    steps: List[RoutineStep] = Field(default_factory=list)
    is_active: bool = True
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class Ingredient(BaseModel):
    """A single ingredient in a skincare product."""
    name: str
    inci_name: Optional[str] = Field(default=None, description="International Nomenclature of Cosmetic Ingredients name")
    function: str = Field(description="Primary function, e.g., 'moisturizer', 'exfoliant'")
    safety_rating: int = Field(default=3, ge=1, le=5, description="Safety rating 1-5 (5=safest)")
    comedogenic_rating: int = Field(default=0, ge=0, le=5, description="Comedogenic rating 0-5 (0=non-comedogenic)")


class Product(BaseModel):
    """A skincare product in the user's inventory."""
    id: Optional[int] = None
    name: str
    brand: Optional[str] = None
    category: ProductCategory
    ingredients: List[Ingredient] = Field(default_factory=list)
    ingredients_raw: Optional[str] = Field(default=None, description="Raw ingredients text before parsing")
    date_started: Optional[date] = None
    date_ended: Optional[date] = None
    is_active: bool = True
    rating: Optional[int] = Field(default=None, ge=1, le=5, description="User rating 1-5")
    notes: Optional[str] = None

    class Config:
        use_enum_values = True


class ProductCreate(BaseModel):
    """Input model for creating a new product."""
    name: str
    brand: Optional[str] = None
    category: ProductCategory = ProductCategory.OTHER
    ingredients_raw: Optional[str] = None
    date_started: Optional[date] = None
    notes: Optional[str] = None

    class Config:
        use_enum_values = True


class SkinAnalysisResult(BaseModel):
    """Result from AI skin analysis."""
    condition: SkinCondition
    summary: str = Field(description="AI-generated summary of skin condition")
    recommendations: List[str] = Field(default_factory=list)
    areas_of_concern: List[str] = Field(default_factory=list, description="Facial areas with issues, e.g., 'jawline', 'forehead'")


class ChatMessage(BaseModel):
    """A single message in the chat history."""
    role: str = Field(description="'user' or 'assistant'")
    content: str
    images: List[str] = Field(default_factory=list, description="Image paths attached to this message")
    timestamp: Optional[datetime] = None
