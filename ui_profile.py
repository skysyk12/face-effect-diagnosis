import json

import streamlit as st

import database


def _normalize_list(value):
    if value is None:
        return []
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    if isinstance(value, str):
        txt = value.strip()
        if not txt:
            return []
        try:
            parsed = json.loads(txt)
            if isinstance(parsed, list):
                return [str(v).strip() for v in parsed if str(v).strip()]
        except Exception:
            pass
        return [txt]
    return [str(value).strip()]


def _render_chip_section(title, items, color="#0071E3"):
    st.markdown(
        f"""
<div style="margin:0.25rem 0 0.5rem 0;font-size:0.85rem;font-weight:600;color:#1D1D1F;">{title}</div>
""",
        unsafe_allow_html=True,
    )
    if not items:
        st.markdown(
            """
<div style="font-size:0.85rem;color:#9B9B9B;">No data yet</div>
""",
            unsafe_allow_html=True,
        )
        return
    chips = []
    for item in items:
        chips.append(
            f'<span style="display:inline-block;margin:0 0.35rem 0.35rem 0;padding:0.3rem 0.55rem;border-radius:999px;background:{color}1A;color:{color};font-size:0.78rem;">{item}</span>'
        )
    st.markdown("".join(chips), unsafe_allow_html=True)


def show_profile_page():
    user_id = st.session_state.get("auth_user_id")
    username = st.session_state.get("auth_user", "")
    if not user_id:
        st.info("Please sign in first.")
        return

    archive = database.get_user_archive(user_id)
    events = database.get_user_archive_events(user_id, limit=20)

    st.markdown(
        f"""
<h1 style="margin-bottom:0.25rem;">🧾 User Profile</h1>
<p style="color:#6B6B6B;margin-bottom:1.25rem;">Auto-updated from every AI conversation for <strong>{username or "current user"}</strong></p>
""",
        unsafe_allow_html=True,
    )

    if not archive and not events:
        st.info("No profile data yet. Start chatting in AI Assistant and this page will be filled automatically.")
        return

    latest_state = archive.get("latest_state", "")
    follow_up = _normalize_list(archive.get("follow_up"))

    col1, col2 = st.columns(2)
    with col1:
        st.markdown(
            """
<div class="lumina-card" style="padding:1rem;">
""",
            unsafe_allow_html=True,
        )
        st.markdown(
            f"""
<div style="font-size:0.82rem;text-transform:uppercase;letter-spacing:0.06em;color:#9B9B9B;">Latest State</div>
<div style="margin-top:0.35rem;color:#1D1D1F;font-size:0.95rem;line-height:1.5;">{latest_state or "No latest summary yet"}</div>
""",
            unsafe_allow_html=True,
        )
        st.markdown("</div>", unsafe_allow_html=True)
    with col2:
        st.markdown(
            """
<div class="lumina-card" style="padding:1rem;">
""",
            unsafe_allow_html=True,
        )
        _render_chip_section("Follow-up", follow_up, color="#FF9500")
        st.markdown("</div>", unsafe_allow_html=True)

    st.markdown("<div style='height:0.5rem;'></div>", unsafe_allow_html=True)

    c1, c2 = st.columns(2)
    with c1:
        st.markdown("<div class='lumina-card' style='padding:1rem;'>", unsafe_allow_html=True)
        _render_chip_section("Symptoms", _normalize_list(archive.get("symptoms")), color="#FF2D55")
        _render_chip_section("Triggers", _normalize_list(archive.get("triggers")), color="#AF52DE")
        _render_chip_section("Risk Notes", _normalize_list(archive.get("risk_notes")), color="#FF3B30")
        st.markdown("</div>", unsafe_allow_html=True)
    with c2:
        st.markdown("<div class='lumina-card' style='padding:1rem;'>", unsafe_allow_html=True)
        _render_chip_section("Goals", _normalize_list(archive.get("goals")), color="#007AFF")
        _render_chip_section("Preferences", _normalize_list(archive.get("preferences")), color="#34C759")
        _render_chip_section("Routines", _normalize_list(archive.get("routines")), color="#5856D6")
        _render_chip_section("Products", _normalize_list(archive.get("products")), color="#00C7BE")
        st.markdown("</div>", unsafe_allow_html=True)

    st.markdown("<div style='height:0.5rem;'></div>", unsafe_allow_html=True)
    st.markdown(
        """
<div style="font-size:0.82rem;text-transform:uppercase;letter-spacing:0.06em;color:#9B9B9B;margin-bottom:0.5rem;">Recent Archive Events</div>
""",
        unsafe_allow_html=True,
    )

    if not events:
        st.caption("No event records yet.")
    else:
        for event in events:
            key_points = event.get("key_points_obj", {})
            preview = ", ".join([k for k, v in key_points.items() if v])[:120]
            st.markdown(
                f"""
<div class="lumina-card" style="padding:0.75rem 1rem;margin-bottom:0.5rem;">
<div style="font-size:0.78rem;color:#9B9B9B;">{event.get("created_at", "")} · {event.get("source", "")}</div>
<div style="font-size:0.9rem;color:#1D1D1F;margin-top:0.15rem;">{preview or "profile update"}</div>
</div>
""",
                unsafe_allow_html=True,
            )
