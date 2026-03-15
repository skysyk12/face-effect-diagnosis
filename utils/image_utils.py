import base64
from PIL import Image, ExifTags
from datetime import datetime
import os

try:
    from pillow_heif import register_heif_opener
except ModuleNotFoundError:
    register_heif_opener = None

if register_heif_opener:
    register_heif_opener()

def encode_image_to_base64(image_path):
    """
    Reads an image (including HEIF), converts to RGB, resizing if necessary,
    and returns a base64 string.
    """
    try:
        if not os.path.exists(image_path):
            return None
            
        with Image.open(image_path) as img:
            # Convert to RGB (in case of RGBA or HEIF with alpha)
            img = img.convert('RGB')
            
            # Resize if too large (Qwen has limits, keeping it reasonable)
            # Max dimension 1024 is usually safe and good for detail
            max_size = (1024, 1024)
            img.thumbnail(max_size, Image.Resampling.LANCZOS)
            
            # Save to buffer as JPEG
            from io import BytesIO
            buffer = BytesIO()
            img.save(buffer, format="JPEG", quality=85)
            
            return base64.b64encode(buffer.getvalue()).decode('utf-8')
    except Exception as e:
        print(f"Error encoding image {image_path}: {e}")
        return None

def get_image_taken_time(image_path):
    """
    Extracts the 'DateTimeOriginal' from EXIF data.
    Returns datetime object or None.
    """
    try:
        with Image.open(image_path) as img:
            exif_data = img.getexif()
            if not exif_data:
                return None
                
            # Look for DateTimeOriginal (Tag 36867)
            # Standard EXIF tags mapping
            # 36867: DateTimeOriginal
            # 306: DateTime
            
            date_str = exif_data.get(36867)
            if not date_str:
                date_str = exif_data.get(306) # Fallback to DateTime
                
            if date_str:
                # Format is usually "YYYY:MM:DD HH:MM:SS"
                try:
                    return datetime.strptime(date_str, "%Y:%m:%d %H:%M:%S")
                except ValueError:
                    return None
                    
    except Exception as e:
        print(f"Error extracting EXIF from {image_path}: {e}")
        return None
