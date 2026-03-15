import streamlit as st
from datetime import date
import os
from PIL import Image
import database
from utils import health_parser, sync_manager, image_utils
import ai_advisor

def save_uploaded_image(uploaded_file, log_date, suffix):
    """Helper to save uploaded image and return path."""
    if uploaded_file is None:
        return None
    
    save_dir = "images"
    if not os.path.exists(save_dir):
        os.makedirs(save_dir)
    
    # Simple filename strategy: date_suffix_filename
    filename = f"{log_date}_{suffix}_{uploaded_file.name}"
    image_path = os.path.join(save_dir, filename)
    
    with open(image_path, "wb") as f:
        f.write(uploaded_file.getbuffer())
        
    return image_path

def show_tracker_page():
    st.header("Daily Skin Check-in")
    
    # --- Auto Sync from Inbox ---
    # Triggered on page load to check for new files dropped via Shortcuts/iCloud
    sync_results = sync_manager.process_inbox()
    if sync_results:
        for msg in sync_results:
            if "Error" in msg:
                st.error(msg)
            else:
                st.success(msg)
    
    st.info("💡 Tip: You can upload multiple photos. The system will auto-detect the date from EXIF data.")

    def process_uploaded_files(uploaded_files):
        progress_bar = st.progress(0)
        status_text = st.empty()

        for i, uploaded_file in enumerate(uploaded_files):
            status_text.text(f"Processing {uploaded_file.name}...")

            temp_path = os.path.join("images", f"temp_{uploaded_file.name}")
            with open(temp_path, "wb") as f:
                f.write(uploaded_file.getbuffer())

            exif_date = image_utils.get_image_taken_time(temp_path)
            if exif_date:
                target_date = exif_date.date()
                st.caption(f"📅 Detected date for {uploaded_file.name}: {target_date}")
            else:
                target_date = date.today()
                st.caption(f"📅 No EXIF date found for {uploaded_file.name}, using today: {target_date}")

            side = None
            if side not in {"left", "right"}:
                name_lower = uploaded_file.name.lower()
                if "left" in name_lower:
                    side = "left"
                elif "right" in name_lower:
                    side = "right"
                else:
                    side = "unknown"
            if side == "unknown":
                detected_side = ai_advisor.detect_face_side(temp_path, timeout=15)
                if detected_side in {"left", "right"}:
                    side = detected_side

            final_path = save_uploaded_image(uploaded_file, target_date, side)
            if not final_path:
                st.error(f"❌ Failed to save {uploaded_file.name}")
                continue

            status_text.text(f"🤖 AI Analyzing skin metrics for {uploaded_file.name}...")
            metrics = ai_advisor.extract_skin_metrics(final_path, timeout=25)

            if metrics:
                redness = metrics.get('redness', 5)
                acne = metrics.get('acne_count', 0)
                summary = metrics.get('summary', '')
                new_note = f"[AI Analysis {side.upper()}]: {summary}"

                database.upsert_log_from_ai(
                    log_date=target_date,
                    redness_score=redness,
                    acne_count=acne,
                    skin_notes=new_note,
                    image_path=final_path,
                    side=side
                )
                st.success(f"✅ Processed {uploaded_file.name}: Redness {redness}, Acne {acne}")
            else:
                st.error(f"❌ Failed to analyze {uploaded_file.name}")

            if os.path.exists(temp_path):
                os.remove(temp_path)

            progress_bar.progress((i + 1) / len(uploaded_files))

        status_text.text("Batch processing complete! Logs updated.")
        st.rerun()

    # --- Batch Photo Upload & Analysis ---
    with st.expander("📸 Batch Upload & AI Analysis", expanded=True):
        uploaded_files = st.file_uploader(
            "Upload one or more photos (Left/Right face)", 
            type=['jpg', 'png', 'jpeg', 'heic'], 
            accept_multiple_files=True
        )

        auto_process = st.checkbox("Auto process on upload", value=True, key="tracker_auto_process")
        
        if uploaded_files:
            batch_key = "|".join([f"{f.name}:{len(f.getbuffer())}" for f in uploaded_files])
            if auto_process and st.session_state.get("tracker_last_batch") != batch_key:
                st.session_state.tracker_last_batch = batch_key
                process_uploaded_files(uploaded_files)

            if st.button("Process Photos with AI"):
                st.session_state.tracker_last_batch = batch_key
                process_uploaded_files(uploaded_files)

    # --- Manual Entry / Review Form ---
    st.divider()
    st.subheader("📝 Manual Entry / Review")
    
    # Date selection to view/edit logs
    selected_date = st.date_input("Select Date to View/Edit", date.today())
    
    # Fetch existing data for this date
    existing_data = database.get_log_by_date(selected_date)
    
    # Defaults
    def_redness = 5
    def_acne = 0
    def_sleep = 7.0
    def_notes = ""
    def_tags = []
    
    if existing_data:
        def_redness = existing_data.get('redness_score') or 5
        def_acne = existing_data.get('acne_count') or 0
        def_sleep = existing_data.get('sleep_hours') or 7.0
        def_notes = existing_data.get('skin_notes') or ""
        # Handle tags parsing if string
        tags_raw = existing_data.get('diet_tags')
        if isinstance(tags_raw, str):
            import json
            try:
                def_tags = json.loads(tags_raw)
            except:
                def_tags = []
        elif isinstance(tags_raw, list):
            def_tags = tags_raw

        st.info(f"Found existing log for {selected_date}. You can edit it below.")
        
        # Show existing images
        c1, c2 = st.columns(2)
        if existing_data.get('image_path_left'):
            c1.image(existing_data['image_path_left'], caption="Stored Left Face", width=150)
        if existing_data.get('image_path_right'):
            c2.image(existing_data['image_path_right'], caption="Stored Right Face", width=150)

        extra_imgs_raw = existing_data.get('extra_images')
        if extra_imgs_raw:
            try:
                import json
                extras = json.loads(extra_imgs_raw)
                if extras and isinstance(extras, list):
                    st.write("---")
                    st.caption(f"📚 Additional Photos ({len(extras)})")
                    cols = st.columns(4)
                    for idx, img_path in enumerate(extras):
                        with cols[idx % 4]:
                            if os.path.exists(img_path):
                                st.image(img_path, caption=f"Extra {idx+1}", use_column_width=True)
            except Exception as e:
                print(f"Error loading extra images: {e}")

    with st.form("daily_log_form"):
        col1, col2 = st.columns(2)
        
        with col1:
            redness_score = st.slider("Redness Score (1-10)", 1, 10, def_redness)
            acne_count = st.number_input("Active Acne Count", min_value=0, value=def_acne)
            
        with col2:
            sleep_hours = st.number_input("Sleep Hours", min_value=0.0, max_value=24.0, value=float(def_sleep), step=0.5)
            # Stress removed from DB but kept in UI logic in original code, simplifying here to standard fields
            
        # Lifestyle Triggers
        triggers_list = ["Sugar", "Dairy", "Gluten", "Alcohol", "Late Night", "New Makeup", "Period/Hormonal", "Travel", "Stressful Event"]
        diet_tags = st.multiselect("Lifestyle Triggers / Diet", triggers_list, default=[t for t in def_tags if t in triggers_list])
        
        # Notes
        notes = st.text_area("Subjective Feelings / Notes", value=def_notes)
        
        submitted = st.form_submit_button("Update / Save Log")
        
        if submitted:
            try:
                # We use the standard add_log (which upserts) to save manual edits
                # Note: This might overwrite AI image paths if we pass None. 
                # We should preserve existing paths if not uploading new ones here.
                # For this form, we are NOT uploading images (that's handled in Batch Upload above), 
                # so we pass existing paths back.
                
                img_left = existing_data.get('image_path_left') if existing_data else None
                img_right = existing_data.get('image_path_right') if existing_data else None
                extra_images = existing_data.get('extra_images') if existing_data else None
                
                database.add_log(
                    log_date=selected_date,
                    redness_score=redness_score,
                    acne_count=acne_count,
                    sleep_hours=sleep_hours,
                    diet_tags=diet_tags,
                    skin_notes=notes,
                    image_path_left=img_left,
                    image_path_right=img_right,
                    extra_images=extra_images
                )
                st.success("Log updated successfully!")
            except Exception as e:
                st.error(f"Error saving log: {e}")
