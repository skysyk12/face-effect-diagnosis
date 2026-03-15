"""
Lumina Home Page - Quick Daily Capture

Beautiful card-based interface for fast daily skin logging.
"""

import streamlit as st
from datetime import date, datetime, timedelta
import os
import database
import ai_advisor
from utils import image_utils, sync_manager
import ui_theme


def show_home_page():
    """Display the home page with quick capture functionality."""

    # Auto-sync from inbox
    sync_results = sync_manager.process_inbox()
    if sync_results:
        for msg in sync_results:
            if "Error" in msg:
                st.error(msg)
            else:
                st.toast(msg, icon="✅")

    show_quicklog_chat()
    return

    # ===== Header =====
    col1, col2 = st.columns([2, 1])
    with col1:
        st.markdown("""
        <h1 style="font-size: 2rem; margin-bottom: 0.25rem;">Good Morning ☀️</h1>
        <p style="color: #6B6B6B; font-size: 1rem;">Let's check in on your skin today</p>
        """, unsafe_allow_html=True)

    with col2:
        today = date.today()
        st.markdown(f"""
        <div style="text-align: right; padding-top: 0.5rem;">
            <p style="font-size: 1.5rem; font-weight: 600; margin: 0;">{today.strftime('%B %d')}</p>
            <p style="color: #9B9B9B; font-size: 0.875rem; margin: 0;">{today.strftime('%A')}</p>
        </div>
        """, unsafe_allow_html=True)

    st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)

    # ===== Quick Stats Row =====
    existing_log = database.get_log_by_date(today)
    logs_df = database.get_logs(days=7)

    col1, col2, col3, col4 = st.columns(4)

    with col1:
        streak = calculate_streak()
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Streak</div>
            <div class="lumina-card-value">{streak}</div>
            <div class="lumina-card-subtitle">days</div>
        </div>
        """, unsafe_allow_html=True)

    with col2:
        avg_redness = logs_df['redness_score'].mean() if not logs_df.empty else 0
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Avg Redness</div>
            <div class="lumina-card-value">{avg_redness:.1f}</div>
            <div class="lumina-card-subtitle">last 7 days</div>
        </div>
        """, unsafe_allow_html=True)

    with col3:
        total_logs = len(logs_df) if not logs_df.empty else 0
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Entries</div>
            <div class="lumina-card-value">{total_logs}</div>
            <div class="lumina-card-subtitle">this week</div>
        </div>
        """, unsafe_allow_html=True)

    with col4:
        has_photo_today = bool(existing_log and (existing_log.get('image_path_left') or existing_log.get('image_path_right')))
        status_icon = "✅" if has_photo_today else "📷"
        status_text = "Done" if has_photo_today else "Pending"
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Today's Photo</div>
            <div class="lumina-card-value">{status_icon}</div>
            <div class="lumina-card-subtitle">{status_text}</div>
        </div>
        """, unsafe_allow_html=True)

    st.markdown("<div style='height: 2rem;'></div>", unsafe_allow_html=True)

    # ===== Quick Capture Card =====
    st.markdown("""
    <div class="lumina-card" style="padding: 2rem;">
        <h3 style="margin-top: 0;">📸 Quick Capture</h3>
        <p style="color: #6B6B6B;">Upload your skin photo for instant AI analysis</p>
    </div>
    """, unsafe_allow_html=True)

    # Use container for better styling
    with st.container():
        uploaded_files = st.file_uploader(
            "Drop your photos here",
            type=['jpg', 'png', 'jpeg', 'heic'],
            label_visibility="collapsed",
            key="quick_upload",
            accept_multiple_files=True
        )

        if uploaded_files:
            cols = st.columns(min(4, len(uploaded_files)))
            for idx, file in enumerate(uploaded_files):
                with cols[idx % len(cols)]:
                    st.image(file, caption=file.name, use_column_width=True)

            st.markdown("""
            <div style="padding: 0.75rem 0;">
                <strong>AI will auto-detect left/right cheeks</strong> and save your metrics.
            </div>
            """, unsafe_allow_html=True)

            batch_key = "|".join([f"{f.name}:{len(f.getbuffer())}" for f in uploaded_files])
            if st.session_state.get("quick_last_batch") != batch_key:
                st.session_state.quick_last_batch = batch_key
                with st.spinner("Analyzing your photos..."):
                    result = process_quick_capture_batch(uploaded_files)
                    if result:
                        st.success(f"Analysis complete! Success: {result['success']}, Failed: {result['failed']}")
                        st.rerun()
                    else:
                        st.error("Analysis failed.")

    st.markdown("<div style='height: 2rem;'></div>", unsafe_allow_html=True)

    # ===== Today's Log Card =====
    st.markdown("""
    <h3 style="margin-bottom: 1rem;">📝 Today's Log</h3>
    """, unsafe_allow_html=True)

    # Get existing data or defaults
    def_redness = existing_log.get('redness_score', 5) if existing_log else 5
    def_acne = existing_log.get('acne_count', 0) if existing_log else 0
    def_sleep = existing_log.get('sleep_hours', 7.0) if existing_log else 7.0
    def_notes = existing_log.get('skin_notes', '') if existing_log else ''
    def_triggers = []
    if existing_log:
        tags_raw = existing_log.get('diet_tags')
        if isinstance(tags_raw, str):
            import json
            try:
                def_triggers = json.loads(tags_raw)
            except:
                def_triggers = []
        elif isinstance(tags_raw, list):
            def_triggers = tags_raw

    col1, col2 = st.columns(2)

    with col1:
        st.markdown("""
        <div class="lumina-card">
            <div class="lumina-card-header">Skin Metrics</div>
        </div>
        """, unsafe_allow_html=True)

        st.metric("Redness Level", def_redness)
        st.metric("Active Acne Count", def_acne)

    with col2:
        st.markdown("""
        <div class="lumina-card">
            <div class="lumina-card-header">Lifestyle</div>
        </div>
        """, unsafe_allow_html=True)

        st.metric("Sleep Hours", def_sleep)
        st.write("Today's Triggers")
        st.write(", ".join(def_triggers) if def_triggers else "None")

    st.write("Notes")
    st.write(def_notes if def_notes else "No notes yet.")

    # ===== Recent Photos Preview =====
    if existing_log:
        st.markdown("<div style='height: 2rem;'></div>", unsafe_allow_html=True)
        st.markdown("""
        <h3 style="margin-bottom: 1rem;">📷 Today's Photos</h3>
        """, unsafe_allow_html=True)

        cols = st.columns(4)
        photo_idx = 0

        if existing_log.get('image_path_left') and os.path.exists(existing_log['image_path_left']):
            with cols[photo_idx]:
                st.image(existing_log['image_path_left'], caption="Left", use_column_width=True)
            photo_idx += 1

        if existing_log.get('image_path_right') and os.path.exists(existing_log['image_path_right']):
            with cols[photo_idx]:
                st.image(existing_log['image_path_right'], caption="Right", use_column_width=True)
            photo_idx += 1

        extra_imgs_raw = existing_log.get('extra_images')
        if extra_imgs_raw:
            try:
                import json
                extras = json.loads(extra_imgs_raw)
                if extras and isinstance(extras, list):
                    for img_path in extras:
                        if os.path.exists(img_path):
                            with cols[photo_idx % 4]:
                                st.image(img_path, caption="Extra", use_column_width=True)
                            photo_idx += 1
            except Exception as e:
                st.error(f"Error loading extra images: {e}")


def calculate_streak():
    """Calculate consecutive days of logging."""
    user_id = st.session_state.get("auth_user_id")
    logs_df = database.get_logs(days=365, user_id=user_id)
    if logs_df.empty:
        return 0

    streak = 0
    check_date = date.today()

    for i in range(365):
        if check_date in logs_df['date'].values:
            streak += 1
            check_date -= timedelta(days=1)
        else:
            break

    return streak


def process_quick_capture(uploaded_file, side_hint=None, user_id=None):
    """Process uploaded image with AI analysis."""
    try:
        save_dir = "images"
        os.makedirs(save_dir, exist_ok=True)

        target_date = date.today()

        temp_path = os.path.join(save_dir, f"temp_{uploaded_file.name}")
        with open(temp_path, "wb") as f:
            f.write(uploaded_file.getbuffer())

        exif_date = image_utils.get_image_taken_time(temp_path)
        if exif_date:
            target_date = exif_date.date()

        side = side_hint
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

        filename = f"{target_date}_{side}_{uploaded_file.name}"
        final_path = os.path.join(save_dir, filename)

        os.rename(temp_path, final_path)

        metrics = ai_advisor.extract_skin_metrics(final_path, timeout=25)

        if metrics:
            redness = metrics.get('redness', 5)
            acne = metrics.get('acne_count', 0)
            summary = metrics.get('summary', '')

            database.upsert_log_from_ai(
                log_date=target_date,
                redness_score=redness,
                acne_count=acne,
                skin_notes=f"[AI] {summary}",
                image_path=final_path,
                side=side,
                user_id=user_id
            )
            return {
                "ok": True,
                "file": uploaded_file.name,
                "path": final_path,
                "date": str(target_date),
                "side": side,
                "redness": redness,
                "acne_count": acne,
                "summary": summary,
            }

        return {"ok": False, "file": uploaded_file.name}

    except Exception as e:
        st.error(f"Error processing image: {e}")
        return {"ok": False, "file": getattr(uploaded_file, "name", "unknown")}


def process_quick_capture_batch(uploaded_files, user_id=None):
    total = len(uploaded_files)
    if total == 0:
        return None

    progress_bar = st.progress(0)
    status_text = st.empty()
    success = 0
    failed = 0
    analyses = []

    for i, uploaded_file in enumerate(uploaded_files):
        status_text.text(f"Processing {uploaded_file.name}...")
        result = process_quick_capture(uploaded_file, user_id=user_id)
        if result.get("ok"):
            success += 1
            analyses.append(result)
        else:
            failed += 1
        progress_bar.progress((i + 1) / total)

    status_text.text("Batch processing complete.")
    return {"success": success, "failed": failed, "analyses": analyses}


def save_today_log(redness, acne, sleep, triggers, notes):
    """Save today's manual log entry."""
    user_id = st.session_state.get("auth_user_id")
    existing = database.get_log_by_date(date.today(), user_id=user_id)

    img_left = existing.get('image_path_left') if existing else None
    img_right = existing.get('image_path_right') if existing else None
    extra_images = existing.get('extra_images') if existing else None

    database.add_log(
        log_date=date.today(),
        redness_score=redness,
        acne_count=acne,
        sleep_hours=sleep,
        diet_tags=triggers,
        skin_notes=notes,
        image_path_left=img_left,
        image_path_right=img_right,
        extra_images=extra_images,
        user_id=user_id
    )


def show_quicklog_chat():
    """Display the AI Quick Log chat interface."""
    user_id = st.session_state.get("auth_user_id")
    if not user_id:
        st.info("Please sign in to access AI features.")
        return
    user_archive = database.get_user_archive(user_id)
    archive_lines = []
    if user_archive:
        for key in ["symptoms", "triggers", "goals", "preferences", "routines", "products", "risk_notes", "latest_state", "follow_up"]:
            value = user_archive.get(key)
            if value is None or value == "" or value == []:
                continue
            if isinstance(value, list):
                text = ", ".join([str(v).strip() for v in value if str(v).strip()])
            else:
                text = str(value).strip()
            if text:
                archive_lines.append(f"{key}: {text}")
    archive_context = "\n".join(archive_lines)

    # Get current model info
    provider, model = ai_advisor.get_current_model()
    model_meta = ai_advisor.get_model_meta(provider, model)
    capability_multimodal = bool(model_meta.get("multimodal"))
    capability_context = model_meta.get("context", "Unknown")

    # Hero Section - Clean & Modern
    hero_html = '<div style="margin-bottom:2.5rem;text-align:left;position:relative;"><div style="position:absolute;top:-50px;right:-50px;width:200px;height:200px;background:radial-gradient(circle, rgba(255,45,85,0.15) 0%, rgba(255,255,255,0) 70%);border-radius:50%;pointer-events:none;"></div><div style="position:absolute;top:20px;right:80px;width:150px;height:150px;background:radial-gradient(circle, rgba(88,86,214,0.15) 0%, rgba(255,255,255,0) 70%);border-radius:50%;pointer-events:none;"></div><h1 style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:32px;font-weight:600;color:#1D1D1F;letter-spacing:-0.02em;margin-bottom:8px;position:relative;z-index:1;">Skin Analysis</h1><p style="font-family:-apple-system,sans-serif;font-size:17px;color:#86868B;line-height:1.4;max-width:600px;position:relative;z-index:1;">Upload your daily photos and let AI analyze your skin condition. It will automatically detect redness, acne, and track your progress.</p></div>'
    st.markdown(hero_html, unsafe_allow_html=True)

    # Status Bar
    st.markdown(f"""
    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 1.5rem; padding: 8px 16px; background: rgba(0,0,0,0.02); border-radius: 99px; width: fit-content; border: 1px solid rgba(0,0,0,0.04);">
        <div style="font-size: 13px; color: #86868B;">Model: <span style="color: #1D1D1F; font-weight: 500;">{model}</span></div>
        <div style="width: 1px; height: 12px; background: #D2D2D7;"></div>
        <div style="font-size: 13px; color: #86868B;">Date: <span style="color: #1D1D1F; font-weight: 500;">{date.today().strftime('%b %d')}</span></div>
    </div>
    """, unsafe_allow_html=True)
    st.markdown(f"""
    <div style="display:flex; align-items:center; gap:8px; margin:-0.8rem 0 1rem 0; flex-wrap:wrap;">
        <span style="padding:4px 10px; border-radius:999px; font-size:12px; background:rgba(0,113,227,0.10); color:#0071E3;">Provider: {provider.upper()}</span>
        <span style="padding:4px 10px; border-radius:999px; font-size:12px; background:{'rgba(52,199,89,0.12)' if capability_multimodal else 'rgba(255,59,48,0.12)'}; color:{'#1E8E3E' if capability_multimodal else '#D93025'};">{'Vision Enabled' if capability_multimodal else 'Text Only'}</span>
        <span style="padding:4px 10px; border-radius:999px; font-size:12px; background:rgba(88,86,214,0.10); color:#5856D6;">Context: {capability_context}</span>
    </div>
    """, unsafe_allow_html=True)

    # Upload Area - Minimalist with Icon
    st.markdown("""
    <div style="margin-bottom: 1rem; display: flex; align-items: center; gap: 8px;">
        <div style="width: 28px; height: 28px; background: linear-gradient(135deg, #30D158 0%, #007AFF 100%); border-radius: 8px; display: flex; align-items: center; justify-content: center;">
            <span style="color: white; font-size: 14px;">📷</span>
        </div>
        <h3 style="font-size: 15px; font-weight: 600; color: #1D1D1F; margin: 0;">Photos</h3>
    </div>
    """, unsafe_allow_html=True)

    uploaded_files = st.file_uploader(
        "Upload photos",
        type=['jpg', 'png', 'jpeg', 'heic'],
        label_visibility="collapsed",
        key="guide_quick_upload",
        accept_multiple_files=True
    )

    if uploaded_files:
        st.markdown("<div style='margin-top: 1rem;'></div>", unsafe_allow_html=True)
        cols = st.columns(min(4, len(uploaded_files)))
        for idx, file in enumerate(uploaded_files):
            with cols[idx % len(cols)]:
                st.image(file, caption=file.name, use_column_width=True)

        batch_key = "|".join([f"{f.name}:{len(f.getbuffer())}" for f in uploaded_files])
        if st.session_state.get("guide_last_batch") != batch_key:
            st.session_state.guide_last_batch = batch_key
            with st.spinner("Analyzing photos..."):
                result = process_quick_capture_batch(uploaded_files, user_id=user_id)
                if result:
                    st.success(f"Processed: {result['success']} successful, {result['failed']} failed")
                    analyses = result.get("analyses", [])
                    if analyses:
                        st.session_state.quicklog_image_paths = [
                            item.get("path") for item in analyses if item.get("path")
                        ]
                        lines = []
                        for item in analyses:
                            lines.append(
                                f"- file={item.get('file')} date={item.get('date')} side={item.get('side')} redness={item.get('redness')} acne={item.get('acne_count')} summary={item.get('summary', '')}"
                            )
                        st.session_state.quicklog_image_context = "\n".join(lines)
                else:
                    st.error("Processing failed. Please try again.")

    # Custom CSS for chat input
    st.markdown("""
    <style>
    /* Chat Input Styling */
    .stChatInputContainer {
        padding-bottom: 1rem;
    }
    .stChatInputContainer textarea {
        background-color: #F5F5F7 !important; /* Apple Light Gray */
        border: 1px solid transparent !important;
        border-radius: 20px !important;
        padding: 12px 16px !important;
        font-size: 15px !important;
        color: #1D1D1F !important;
        box-shadow: none !important;
        transition: all 0.2s ease;
    }
    .stChatInputContainer textarea:focus {
        background-color: #FFFFFF !important;
        border-color: #D2D2D7 !important;
        box-shadow: 0 2px 8px rgba(0,0,0,0.05) !important;
    }
    /* Send Button */
    .stChatInputContainer button {
        color: #0071E3 !important; /* Apple Blue */
        background: transparent !important;
        border: none !important;
    }
    .stChatInputContainer button:hover {
        color: #005BB5 !important;
        background: transparent !important;
    }
    </style>
    """, unsafe_allow_html=True)

    st.markdown("---")

    # Chat Interface - Clean with Icon
    st.markdown("""
    <div style="margin-bottom: 1rem; display: flex; align-items: center; gap: 8px;">
        <div style="width: 28px; height: 28px; background: linear-gradient(135deg, #FF9500 0%, #FF2D55 100%); border-radius: 8px; display: flex; align-items: center; justify-content: center;">
            <span style="color: white; font-size: 14px;">💬</span>
        </div>
        <h3 style="font-size: 15px; font-weight: 600; color: #1D1D1F; margin: 0;">Analysis & Chat</h3>
    </div>
    """, unsafe_allow_html=True)

    # Initialize chat state
    if "quicklog_messages" not in st.session_state:
        st.session_state.quicklog_messages = []
        opening = "Let's get started. How is your skin feeling today? Any redness, breakouts, or dryness? I'll ask for more details if needed."
        if archive_context:
            opening = "I reviewed your previous profile before this session. Let's continue from there. How is your skin today compared to your recent baseline?"
        st.session_state.quicklog_messages.append({
            "role": "assistant",
                "content": opening
        })

    if "quicklog_saved" not in st.session_state:
        st.session_state.quicklog_saved = False
    if "quicklog_image_context" not in st.session_state:
        st.session_state.quicklog_image_context = ""
    if "quicklog_image_paths" not in st.session_state:
        st.session_state.quicklog_image_paths = []

    # Display chat messages
    for message in st.session_state.quicklog_messages:
        if message["role"] == "user":
            with st.chat_message("user"):
                st.write(message["content"])
        else:
            with st.chat_message("assistant", avatar="✨"):
                st.markdown(message["content"])

    # Show saved confirmation
    if st.session_state.quicklog_saved:
        st.markdown("""
        <div style="background: #F2FCF5; border: 1px solid #E6F4EA; border-radius: 12px; padding: 16px; margin: 24px 0; display: flex; align-items: center; gap: 12px;">
            <div style="font-size: 20px;">✅</div>
            <div>
                <div style="font-weight: 600; color: #1E8E3E; font-size: 15px;">Entry Saved</div>
                <div style="color: #5F6368; font-size: 13px; margin-top: 2px;">Your daily log has been recorded.</div>
            </div>
        </div>
        """, unsafe_allow_html=True)

        if st.button("Start New Entry", use_container_width=True):
            st.session_state.quicklog_messages = [{
                "role": "assistant",
                "content": "Starting fresh! How's your skin feeling today?"
            }]
            st.session_state.quicklog_saved = False
            st.rerun()

    # Chat input
    if prompt := st.chat_input("Type your response..."):
        st.session_state.quicklog_messages.append({
            "role": "user",
            "content": prompt
        })

        with st.chat_message("user"):
            st.write(prompt)

        with st.chat_message("assistant", avatar="✨"):
            with st.spinner("Thinking..."):
                # Build conversation history
                history = []
                for msg in st.session_state.quicklog_messages[1:-1]:
                    history.append({
                        "role": msg["role"],
                        "content": msg["content"]
                    })

                image_context = st.session_state.get("quicklog_image_context", "")
                image_paths = st.session_state.get("quicklog_image_paths", [])
                response, extracted_data = ai_advisor.get_quick_log_response(
                    prompt,
                    history,
                    image_context=image_context,
                    image_paths=image_paths,
                    user_archive_context=archive_context,
                )

                st.markdown(response)

                st.session_state.quicklog_messages.append({
                    "role": "assistant",
                    "content": response
                })

                profile_update = ai_advisor.extract_profile_update(
                    user_message=prompt,
                    ai_response=response,
                    conversation_history=history,
                    image_context=image_context,
                )
                if profile_update:
                    database.upsert_user_archive(
                        user_id=user_id,
                        profile_update=profile_update,
                        source="quicklog_chat",
                        summary=profile_update.get("latest_state", ""),
                    )

                # If data was extracted, save to database
                if extracted_data and extracted_data.get("complete"):
                    save_quicklog_data(extracted_data, user_id=user_id)
                    st.session_state.quicklog_saved = True
                    st.rerun()

    # Tips expander
    with st.expander("💡 Tips", expanded=False):
        st.markdown("""
        **直接自然描述即可：**
        - “这两天脸颊有点红，大概 4 分”
        - “下巴新长了 2 颗痘，额头也有点油”
        - “今天脸会刺痛，像屏障不稳”

        **AI 会自动补问并提取：**
        - 泛红评分（0-10）
        - 痘痘数量
        - 关键症状备注
        - 记录日期（可多日）
        """)


def save_quicklog_data(data: dict, user_id=None):
    """Save log data extracted by AI conversation."""
    try:
        target_date = date.today()
        raw_date = data.get("log_date")
        if isinstance(raw_date, str):
            try:
                target_date = datetime.strptime(raw_date, "%Y-%m-%d").date()
            except Exception:
                pass

        existing = database.get_log_by_date(target_date, user_id=user_id)

        database.add_log(
            log_date=target_date,
            redness_score=data.get("redness", 5),
            acne_count=data.get("acne_count", 0),
            sleep_hours=data.get("sleep_hours", 7.0),
            diet_tags=data.get("triggers", []),
            skin_notes=f"[AI Quick Log] {data.get('notes', '')}",
            image_path_left=existing.get('image_path_left') if existing else None,
            image_path_right=existing.get('image_path_right') if existing else None,
            extra_images=existing.get('extra_images') if existing else None,
            user_id=user_id
        )

        st.success("✅ Log saved!")

    except Exception as e:
        st.error(f"Error saving: {e}")
