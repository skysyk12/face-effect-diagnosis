import os
import json
import shutil
import glob
from datetime import datetime
import database

# Try to locate iCloud Drive directory for seamless sync
# Standard path on macOS
ICLOUD_DRIVE_PATH = os.path.expanduser("~/Library/Mobile Documents/com~apple~CloudDocs/DermaGuard/inbox")

# Fallback to local project folder if iCloud path doesn't exist (e.g. not on macOS or not set up)
LOCAL_INBOX_DIR = os.path.join("data", "inbox")

if os.path.exists(os.path.dirname(ICLOUD_DRIVE_PATH)):
    INBOX_DIR = ICLOUD_DRIVE_PATH
    # Ensure it exists
    if not os.path.exists(INBOX_DIR):
        try:
            os.makedirs(INBOX_DIR)
        except OSError:
            # Fallback if permission denied
            INBOX_DIR = LOCAL_INBOX_DIR
else:
    INBOX_DIR = LOCAL_INBOX_DIR

PROCESSED_DIR = os.path.join("data", "processed")

def process_inbox():
    """
    Scans data/inbox (or iCloud Drive) for JSON files, updates the database, 
    and moves files to data/processed.
    
    Expected JSON format:
    {
        "date": "YYYY-MM-DD",
        "sleep_hours": 7.5,
        "steps": 10000  (Optional, for future use)
    }
    """
    # Ensure directories exist
    os.makedirs(INBOX_DIR, exist_ok=True)
    os.makedirs(PROCESSED_DIR, exist_ok=True)
    
    # Find all JSON files
    json_files = glob.glob(os.path.join(INBOX_DIR, "*.json"))
    
    synced_count = 0
    messages = []
    
    for file_path in json_files:
        try:
            with open(file_path, 'r') as f:
                data = json.load(f)
            
            # Validate required fields
            if 'date' in data and 'sleep_hours' in data:
                log_date = datetime.strptime(data['date'], "%Y-%m-%d").date()
                sleep_hours = float(data['sleep_hours'])
                
                # Update DB
                database.update_log_health_data(log_date, sleep_hours)
                
                messages.append(f"Synced health data for {log_date}")
                synced_count += 1
                
                # Move to processed (Archiving locally to keep inbox clean)
                filename = os.path.basename(file_path)
                timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                processed_path = os.path.join(PROCESSED_DIR, f"{timestamp}_{filename}")
                shutil.move(file_path, processed_path)
                
        except Exception as e:
            messages.append(f"Error processing {os.path.basename(file_path)}: {e}")
            
    return messages
