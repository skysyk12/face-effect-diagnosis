"""
Abstract repository interface for data persistence.

This abstraction allows swapping storage backends (SQLite, PostgreSQL, etc.)
without changing application logic.
"""

from abc import ABC, abstractmethod
from datetime import date
from typing import List, Optional

from .models import SkinLog, SkinLogCreate, Product, ProductCreate, Routine


class Repository(ABC):
    """Abstract base class for data persistence operations."""

    # --- Skin Logs ---

    @abstractmethod
    def save_log(self, log: SkinLogCreate, ai_summary: Optional[str] = None) -> SkinLog:
        """Create or update a skin log entry. Upserts by date."""
        pass

    @abstractmethod
    def get_log(self, log_date: date) -> Optional[SkinLog]:
        """Fetch a single log entry by date."""
        pass

    @abstractmethod
    def get_logs(self, days: int = 30) -> List[SkinLog]:
        """Fetch the most recent N days of logs."""
        pass

    @abstractmethod
    def update_log_from_ai(
        self,
        log_date: date,
        redness_score: int,
        acne_count: int,
        ai_summary: str,
        image_path: str,
        side: str
    ) -> SkinLog:
        """Partial update from AI analysis, preserving existing user data."""
        pass

    @abstractmethod
    def update_log_health_data(self, log_date: date, sleep_hours: float) -> None:
        """Update only health-related fields (e.g., from Apple Health sync)."""
        pass

    # --- Products ---

    @abstractmethod
    def save_product(self, product: ProductCreate) -> Product:
        """Add a new product to the inventory."""
        pass

    @abstractmethod
    def get_product(self, product_id: int) -> Optional[Product]:
        """Fetch a single product by ID."""
        pass

    @abstractmethod
    def get_products(self, active_only: bool = True) -> List[Product]:
        """Fetch all products, optionally filtering by active status."""
        pass

    @abstractmethod
    def update_product(self, product_id: int, **kwargs) -> Optional[Product]:
        """Update product fields."""
        pass

    @abstractmethod
    def deactivate_product(self, product_id: int) -> None:
        """Mark a product as inactive (soft delete)."""
        pass

    # --- Routines ---

    @abstractmethod
    def save_routine(self, routine: Routine) -> Routine:
        """Create or update a skincare routine."""
        pass

    @abstractmethod
    def get_routine(self, routine_id: int) -> Optional[Routine]:
        """Fetch a single routine by ID."""
        pass

    @abstractmethod
    def get_routines(self, active_only: bool = True) -> List[Routine]:
        """Fetch all routines."""
        pass

    @abstractmethod
    def delete_routine(self, routine_id: int) -> None:
        """Delete a routine."""
        pass

    # --- Lifecycle ---

    @abstractmethod
    def initialize(self) -> None:
        """Initialize the database schema if needed."""
        pass

    @abstractmethod
    def close(self) -> None:
        """Close database connections."""
        pass
