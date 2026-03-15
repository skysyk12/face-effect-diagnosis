import sqlite3
import json
import pandas as pd
from datetime import datetime, date
import os

DB_PATH = os.path.join("data", "dermaguard.db")

def init_db():
    """Initialize the database with logs and products tables."""
    os.makedirs("data", exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    # Create logs table
    # Added image_path_left and image_path_right
    c.execute('''
        CREATE TABLE IF NOT EXISTS logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            date DATE NOT NULL,
            redness_score INTEGER,
            acne_count INTEGER,
            sleep_hours REAL,
            diet_tags TEXT,
            skin_notes TEXT,
            image_path_left TEXT,
            image_path_right TEXT,
            extra_images TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Create products table
    c.execute('''
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            ingredients TEXT,
            date_started DATE,
            active_status BOOLEAN DEFAULT 1
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS user_archives (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL UNIQUE,
            profile_json TEXT,
            last_summary TEXT,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS user_archive_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            source TEXT,
            key_points TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Check for new columns and add them if they don't exist (Migration)
    c.execute("PRAGMA table_info(logs)")
    columns = [info[1] for info in c.fetchall()]
    
    if 'image_path_left' not in columns:
        print("Migrating: Adding image_path_left column")
        c.execute("ALTER TABLE logs ADD COLUMN image_path_left TEXT")
        
    if 'image_path_right' not in columns:
        print("Migrating: Adding image_path_right column")
        c.execute("ALTER TABLE logs ADD COLUMN image_path_right TEXT")

    if 'extra_images' not in columns:
        print("Migrating: Adding extra_images column")
        c.execute("ALTER TABLE logs ADD COLUMN extra_images TEXT")
    
    if 'user_id' not in columns:
        print("Migrating: Adding user_id column")
        c.execute("ALTER TABLE logs ADD COLUMN user_id INTEGER")
        
    conn.commit()
    conn.close()


def has_users():
    """Return True if there is at least one registered user."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT 1 FROM users LIMIT 1")
    row = c.fetchone()
    conn.close()
    return row is not None


def register_user(username, password_hash):
    """Create a new user with hashed password."""
    clean_username = (username or "").strip()
    if not clean_username or not password_hash:
        return False, "Username and password are required."

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    try:
        c.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?)",
            (clean_username, password_hash)
        )
        conn.commit()
        return True, "Account created successfully."
    except sqlite3.IntegrityError:
        return False, "Username already exists."
    finally:
        conn.close()


def verify_user(username, password_hash):
    """Verify user credentials by username and hashed password."""
    clean_username = (username or "").strip()
    if not clean_username or not password_hash:
        return False

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        "SELECT 1 FROM users WHERE username = ? AND password_hash = ? LIMIT 1",
        (clean_username, password_hash)
    )
    row = c.fetchone()
    conn.close()
    return row is not None


def get_user_by_username(username):
    """Get user record by username."""
    clean_username = (username or "").strip()
    if not clean_username:
        return None

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    c.execute("SELECT id, username, created_at FROM users WHERE username = ? LIMIT 1", (clean_username,))
    row = c.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None


def get_user_archive(user_id):
    if not user_id:
        return {}
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT profile_json FROM user_archives WHERE user_id = ? LIMIT 1", (int(user_id),))
    row = c.fetchone()
    conn.close()
    if not row or not row[0]:
        return {}
    try:
        data = json.loads(row[0])
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    return {}


def upsert_user_archive(user_id, profile_update, source="quicklog", summary=""):
    if not user_id or not isinstance(profile_update, dict):
        return
    existing = get_user_archive(user_id)
    merged = dict(existing)
    for k, v in profile_update.items():
        if v is None or v == "" or v == []:
            continue
        if isinstance(v, list):
            old = merged.get(k, [])
            if not isinstance(old, list):
                old = [old] if old else []
            seen = set(str(x).strip() for x in old if str(x).strip())
            for item in v:
                txt = str(item).strip()
                if txt and txt not in seen:
                    old.append(txt)
                    seen.add(txt)
            merged[k] = old
        else:
            merged[k] = v

    profile_json = json.dumps(merged, ensure_ascii=False)
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT id FROM user_archives WHERE user_id = ? LIMIT 1", (int(user_id),))
    row = c.fetchone()
    if row:
        c.execute(
            "UPDATE user_archives SET profile_json = ?, last_summary = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
            (profile_json, summary or "", int(user_id))
        )
    else:
        c.execute(
            "INSERT INTO user_archives (user_id, profile_json, last_summary) VALUES (?, ?, ?)",
            (int(user_id), profile_json, summary or "")
        )
    c.execute(
        "INSERT INTO user_archive_events (user_id, source, key_points) VALUES (?, ?, ?)",
        (int(user_id), source, json.dumps(profile_update, ensure_ascii=False))
    )
    conn.commit()
    conn.close()


def get_user_archive_events(user_id, limit=20):
    if not user_id:
        return []
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    c.execute(
        "SELECT source, key_points, created_at FROM user_archive_events WHERE user_id = ? ORDER BY id DESC LIMIT ?",
        (int(user_id), int(limit)),
    )
    rows = c.fetchall()
    conn.close()
    result = []
    for row in rows:
        item = dict(row)
        raw = item.get("key_points") or "{}"
        try:
            item["key_points_obj"] = json.loads(raw)
        except Exception:
            item["key_points_obj"] = {}
        result.append(item)
    return result

def add_log(log_date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, extra_images=None, user_id=None):
    """Add a new daily skin log. Upserts if date already exists to prevent duplicates."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    # Ensure diet_tags is a JSON string or comma-separated string
    if isinstance(diet_tags, list):
        diet_tags = json.dumps(diet_tags)

    if isinstance(extra_images, list):
        extra_images = json.dumps(extra_images)
    
    # Check if log exists for this date
    if user_id is None:
        c.execute("SELECT id FROM logs WHERE date = ? AND user_id IS NULL", (log_date,))
    else:
        c.execute("SELECT id FROM logs WHERE date = ? AND user_id = ?", (log_date, user_id))
    existing = c.fetchone()
    
    if existing:
        # Update
        log_id = existing[0]
        c.execute('''
            UPDATE logs 
            SET redness_score=?, acne_count=?, sleep_hours=?, diet_tags=?, skin_notes=?, image_path_left=?, image_path_right=?, extra_images=?
            WHERE id=?
        ''', (redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, extra_images, log_id))
    else:
        # Insert
        if user_id is None:
            c.execute('''
                INSERT INTO logs (date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, extra_images, user_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
            ''', (log_date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, extra_images))
        else:
            c.execute('''
                INSERT INTO logs (date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, extra_images, user_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (log_date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, extra_images, user_id))
    
    conn.commit()
    conn.close()

def upsert_log_from_ai(log_date, redness_score, acne_count, skin_notes, image_path, side, user_id=None):
    """
    Partially updates log with AI metrics. 
    Preserves existing data (like sleep) if present.
    Updates redness/acne/notes and the specific image path (left/right).
    """
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    # Check if log exists
    if user_id is None:
        c.execute("SELECT id, skin_notes, image_path_left, image_path_right, extra_images FROM logs WHERE date = ? AND user_id IS NULL", (log_date,))
    else:
        c.execute("SELECT id, skin_notes, image_path_left, image_path_right, extra_images FROM logs WHERE date = ? AND user_id = ?", (log_date, user_id))
    existing = c.fetchone()
    
    if existing:
        log_id = existing[0]
        current_notes = existing[1] or ""
        img_left = existing[2]
        img_right = existing[3]
        extra_imgs_json = existing[4] or "[]"
        
        # Append note if not duplicate
        if skin_notes and skin_notes not in current_notes:
            new_notes = (current_notes + "\n" + skin_notes).strip()
        else:
            new_notes = current_notes
            
        # Determine image column to update
        update_query = ""
        params = []
        
        if side == "left" and not img_left:
            update_query = "UPDATE logs SET redness_score=?, acne_count=?, skin_notes=?, image_path_left=? WHERE id=?"
            params = [redness_score, acne_count, new_notes, image_path, log_id]
        elif side == "right" and not img_right:
            update_query = "UPDATE logs SET redness_score=?, acne_count=?, skin_notes=?, image_path_right=? WHERE id=?"
            params = [redness_score, acne_count, new_notes, image_path, log_id]
        else:
            try:
                extras = json.loads(extra_imgs_json)
                if not isinstance(extras, list): extras = []
            except:
                extras = []
            
            if image_path not in extras and image_path != img_left and image_path != img_right:
                extras.append(image_path)
            
            new_extras_json = json.dumps(extras)
            update_query = "UPDATE logs SET redness_score=?, acne_count=?, skin_notes=?, extra_images=? WHERE id=?"
            params = [redness_score, acne_count, new_notes, new_extras_json, log_id]

        c.execute(update_query, tuple(params))
    else:
        # Insert new
        img_left = image_path if side == "left" else None
        img_right = image_path if side == "right" else None
        
        c.execute('''
            INSERT INTO logs (date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, extra_images, user_id)
            VALUES (?, ?, ?, 7.0, '[]', ?, ?, ?, '[]', ?)
        ''', (log_date, redness_score, acne_count, skin_notes, img_left, img_right, user_id))
        
    conn.commit()
    conn.close()

def update_log_health_data(log_date, sleep_hours, user_id=None):
    """
    Updates or creates a log entry with new sleep data.
    Does NOT overwrite other fields if the log exists.
    """
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    # Check if log exists
    if user_id is None:
        c.execute("SELECT id FROM logs WHERE date = ? AND user_id IS NULL", (log_date,))
    else:
        c.execute("SELECT id FROM logs WHERE date = ? AND user_id = ?", (log_date, user_id))
    existing = c.fetchone()
    
    if existing:
        # Update only sleep_hours
        log_id = existing[0]
        c.execute("UPDATE logs SET sleep_hours = ? WHERE id = ?", (sleep_hours, log_id))
    else:
        # Create new log with just date and sleep
        # Default others to 0 or empty
        c.execute('''
            INSERT INTO logs (date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, image_path_left, image_path_right, user_id)
            VALUES (?, 5, 0, ?, '[]', '', NULL, NULL, ?)
        ''', (log_date, sleep_hours, user_id))
        
    conn.commit()
    conn.close()

def get_log_by_date(log_date, user_id=None):
    """Fetch a single log entry as a dictionary."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row # Access columns by name
    c = conn.cursor()
    
    if user_id is None:
        c.execute("SELECT * FROM logs WHERE date = ? AND user_id IS NULL", (log_date,))
    else:
        c.execute("SELECT * FROM logs WHERE date = ? AND user_id = ?", (log_date, user_id))
    row = c.fetchone()
    conn.close()
    
    if row:
        return dict(row)
    return None

def get_logs(days=30, user_id=None):
    """Fetch logs for the last N days as a DataFrame."""
    conn = sqlite3.connect(DB_PATH)
    
    if user_id is None:
        query = '''
        SELECT * FROM logs 
        WHERE user_id IS NULL
        ORDER BY date DESC 
        LIMIT ?
    '''
        df = pd.read_sql_query(query, conn, params=(days,))
    else:
        query = '''
        SELECT * FROM logs 
        WHERE user_id = ?
        ORDER BY date DESC 
        LIMIT ?
    '''
        df = pd.read_sql_query(query, conn, params=(int(user_id), days))
    conn.close()
    
    # Post-process: Parse date and tags
    if not df.empty:
        df['date'] = pd.to_datetime(df['date']).dt.date
        # Handle diet_tags parsing safely
        df['diet_tags'] = df['diet_tags'].apply(lambda x: json.loads(x) if x and x.startswith('[') else (x.split(',') if x else []))
        
    return df

def add_product(name, brand=None, category=None, date_started=None, is_active=True,
                ingredients=None, notes=None, price=None):
    """Add a new product to the inventory."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    # Ensure extended columns exist
    c.execute("PRAGMA table_info(products)")
    columns = [info[1] for info in c.fetchall()]

    if 'brand' not in columns:
        c.execute("ALTER TABLE products ADD COLUMN brand TEXT")
    if 'category' not in columns:
        c.execute("ALTER TABLE products ADD COLUMN category TEXT")
    if 'notes' not in columns:
        c.execute("ALTER TABLE products ADD COLUMN notes TEXT")
    if 'price' not in columns:
        c.execute("ALTER TABLE products ADD COLUMN price REAL")
    if 'is_active' not in columns:
        c.execute("ALTER TABLE products ADD COLUMN is_active BOOLEAN DEFAULT 1")

    c.execute('''
        INSERT INTO products (name, brand, category, ingredients, date_started, is_active, notes, price)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (name, brand, category, ingredients, date_started, is_active, notes, price))

    conn.commit()
    conn.close()


def get_products(active_only=False):
    """Fetch products list as list of dicts."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()

    # Check which columns exist
    c.execute("PRAGMA table_info(products)")
    columns = [info[1] for info in c.fetchall()]

    # Build query based on available columns
    query = "SELECT * FROM products"
    if active_only:
        if 'is_active' in columns:
            query += " WHERE is_active = 1"
        elif 'active_status' in columns:
            query += " WHERE active_status = 1"

    c.execute(query)
    rows = c.fetchall()
    conn.close()

    result = []
    for row in rows:
        d = dict(row)
        # Normalize active status
        d['is_active'] = d.get('is_active', d.get('active_status', True))
        # Parse date if string
        if d.get('date_started') and isinstance(d['date_started'], str):
            try:
                d['date_started'] = datetime.strptime(d['date_started'], '%Y-%m-%d').date()
            except:
                pass
        result.append(d)

    return result


def get_product_by_id(product_id):
    """Get a single product by ID."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()

    c.execute("SELECT * FROM products WHERE id = ?", (product_id,))
    row = c.fetchone()
    conn.close()

    if row:
        return dict(row)
    return None


def update_product_status(product_id, is_active):
    """Update product active status."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    # Check which columns exist
    c.execute("PRAGMA table_info(products)")
    columns = [info[1] for info in c.fetchall()]

    if 'is_active' in columns and 'active_status' in columns:
        c.execute("UPDATE products SET is_active = ?, active_status = ? WHERE id = ?",
                  (is_active, is_active, product_id))
    elif 'is_active' in columns:
        c.execute("UPDATE products SET is_active = ? WHERE id = ?",
                  (is_active, product_id))
    elif 'active_status' in columns:
        c.execute("UPDATE products SET active_status = ? WHERE id = ?",
                  (is_active, product_id))

    conn.commit()
    conn.close()


# ===== Routine Functions =====

def _ensure_routine_tables():
    """Ensure routine tables exist."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    c.execute('''
        CREATE TABLE IF NOT EXISTS routines (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            routine_type TEXT NOT NULL,
            product_name TEXT NOT NULL,
            category TEXT,
            step_order INTEGER,
            notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS routine_completions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            routine_type TEXT NOT NULL,
            completion_date DATE NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(routine_type, completion_date)
        )
    ''')

    conn.commit()
    conn.close()


def get_routine(routine_type):
    """Get a routine (morning/evening) with its steps."""
    _ensure_routine_tables()

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()

    c.execute('''
        SELECT * FROM routines
        WHERE routine_type = ?
        ORDER BY step_order
    ''', (routine_type,))

    rows = c.fetchall()
    conn.close()

    if not rows:
        return None

    steps = [dict(row) for row in rows]
    return {
        'type': routine_type,
        'steps': steps
    }


def add_routine_step(routine_type, product_name, category, order, notes=None):
    """Add a step to a routine."""
    _ensure_routine_tables()

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    c.execute('''
        INSERT INTO routines (routine_type, product_name, category, step_order, notes)
        VALUES (?, ?, ?, ?, ?)
    ''', (routine_type, product_name, category, order, notes))

    conn.commit()
    conn.close()


def remove_routine_step(routine_type, step_index):
    """Remove a step from a routine by index."""
    _ensure_routine_tables()

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    # Get all steps for this routine
    c.execute('''
        SELECT id FROM routines
        WHERE routine_type = ?
        ORDER BY step_order
    ''', (routine_type,))

    rows = c.fetchall()

    if step_index < len(rows):
        step_id = rows[step_index][0]
        c.execute("DELETE FROM routines WHERE id = ?", (step_id,))

    conn.commit()
    conn.close()


def log_routine_completion(routine_type, completion_date):
    """Log that a routine was completed on a given date."""
    _ensure_routine_tables()

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    try:
        c.execute('''
            INSERT OR REPLACE INTO routine_completions (routine_type, completion_date)
            VALUES (?, ?)
        ''', (routine_type, completion_date))
        conn.commit()
    except Exception as e:
        print(f"Error logging routine: {e}")
    finally:
        conn.close()


def get_routine_streak(routine_type):
    """Calculate consecutive days of routine completion."""
    _ensure_routine_tables()

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    c.execute('''
        SELECT completion_date FROM routine_completions
        WHERE routine_type = ?
        ORDER BY completion_date DESC
    ''', (routine_type,))

    rows = c.fetchall()
    conn.close()

    if not rows:
        return 0

    # Parse dates and calculate streak
    from datetime import timedelta

    dates = []
    for row in rows:
        try:
            if isinstance(row[0], str):
                d = datetime.strptime(row[0], '%Y-%m-%d').date()
            else:
                d = row[0]
            dates.append(d)
        except:
            pass

    if not dates:
        return 0

    streak = 0
    check_date = date.today()

    for d in dates:
        if d == check_date:
            streak += 1
            check_date -= timedelta(days=1)
        elif d < check_date:
            break

    return streak


if __name__ == "__main__":
    init_db()
    print("Database initialized.")
