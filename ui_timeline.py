"""
Lumina Timeline Page - Photo Journey

Visual timeline of skin progress with photo comparisons.
"""

import streamlit as st
from datetime import date, timedelta
import os
import json
import database


def show_timeline_page():
    """Display the photo timeline page."""
    user_id = st.session_state.get("auth_user_id")

    st.markdown("""
    <h1 style="margin-bottom: 0.25rem;">📸 Photo Timeline</h1>
    <p style="color: #6B6B6B; margin-bottom: 2rem;">Track your skin journey over time</p>
    """, unsafe_allow_html=True)

    # ===== Filters =====
    col1, col2, col3 = st.columns([1, 1, 2])

    with col1:
        time_range = st.selectbox(
            "Time Range",
            ["Last 7 Days", "Last 30 Days", "Last 90 Days", "All Time"],
            index=1
        )

    with col2:
        view_mode = st.selectbox(
            "View Mode",
            ["Grid", "Timeline", "Compare"]
        )

    # Calculate days based on selection
    days_map = {
        "Last 7 Days": 7,
        "Last 30 Days": 30,
        "Last 90 Days": 90,
        "All Time": 365
    }
    days = days_map[time_range]

    # Fetch logs
    logs_df = database.get_logs(days=days, user_id=user_id)

    if logs_df.empty:
        st.markdown("""
        <div class="lumina-card" style="text-align: center; padding: 3rem;">
            <div style="font-size: 3rem; margin-bottom: 1rem;">📷</div>
            <h3>No Photos Yet</h3>
            <p style="color: #6B6B6B;">Start capturing your skin journey from the Home page</p>
        </div>
        """, unsafe_allow_html=True)
        return

    # Collect all photos with dates
    photos = []
    for _, row in logs_df.iterrows():
        log_date = row['date']

        if row.get('image_path_left') and os.path.exists(row['image_path_left']):
            photos.append({
                'date': log_date,
                'path': row['image_path_left'],
                'side': 'Left',
                'redness': row.get('redness_score', 0),
                'acne': row.get('acne_count', 0)
            })

        if row.get('image_path_right') and os.path.exists(row['image_path_right']):
            photos.append({
                'date': log_date,
                'path': row['image_path_right'],
                'side': 'Right',
                'redness': row.get('redness_score', 0),
                'acne': row.get('acne_count', 0)
            })

        # Extra images
        extra_raw = row.get('extra_images')
        if extra_raw:
            try:
                extras = json.loads(extra_raw) if isinstance(extra_raw, str) else extra_raw
                if isinstance(extras, list):
                    for i, path in enumerate(extras):
                        if os.path.exists(path):
                            photos.append({
                                'date': log_date,
                                'path': path,
                                'side': f'Extra {i+1}',
                                'redness': row.get('redness_score', 0),
                                'acne': row.get('acne_count', 0)
                            })
            except:
                pass

    if not photos:
        st.info("No photos found in this time range.")
        return

    # Sort by date (newest first)
    photos.sort(key=lambda x: x['date'], reverse=True)

    # ===== Display Based on View Mode =====
    if view_mode == "Grid":
        show_grid_view(photos)
    elif view_mode == "Timeline":
        show_timeline_view(photos)
    elif view_mode == "Compare":
        show_compare_view(photos)


def show_grid_view(photos):
    """Display photos in a grid layout."""
    st.markdown(f"""
    <p style="color: #6B6B6B; margin-bottom: 1rem;">Showing {len(photos)} photos</p>
    """, unsafe_allow_html=True)

    # 4 columns grid
    cols = st.columns(4)

    for i, photo in enumerate(photos):
        with cols[i % 4]:
            st.markdown(f"""
            <div class="lumina-card" style="padding: 0.75rem; margin-bottom: 1rem;">
            """, unsafe_allow_html=True)

            st.image(photo['path'], use_column_width=True)

            st.markdown(f"""
                <div style="margin-top: 0.5rem;">
                    <p style="font-weight: 500; margin: 0; font-size: 0.875rem;">{photo['date'].strftime('%b %d')}</p>
                    <p style="color: #9B9B9B; font-size: 0.75rem; margin: 0;">{photo['side']}</p>
                    <div style="display: flex; gap: 0.5rem; margin-top: 0.25rem;">
                        <span style="font-size: 0.7rem; background: rgba(232,180,188,0.2); padding: 0.125rem 0.5rem; border-radius: 999px;">R: {photo['redness']}</span>
                        <span style="font-size: 0.7rem; background: rgba(201,184,217,0.2); padding: 0.125rem 0.5rem; border-radius: 999px;">A: {photo['acne']}</span>
                    </div>
                </div>
            </div>
            """, unsafe_allow_html=True)


def show_timeline_view(photos):
    """Display photos in a horizontal scrollable timeline."""
    st.markdown("""
    <p style="color: #6B6B6B; margin-bottom: 1rem;">Scroll horizontally to explore your journey →</p>
    """, unsafe_allow_html=True)

    # Group by date
    date_groups = {}
    for photo in photos:
        date_key = photo['date']
        if date_key not in date_groups:
            date_groups[date_key] = []
        date_groups[date_key].append(photo)

    # Sort dates
    sorted_dates = sorted(date_groups.keys(), reverse=True)

    # Create scrollable container with CSS
    st.markdown("""
    <style>
    .timeline-scroll {
        display: flex;
        overflow-x: auto;
        gap: 1.5rem;
        padding: 1rem 0.5rem;
        scroll-snap-type: x mandatory;
        -webkit-overflow-scrolling: touch;
    }
    .timeline-scroll::-webkit-scrollbar {
        height: 8px;
    }
    .timeline-scroll::-webkit-scrollbar-thumb {
        background: rgba(200, 180, 190, 0.4);
        border-radius: 999px;
    }
    .timeline-day {
        flex: 0 0 280px;
        scroll-snap-align: start;
        background: rgba(255,255,255,0.7);
        backdrop-filter: blur(20px);
        border-radius: 16px;
        border: 1px solid rgba(255,255,255,0.5);
        padding: 1rem;
        box-shadow: 0 4px 24px rgba(0,0,0,0.06);
    }
    .timeline-date {
        font-size: 1.125rem;
        font-weight: 600;
        color: #2D2D2D;
        margin-bottom: 0.75rem;
    }
    .timeline-photos {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .timeline-photo img {
        width: 100%;
        border-radius: 12px;
    }
    </style>
    """, unsafe_allow_html=True)

    # Use columns as a workaround for horizontal scroll in Streamlit
    num_cols = min(len(sorted_dates), 5)
    cols = st.columns(num_cols)

    for i, d in enumerate(sorted_dates[:num_cols*2]):  # Show more in pagination style
        col_idx = i % num_cols
        with cols[col_idx]:
            st.markdown(f"""
            <div class="lumina-card" style="margin-bottom: 1rem;">
                <p style="font-weight: 600; font-size: 1rem; margin-bottom: 0.75rem;">{d.strftime('%B %d, %Y')}</p>
            """, unsafe_allow_html=True)

            for photo in date_groups[d]:
                st.image(photo['path'], use_column_width=True)
                st.caption(f"{photo['side']} • R:{photo['redness']} A:{photo['acne']}")

            st.markdown("</div>", unsafe_allow_html=True)

    if len(sorted_dates) > num_cols * 2:
        st.info(f"Showing first {num_cols*2} days. Use Grid view to see all {len(sorted_dates)} days.")


def show_compare_view(photos):
    """Side-by-side photo comparison."""
    st.markdown("""
    <h3 style="margin-bottom: 1rem;">Compare Progress</h3>
    <p style="color: #6B6B6B; margin-bottom: 1.5rem;">Select two dates to compare your skin journey</p>
    """, unsafe_allow_html=True)

    # Get unique dates
    unique_dates = sorted(list(set(p['date'] for p in photos)), reverse=True)

    if len(unique_dates) < 2:
        st.warning("You need photos from at least 2 different days to compare.")
        return

    col1, col2 = st.columns(2)

    with col1:
        st.markdown("""
        <div class="lumina-card">
            <div class="lumina-card-header">Before</div>
        </div>
        """, unsafe_allow_html=True)

        before_date = st.selectbox(
            "Select earlier date",
            unique_dates,
            index=min(len(unique_dates)-1, 1),
            format_func=lambda x: x.strftime('%B %d, %Y'),
            key="before_date"
        )

        before_photos = [p for p in photos if p['date'] == before_date]
        if before_photos:
            selected_before = st.selectbox(
                "Select photo",
                range(len(before_photos)),
                format_func=lambda i: before_photos[i]['side'],
                key="before_photo"
            )
            st.image(before_photos[selected_before]['path'], use_column_width=True)

            p = before_photos[selected_before]
            st.markdown(f"""
            <div style="display: flex; gap: 1rem; margin-top: 0.5rem;">
                <div class="lumina-card" style="flex: 1; padding: 0.75rem; text-align: center;">
                    <div style="font-size: 0.75rem; color: #9B9B9B;">Redness</div>
                    <div style="font-size: 1.5rem; font-weight: 600;">{p['redness']}</div>
                </div>
                <div class="lumina-card" style="flex: 1; padding: 0.75rem; text-align: center;">
                    <div style="font-size: 0.75rem; color: #9B9B9B;">Acne</div>
                    <div style="font-size: 1.5rem; font-weight: 600;">{p['acne']}</div>
                </div>
            </div>
            """, unsafe_allow_html=True)

    with col2:
        st.markdown("""
        <div class="lumina-card">
            <div class="lumina-card-header">After</div>
        </div>
        """, unsafe_allow_html=True)

        after_date = st.selectbox(
            "Select later date",
            unique_dates,
            index=0,
            format_func=lambda x: x.strftime('%B %d, %Y'),
            key="after_date"
        )

        after_photos = [p for p in photos if p['date'] == after_date]
        if after_photos:
            selected_after = st.selectbox(
                "Select photo",
                range(len(after_photos)),
                format_func=lambda i: after_photos[i]['side'],
                key="after_photo"
            )
            st.image(after_photos[selected_after]['path'], use_column_width=True)

            p = after_photos[selected_after]
            st.markdown(f"""
            <div style="display: flex; gap: 1rem; margin-top: 0.5rem;">
                <div class="lumina-card" style="flex: 1; padding: 0.75rem; text-align: center;">
                    <div style="font-size: 0.75rem; color: #9B9B9B;">Redness</div>
                    <div style="font-size: 1.5rem; font-weight: 600;">{p['redness']}</div>
                </div>
                <div class="lumina-card" style="flex: 1; padding: 0.75rem; text-align: center;">
                    <div style="font-size: 0.75rem; color: #9B9B9B;">Acne</div>
                    <div style="font-size: 1.5rem; font-weight: 600;">{p['acne']}</div>
                </div>
            </div>
            """, unsafe_allow_html=True)

    # ===== Progress Summary =====
    if before_photos and after_photos:
        b = before_photos[selected_before]
        a = after_photos[selected_after]

        redness_diff = a['redness'] - b['redness']
        acne_diff = a['acne'] - b['acne']

        days_diff = (after_date - before_date).days

        st.markdown("<div style='height: 2rem;'></div>", unsafe_allow_html=True)

        st.markdown(f"""
        <div class="lumina-card" style="text-align: center;">
            <h3 style="margin-top: 0;">Progress Summary</h3>
            <p style="color: #6B6B6B;">{abs(days_diff)} days between photos</p>
            <div style="display: flex; justify-content: center; gap: 3rem; margin-top: 1.5rem;">
                <div>
                    <div style="font-size: 0.875rem; color: #9B9B9B;">Redness Change</div>
                    <div style="font-size: 2rem; font-weight: 600; color: {'#E8B4BC' if redness_diff > 0 else '#90EE90' if redness_diff < 0 else '#6B6B6B'};">
                        {'+' if redness_diff > 0 else ''}{redness_diff}
                    </div>
                </div>
                <div>
                    <div style="font-size: 0.875rem; color: #9B9B9B;">Acne Change</div>
                    <div style="font-size: 2rem; font-weight: 600; color: {'#E8B4BC' if acne_diff > 0 else '#90EE90' if acne_diff < 0 else '#6B6B6B'};">
                        {'+' if acne_diff > 0 else ''}{acne_diff}
                    </div>
                </div>
            </div>
        </div>
        """, unsafe_allow_html=True)
