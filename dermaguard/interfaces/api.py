"""
FastAPI REST API for DermaGuard AI.

Provides HTTP endpoints for all agent features.
"""

import asyncio
from datetime import date
from typing import Optional, List
from functools import partial
import os
import tempfile
import shutil

from fastapi import FastAPI, UploadFile, File, HTTPException, Query, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ..core.agent import create_agent, DermaGuardAgent
from ..storage.models import (
    SkinLog, SkinLogCreate, SkinCondition,
    Product, ProductCreate, Routine, RoutineStep
)


# --- API Models ---

class AnalyzeRequest(BaseModel):
    include_recommendations: bool = False


class AnalyzeResponse(BaseModel):
    condition: SkinCondition
    summary: str
    areas_of_concern: List[str] = []
    model_used: str


class ChatRequest(BaseModel):
    message: str
    include_history: bool = True


class ChatResponse(BaseModel):
    response: str


class LogCreateRequest(BaseModel):
    date: date
    redness_score: Optional[int] = Field(None, ge=0, le=10)
    acne_count: Optional[int] = Field(None, ge=0)
    sleep_hours: Optional[float] = Field(None, ge=0, le=24)
    diet_tags: List[str] = []
    notes: Optional[str] = None


class IngredientAnalyzeRequest(BaseModel):
    ingredients_text: Optional[str] = None
    skin_concerns: List[str] = []


class RoutineSuggestRequest(BaseModel):
    routine_type: str = "morning"
    skin_concerns: List[str] = []


class SkillExecuteRequest(BaseModel):
    skill_name: str
    parameters: dict = {}


class HealthResponse(BaseModel):
    status: str
    model: str
    version: str = "2.0.0"


# --- App Setup ---

app = FastAPI(
    title="DermaGuard AI API",
    description="Personal skincare AI assistant API",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global agent instance
_agent: Optional[DermaGuardAgent] = None


def get_agent() -> DermaGuardAgent:
    """Get or create the agent instance."""
    global _agent
    if _agent is None:
        _agent = create_agent()
    return _agent


def run_sync(func, *args, **kwargs):
    """Run a sync function in the executor."""
    loop = asyncio.get_event_loop()
    return loop.run_in_executor(None, partial(func, *args, **kwargs))


# --- Health ---

@app.get("/", response_model=HealthResponse)
async def health():
    """Health check endpoint."""
    agent = get_agent()
    return HealthResponse(
        status="healthy",
        model=agent.model_name
    )


@app.get("/api/v1/health", response_model=HealthResponse)
async def api_health():
    """API health check."""
    return await health()


# --- Analysis ---

@app.post("/api/v1/analyze", response_model=AnalyzeResponse)
async def analyze_skin(
    image: UploadFile = File(...),
    include_recommendations: bool = Query(False)
):
    """
    Analyze skin condition from an uploaded image.

    Upload a facial photo and receive AI-powered skin analysis.
    """
    agent = get_agent()

    # Save uploaded file temporarily
    suffix = os.path.splitext(image.filename)[1] if image.filename else ".jpg"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(image.file, tmp)
        tmp_path = tmp.name

    try:
        result = await run_sync(
            agent.execute_skill,
            "skin_analysis",
            image_path=tmp_path,
            include_recommendations=include_recommendations
        )

        if not result.success:
            raise HTTPException(status_code=500, detail=result.error)

        return AnalyzeResponse(
            condition=SkinCondition(**result.data["condition"]),
            summary=result.data.get("summary", ""),
            areas_of_concern=result.data.get("areas_of_concern", []),
            model_used=result.data.get("model_used", "unknown")
        )
    finally:
        os.unlink(tmp_path)


# --- Chat ---

@app.post("/api/v1/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """
    Chat with the AI dermatologist.

    Send a message and receive AI-powered skincare advice.
    """
    agent = get_agent()

    response = await run_sync(
        agent.chat,
        request.message,
        include_history=request.include_history
    )

    return ChatResponse(response=response)


@app.post("/api/v1/chat/clear")
async def clear_chat():
    """Clear chat history."""
    agent = get_agent()
    agent.clear_history()
    return {"status": "cleared"}


# --- Logs ---

@app.get("/api/v1/logs", response_model=List[SkinLog])
async def get_logs(days: int = Query(30, ge=1, le=365)):
    """Get skin logs for the last N days."""
    agent = get_agent()
    logs = await run_sync(agent.get_logs, days)
    return logs


@app.get("/api/v1/logs/{log_date}", response_model=Optional[SkinLog])
async def get_log(log_date: date):
    """Get a specific log by date."""
    agent = get_agent()
    logs = await run_sync(agent.get_logs, 365)

    for log in logs:
        if log.date == log_date:
            return log

    raise HTTPException(status_code=404, detail="Log not found")


@app.post("/api/v1/logs", response_model=SkinLog)
async def create_log(request: LogCreateRequest):
    """Create or update a skin log."""
    agent = get_agent()

    log = await run_sync(
        agent.save_log,
        log_date=request.date,
        redness_score=request.redness_score,
        acne_count=request.acne_count,
        sleep_hours=request.sleep_hours,
        diet_tags=request.diet_tags,
        notes=request.notes
    )

    return log


# --- Ingredients ---

@app.post("/api/v1/ingredients/scan")
async def scan_ingredients(
    request: Optional[IngredientAnalyzeRequest] = None,
    image: Optional[UploadFile] = File(None)
):
    """
    Analyze product ingredients.

    Either provide ingredients_text in the request body or upload an image.
    """
    agent = get_agent()

    if not request and not image:
        raise HTTPException(
            status_code=400,
            detail="Provide either ingredients_text or upload an image"
        )

    image_path = None
    if image:
        suffix = os.path.splitext(image.filename)[1] if image.filename else ".jpg"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            shutil.copyfileobj(image.file, tmp)
            image_path = tmp.name

    try:
        result = await run_sync(
            agent.analyze_ingredients,
            ingredients_text=request.ingredients_text if request else None,
            image_path=image_path
        )

        if not result.success:
            raise HTTPException(status_code=500, detail=result.error)

        return result.data

    finally:
        if image_path:
            os.unlink(image_path)


@app.get("/api/v1/ingredients/{ingredient_name}")
async def lookup_ingredient(ingredient_name: str):
    """Look up information about a specific ingredient."""
    agent = get_agent()

    result = await run_sync(
        agent.execute_skill,
        "ingredient_lookup",
        ingredient_name=ingredient_name
    )

    if not result.success:
        raise HTTPException(status_code=500, detail=result.error)

    return result.data


# --- Routines ---

@app.get("/api/v1/routines", response_model=List[Routine])
async def get_routines():
    """Get all skincare routines."""
    agent = get_agent()

    result = await run_sync(
        agent.execute_skill,
        "routine_manager",
        action="list"
    )

    if not result.success:
        raise HTTPException(status_code=500, detail=result.error)

    return [Routine(**r) for r in result.data.get("routines", [])]


@app.post("/api/v1/routines/suggest")
async def suggest_routine(request: RoutineSuggestRequest):
    """Get AI-suggested routine based on skin concerns."""
    agent = get_agent()

    result = await run_sync(
        agent.suggest_routine,
        routine_type=request.routine_type,
        skin_concerns=request.skin_concerns
    )

    if not result.success:
        raise HTTPException(status_code=500, detail=result.error)

    return result.data


@app.post("/api/v1/routines", response_model=Routine)
async def create_routine(routine: Routine):
    """Create a new skincare routine."""
    agent = get_agent()

    result = await run_sync(
        agent.execute_skill,
        "routine_manager",
        action="create",
        routine_name=routine.name,
        steps=[s.model_dump() for s in routine.steps]
    )

    if not result.success:
        raise HTTPException(status_code=500, detail=result.error)

    return Routine(**result.data.get("routine", {}))


# --- Products ---

@app.get("/api/v1/products", response_model=List[Product])
async def get_products(active_only: bool = Query(True)):
    """Get all products."""
    agent = get_agent()
    products = await run_sync(agent._repo.get_products, active_only)
    return products


@app.post("/api/v1/products", response_model=Product)
async def create_product(product: ProductCreate):
    """Add a new product."""
    agent = get_agent()
    saved = await run_sync(agent._repo.save_product, product)
    return saved


# --- Skills ---

@app.get("/api/v1/skills")
async def list_skills():
    """List all available skills."""
    agent = get_agent()
    return agent.list_skills()


@app.post("/api/v1/skills/execute")
async def execute_skill(request: SkillExecuteRequest):
    """Execute a skill directly."""
    agent = get_agent()

    result = await run_sync(
        agent.execute_skill,
        request.skill_name,
        **request.parameters
    )

    if not result.success:
        raise HTTPException(status_code=500, detail=result.error)

    return result.data
