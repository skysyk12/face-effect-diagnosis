import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

def parse_apple_health_export(xml_file, target_date):
    """
    Parses Apple Health export.xml to extract sleep data for a specific date.
    
    Args:
        xml_file: The uploaded export.xml file object.
        target_date: datetime.date object for the day we want sleep data for.
                     Note: Sleep for "today" usually means the sleep that ended this morning.
    
    Returns:
        float: Total sleep hours found for that session/day.
    """
    try:
        # Since export.xml can be huge, iteratively parsing is better, 
        # but for MVP streamlit upload we might just read it if it's not massive 
        # or use iterparse. Let's stick to simple parse if file is small, 
        # but robust approach is iterparse.
        
        context = ET.iterparse(xml_file, events=("start", "end"))
        
        total_sleep_seconds = 0.0
        
        # We look for sleep analysis records
        # type="HKCategoryTypeIdentifierSleepAnalysis"
        # value="HKCategoryValueSleepAnalysisAsleep" (or InBed, depending on preference. Asleep is better)
        
        # Apple Health sleep records often span across midnight.
        # We want to sum up all 'Asleep' intervals that *end* on the target_date morning.
        
        target_date_start = datetime.combine(target_date, datetime.min.time())
        target_date_end = datetime.combine(target_date, datetime.max.time())
        
        # Define the "morning" cutoff. If a sleep session ends between 00:00 and 12:00 of target_date, it counts.
        # Or more simply: any sleep overlapping with the "night" before.
        
        # Let's simplify: Sum all sleep records where 'endDate' is on the target_date.
        
        for event, elem in context:
            if event == "end" and elem.tag == "Record":
                if elem.get("type") == "HKCategoryTypeIdentifierSleepAnalysis":
                    value = elem.get("value")
                    # HKCategoryValueSleepAnalysisAsleep (1) or HKCategoryValueSleepAnalysisInBed (0)
                    # We prioritize "Asleep" (value usually 'HKCategoryValueSleepAnalysisAsleep' or similar string)
                    
                    if "Asleep" in value:
                        start_str = elem.get("startDate")
                        end_str = elem.get("endDate")
                        
                        # Format: "2023-10-27 07:00:00 -0400"
                        # We need to handle timezone or just naive parse if format is fixed
                        # Usually: YYYY-MM-DD HH:MM:SS ...
                        
                        try:
                            # Simplified parser - taking first 19 chars YYYY-MM-DD HH:MM:SS
                            start_dt = datetime.strptime(start_str[:19], "%Y-%m-%d %H:%M:%S")
                            end_dt = datetime.strptime(end_str[:19], "%Y-%m-%d %H:%M:%S")
                            
                            # Check if this sleep session ended on our target date
                            if end_dt.date() == target_date:
                                duration = (end_dt - start_dt).total_seconds()
                                total_sleep_seconds += duration
                                
                        except Exception:
                            pass
                            
                elem.clear()
                
        return round(total_sleep_seconds / 3600.0, 1)
        
    except Exception as e:
        print(f"Error parsing Apple Health XML: {e}")
        return 0.0
