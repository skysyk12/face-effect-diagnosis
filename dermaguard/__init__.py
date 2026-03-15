"""
DermaGuard AI - Your Personal Skincare Assistant

A comprehensive AI-powered skincare management system with:
- Multi-model support (Gemini, Claude, OpenAI)
- Deep skin analysis (6 dimensions)
- Routine management
- Ingredient analysis
- CLI + API + UI interfaces
"""

__version__ = "2.0.0"

from .core.agent import DermaGuardAgent, create_agent
from .core.config import settings
from .storage.models import SkinCondition, SkinLog, Product, Routine

__all__ = [
    "DermaGuardAgent",
    "create_agent",
    "settings",
    "SkinCondition",
    "SkinLog",
    "Product",
    "Routine",
    "__version__",
]
