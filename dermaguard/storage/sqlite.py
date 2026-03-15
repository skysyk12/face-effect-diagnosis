"""
SQLite implementation of the Repository interface.

Migrated and enhanced from the original database.py.
"""

import sqlite3
import json
import os
from datetime import date, datetime
from typing import List, Optional
from contextlib import contextmanager

from .base import Repository
from .models import (
    SkinLog, SkinLogCreate, SkinCondition,
    Product, ProductCreate, ProductCategory,
    Routine, RoutineStep
)


class SQLiteRepository(Repository):
    """SQLite-based data persistence."""

    def __init__(self, db_path: str = "data/dermaguard.db"):
        self.db_path = db_path
        self._ensure_directory()

    def _ensure_directory(self):
        """Ensure the data directory exists."""
        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)

    @contextmanager
    def _get_connection(self):
        """Context manager for database connections."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def initialize(self) -> None:
        """Initialize database schema with migrations."""
        with self._get_connection() as conn:
            c = conn.cursor()

            # Create logs table with extended columns
            c.execute('''
                CREATE TABLE IF NOT EXISTS logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    date DATE NOT NULL UNIQUE,
                    redness_score INTEGER DEFAULT 0,
                    acne_count INTEGER DEFAULT 0,
                    pore_visibility INTEGER DEFAULT 5,
                    texture_score INTEGER DEFAULT 5,
                    pigmentation_score INTEGER DEFAULT 0,
                    hydration_estimate INTEGER DEFAULT 5,
                    sleep_hours REAL,
                    diet_tags TEXT DEFAULT '[]',
                    lifestyle_triggers TEXT DEFAULT '[]',
                    skin_notes TEXT,
                    ai_summary TEXT,
                    image_path_left TEXT,
                    image_path_right TEXT,
                    extra_images TEXT DEFAULT '[]',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

            # Create products table with extended columns
            c.execute('''
                CREATE TABLE IF NOT EXISTS products (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    brand TEXT,
                    category TEXT DEFAULT 'other',
                    ingredients TEXT DEFAULT '[]',
                    ingredients_raw TEXT,
                    date_started DATE,
                    date_ended DATE,
                    is_active BOOLEAN DEFAULT 1,
                    rating INTEGER,
                    notes TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

            # Create routines table
            c.execute('''
                CREATE TABLE IF NOT EXISTS routines (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    steps TEXT DEFAULT '[]',
                    is_active BOOLEAN DEFAULT 1,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')

            # Run migrations for existing databases
            self._run_migrations(c)

    def _run_migrations(self, cursor):
        """Add new columns to existing tables if they don't exist."""
        # Check logs table columns
        cursor.execute("PRAGMA table_info(logs)")
        log_columns = {info[1] for info in cursor.fetchall()}

        new_log_columns = {
            'pore_visibility': 'INTEGER DEFAULT 5',
            'texture_score': 'INTEGER DEFAULT 5',
            'pigmentation_score': 'INTEGER DEFAULT 0',
            'hydration_estimate': 'INTEGER DEFAULT 5',
            'lifestyle_triggers': "TEXT DEFAULT '[]'",
            'ai_summary': 'TEXT',
            'image_path_left': 'TEXT',
            'image_path_right': 'TEXT',
            'extra_images': "TEXT DEFAULT '[]'"
        }

        for col, col_type in new_log_columns.items():
            if col not in log_columns:
                cursor.execute(f"ALTER TABLE logs ADD COLUMN {col} {col_type}")

        # Check products table columns
        cursor.execute("PRAGMA table_info(products)")
        product_columns = {info[1] for info in cursor.fetchall()}

        new_product_columns = {
            'brand': 'TEXT',
            'category': "TEXT DEFAULT 'other'",
            'ingredients_raw': 'TEXT',
            'date_ended': 'DATE',
            'is_active': 'BOOLEAN DEFAULT 1',
            'rating': 'INTEGER',
            'notes': 'TEXT'
        }

        for col, col_type in new_product_columns.items():
            if col not in product_columns:
                cursor.execute(f"ALTER TABLE products ADD COLUMN {col} {col_type}")

    # --- Skin Logs ---

    def save_log(self, log: SkinLogCreate, ai_summary: Optional[str] = None) -> SkinLog:
        """Create or update a skin log entry."""
        with self._get_connection() as conn:
            c = conn.cursor()

            diet_tags_json = json.dumps(log.diet_tags)

            c.execute("SELECT id FROM logs WHERE date = ?", (str(log.date),))
            existing = c.fetchone()

            if existing:
                log_id = existing['id']
                c.execute('''
                    UPDATE logs SET
                        redness_score = COALESCE(?, redness_score),
                        acne_count = COALESCE(?, acne_count),
                        sleep_hours = COALESCE(?, sleep_hours),
                        diet_tags = ?,
                        skin_notes = COALESCE(?, skin_notes),
                        ai_summary = COALESCE(?, ai_summary),
                        image_path_left = COALESCE(?, image_path_left),
                        image_path_right = COALESCE(?, image_path_right)
                    WHERE id = ?
                ''', (
                    log.redness_score, log.acne_count, log.sleep_hours,
                    diet_tags_json, log.notes, ai_summary,
                    log.image_path_left, log.image_path_right, log_id
                ))
            else:
                c.execute('''
                    INSERT INTO logs (
                        date, redness_score, acne_count, sleep_hours,
                        diet_tags, skin_notes, ai_summary,
                        image_path_left, image_path_right
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''', (
                    str(log.date), log.redness_score or 0, log.acne_count or 0,
                    log.sleep_hours, diet_tags_json, log.notes, ai_summary,
                    log.image_path_left, log.image_path_right
                ))

            return self.get_log(log.date)

    def get_log(self, log_date: date) -> Optional[SkinLog]:
        """Fetch a single log entry by date."""
        with self._get_connection() as conn:
            c = conn.cursor()
            c.execute("SELECT * FROM logs WHERE date = ?", (str(log_date),))
            row = c.fetchone()

            if not row:
                return None

            return self._row_to_skin_log(row)

    def get_logs(self, days: int = 30) -> List[SkinLog]:
        """Fetch the most recent N days of logs."""
        with self._get_connection() as conn:
            c = conn.cursor()
            c.execute('''
                SELECT * FROM logs
                ORDER BY date DESC
                LIMIT ?
            ''', (days,))

            return [self._row_to_skin_log(row) for row in c.fetchall()]

    def _row_to_skin_log(self, row) -> SkinLog:
        """Convert a database row to a SkinLog model."""
        diet_tags = self._parse_json_list(row['diet_tags'])
        lifestyle_triggers = self._parse_json_list(row.get('lifestyle_triggers', '[]'))
        extra_images = self._parse_json_list(row.get('extra_images', '[]'))

        image_paths = []
        if row['image_path_left']:
            image_paths.append(row['image_path_left'])
        if row['image_path_right']:
            image_paths.append(row['image_path_right'])
        image_paths.extend(extra_images)

        condition = SkinCondition(
            redness_score=row['redness_score'] or 0,
            acne_count=row['acne_count'] or 0,
            pore_visibility=row.get('pore_visibility') or 5,
            texture_score=row.get('texture_score') or 5,
            pigmentation_score=row.get('pigmentation_score') or 0,
            hydration_estimate=row.get('hydration_estimate') or 5
        )

        return SkinLog(
            id=row['id'],
            date=datetime.strptime(row['date'], '%Y-%m-%d').date(),
            condition=condition,
            image_paths=image_paths,
            image_path_left=row['image_path_left'],
            image_path_right=row['image_path_right'],
            sleep_hours=row['sleep_hours'],
            diet_tags=diet_tags,
            lifestyle_triggers=lifestyle_triggers,
            notes=row['skin_notes'],
            ai_summary=row.get('ai_summary'),
            created_at=datetime.fromisoformat(row['created_at']) if row['created_at'] else None
        )

    def _parse_json_list(self, value: Optional[str]) -> List[str]:
        """Safely parse a JSON list string."""
        if not value:
            return []
        try:
            result = json.loads(value)
            return result if isinstance(result, list) else []
        except (json.JSONDecodeError, TypeError):
            return value.split(',') if value else []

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
        with self._get_connection() as conn:
            c = conn.cursor()

            c.execute('''
                SELECT id, skin_notes, ai_summary, image_path_left, image_path_right, extra_images
                FROM logs WHERE date = ?
            ''', (str(log_date),))
            existing = c.fetchone()

            if existing:
                log_id = existing['id']
                current_notes = existing['skin_notes'] or ""
                current_ai_summary = existing['ai_summary'] or ""
                img_left = existing['image_path_left']
                img_right = existing['image_path_right']
                extra_imgs = self._parse_json_list(existing['extra_images'])

                # Append AI summary
                new_ai_summary = f"{current_ai_summary}\n{ai_summary}".strip() if current_ai_summary else ai_summary

                # Determine where to store the image
                if side == "left" and not img_left:
                    c.execute('''
                        UPDATE logs SET
                            redness_score = ?, acne_count = ?, ai_summary = ?, image_path_left = ?
                        WHERE id = ?
                    ''', (redness_score, acne_count, new_ai_summary, image_path, log_id))
                elif side == "right" and not img_right:
                    c.execute('''
                        UPDATE logs SET
                            redness_score = ?, acne_count = ?, ai_summary = ?, image_path_right = ?
                        WHERE id = ?
                    ''', (redness_score, acne_count, new_ai_summary, image_path, log_id))
                else:
                    # Store as extra image
                    if image_path not in extra_imgs and image_path != img_left and image_path != img_right:
                        extra_imgs.append(image_path)
                    c.execute('''
                        UPDATE logs SET
                            redness_score = ?, acne_count = ?, ai_summary = ?, extra_images = ?
                        WHERE id = ?
                    ''', (redness_score, acne_count, new_ai_summary, json.dumps(extra_imgs), log_id))
            else:
                # Create new entry
                img_left = image_path if side == "left" else None
                img_right = image_path if side == "right" else None

                c.execute('''
                    INSERT INTO logs (
                        date, redness_score, acne_count, ai_summary,
                        image_path_left, image_path_right, sleep_hours, diet_tags
                    ) VALUES (?, ?, ?, ?, ?, ?, 7.0, '[]')
                ''', (str(log_date), redness_score, acne_count, ai_summary, img_left, img_right))

            return self.get_log(log_date)

    def update_log_health_data(self, log_date: date, sleep_hours: float) -> None:
        """Update only health-related fields."""
        with self._get_connection() as conn:
            c = conn.cursor()

            c.execute("SELECT id FROM logs WHERE date = ?", (str(log_date),))
            existing = c.fetchone()

            if existing:
                c.execute("UPDATE logs SET sleep_hours = ? WHERE id = ?", (sleep_hours, existing['id']))
            else:
                c.execute('''
                    INSERT INTO logs (date, redness_score, acne_count, sleep_hours, diet_tags)
                    VALUES (?, 5, 0, ?, '[]')
                ''', (str(log_date), sleep_hours))

    # --- Products ---

    def save_product(self, product: ProductCreate) -> Product:
        """Add a new product to the inventory."""
        with self._get_connection() as conn:
            c = conn.cursor()

            c.execute('''
                INSERT INTO products (name, brand, category, ingredients_raw, date_started, notes)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (
                product.name, product.brand, product.category,
                product.ingredients_raw, str(product.date_started) if product.date_started else None,
                product.notes
            ))

            product_id = c.lastrowid
            return self.get_product(product_id)

    def get_product(self, product_id: int) -> Optional[Product]:
        """Fetch a single product by ID."""
        with self._get_connection() as conn:
            c = conn.cursor()
            c.execute("SELECT * FROM products WHERE id = ?", (product_id,))
            row = c.fetchone()

            if not row:
                return None

            return self._row_to_product(row)

    def get_products(self, active_only: bool = True) -> List[Product]:
        """Fetch all products."""
        with self._get_connection() as conn:
            c = conn.cursor()

            query = "SELECT * FROM products"
            if active_only:
                query += " WHERE is_active = 1"
            query += " ORDER BY date_started DESC"

            c.execute(query)
            return [self._row_to_product(row) for row in c.fetchall()]

    def _row_to_product(self, row) -> Product:
        """Convert a database row to a Product model."""
        ingredients = []
        if row.get('ingredients'):
            try:
                ingredients_data = json.loads(row['ingredients'])
                # Parse ingredients if stored as structured data
            except (json.JSONDecodeError, TypeError):
                pass

        return Product(
            id=row['id'],
            name=row['name'],
            brand=row.get('brand'),
            category=ProductCategory(row.get('category', 'other')),
            ingredients=ingredients,
            ingredients_raw=row.get('ingredients_raw') or row.get('ingredients'),
            date_started=datetime.strptime(row['date_started'], '%Y-%m-%d').date() if row.get('date_started') else None,
            date_ended=datetime.strptime(row['date_ended'], '%Y-%m-%d').date() if row.get('date_ended') else None,
            is_active=bool(row.get('is_active', 1)),
            rating=row.get('rating'),
            notes=row.get('notes')
        )

    def update_product(self, product_id: int, **kwargs) -> Optional[Product]:
        """Update product fields."""
        if not kwargs:
            return self.get_product(product_id)

        with self._get_connection() as conn:
            c = conn.cursor()

            set_clause = ", ".join(f"{k} = ?" for k in kwargs.keys())
            values = list(kwargs.values()) + [product_id]

            c.execute(f"UPDATE products SET {set_clause} WHERE id = ?", values)

            return self.get_product(product_id)

    def deactivate_product(self, product_id: int) -> None:
        """Mark a product as inactive."""
        with self._get_connection() as conn:
            c = conn.cursor()
            c.execute('''
                UPDATE products SET is_active = 0, date_ended = ?
                WHERE id = ?
            ''', (str(date.today()), product_id))

    # --- Routines ---

    def save_routine(self, routine: Routine) -> Routine:
        """Create or update a skincare routine."""
        with self._get_connection() as conn:
            c = conn.cursor()

            steps_json = json.dumps([step.model_dump() for step in routine.steps])

            if routine.id:
                c.execute('''
                    UPDATE routines SET name = ?, steps = ?, is_active = ?, updated_at = ?
                    WHERE id = ?
                ''', (routine.name, steps_json, routine.is_active, datetime.now().isoformat(), routine.id))
                return self.get_routine(routine.id)
            else:
                c.execute('''
                    INSERT INTO routines (name, steps, is_active)
                    VALUES (?, ?, ?)
                ''', (routine.name, steps_json, routine.is_active))
                return self.get_routine(c.lastrowid)

    def get_routine(self, routine_id: int) -> Optional[Routine]:
        """Fetch a single routine by ID."""
        with self._get_connection() as conn:
            c = conn.cursor()
            c.execute("SELECT * FROM routines WHERE id = ?", (routine_id,))
            row = c.fetchone()

            if not row:
                return None

            return self._row_to_routine(row)

    def get_routines(self, active_only: bool = True) -> List[Routine]:
        """Fetch all routines."""
        with self._get_connection() as conn:
            c = conn.cursor()

            query = "SELECT * FROM routines"
            if active_only:
                query += " WHERE is_active = 1"

            c.execute(query)
            return [self._row_to_routine(row) for row in c.fetchall()]

    def _row_to_routine(self, row) -> Routine:
        """Convert a database row to a Routine model."""
        steps = []
        if row.get('steps'):
            try:
                steps_data = json.loads(row['steps'])
                steps = [RoutineStep(**s) for s in steps_data]
            except (json.JSONDecodeError, TypeError):
                pass

        return Routine(
            id=row['id'],
            name=row['name'],
            steps=steps,
            is_active=bool(row.get('is_active', 1)),
            created_at=datetime.fromisoformat(row['created_at']) if row.get('created_at') else None,
            updated_at=datetime.fromisoformat(row['updated_at']) if row.get('updated_at') else None
        )

    def delete_routine(self, routine_id: int) -> None:
        """Delete a routine."""
        with self._get_connection() as conn:
            c = conn.cursor()
            c.execute("DELETE FROM routines WHERE id = ?", (routine_id,))

    def close(self) -> None:
        """No persistent connection to close in this implementation."""
        pass


def get_repository(db_path: Optional[str] = None) -> SQLiteRepository:
    """Factory function to create a SQLite repository instance."""
    path = db_path or os.environ.get("DERMAGUARD_DB_PATH", "data/dermaguard.db")
    repo = SQLiteRepository(path)
    repo.initialize()
    return repo
