"""
Lumina - Premium Skincare AI Assistant

A beautiful, Apple-inspired skin health tracking application.
"""

import hashlib

import streamlit as st

import ai_advisor
import database
import ui_theme
from ui_home import show_home_page
from ui_profile import show_profile_page
from ui_timeline import show_timeline_page

# Page Config
st.set_page_config(
    page_title="Lumina",
    page_icon="✨",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Apply Lumina Theme
ui_theme.apply_lumina_theme()

def hash_password(password: str) -> str:
    """Create SHA-256 hash for password."""
    return hashlib.sha256(password.encode()).hexdigest()


def check_credentials(username: str, password: str) -> bool:
    """Verify username and password against registered users."""
    return bool(database.verify_user(username, hash_password(password)))


def show_timeline_unlock():
    """Display login/register portal."""
    # Custom CSS for Apple-style login
    st.markdown("""
    <style>
    /* Hide the default Streamlit tab highlight (Red Line) */
    .stTabs [data-baseweb="tab-highlight"] {
        background-color: transparent !important;
        height: 0px !important;
    }
    .stTabs [data-baseweb="tab-border"] {
        background-color: transparent !important;
    }
    
    /* Container for the tabs */
    .stTabs [data-baseweb="tab-list"] {
        justify-content: center;
        background-color: #F5F5F7; /* Apple Light Gray */
        padding: 4px;
        border-radius: 99px;
        width: fit-content;
        margin: 0 auto 2rem auto;
        gap: 0;
    }

    /* Individual Tab Styling */
    .stTabs [data-baseweb="tab"] {
        height: 32px;
        padding: 0 24px;
        border-radius: 99px;
        border: none !important;
        background-color: transparent !important;
        color: #86868B;
        font-size: 13px;
        font-weight: 500;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    }

    /* Active Tab Styling - White Pill Shadow */
    .stTabs [aria-selected="true"] {
        background-color: #FFFFFF !important;
        color: #1D1D1F !important;
        font-weight: 600 !important;
        box-shadow: 0 1px 2px rgba(0,0,0,0.04), 0 1px 1px rgba(0,0,0,0.02) !important;
    }

    /* Input Fields - Apple Style */
    .stTextInput input {
        text-align: center;
        background: #FFFFFF;
        border: 1px solid #D2D2D7;
        border-radius: 12px;
        height: 44px;
        font-size: 17px;
        color: #1D1D1F;
        transition: border-color 0.2s ease;
    }
    .stTextInput input:focus {
        border-color: #0071E3; /* Apple Blue */
        box-shadow: 0 0 0 4px rgba(0,113,227,0.1);
    }
    .stTextInput input::placeholder {
        color: #86868B;
    }

    /* Primary Button - Apple Blue */
    .stButton button[kind="primary"] {
        background-color: #0071E3 !important;
        border: none !important;
        border-radius: 99px !important;
        height: 44px !important;
        font-size: 15px !important;
        font-weight: 500 !important;
        box-shadow: none !important;
    }
    .stButton button[kind="primary"]:hover {
        background-color: #0077ED !important;
    }

    /* Secondary Button - Link Style */
    .stButton button[kind="secondary"] {
        background: transparent !important;
        border: none !important;
        color: #0071E3 !important;
    }
    </style>
    """, unsafe_allow_html=True)

    st.markdown("""
    <div style="text-align: center; margin: 4rem 0 3rem 0;">
        <h1 style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 40px; font-weight: 600; color: #1D1D1F; letter-spacing: -0.01em; margin-bottom: 8px;">
            Lumina
        </h1>
        <p style="font-family: -apple-system, sans-serif; font-size: 19px; color: #86868B; font-weight: 400;">
            Sign in to access your skincare insights.
        </p>
    </div>
    """, unsafe_allow_html=True)

    col1, col2, col3 = st.columns([1, 1, 1])

    with col2:
        # Apple-style Classic Face ID Icon (Smiling Face) - Single line to avoid markdown code block issues
        face_id_svg = """<svg width="60" height="60" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="margin-bottom: 24px;"><rect x="2" y="2" width="20" height="20" rx="5" stroke="#D2D2D7" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8.5" cy="9.5" r="1.5" fill="#1D1D1F"/><circle cx="15.5" cy="9.5" r="1.5" fill="#1D1D1F"/><path d="M7 14.5C7 14.5 9 17 12 17C15 17 17 14.5 17 14.5" stroke="#1D1D1F" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="2" y="2" width="20" height="20" rx="5" stroke="url(#scan-gradient)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0;"><animate attributeName="opacity" values="0;1;0" duration="3s" repeatCount="indefinite" /></rect><defs><linearGradient id="scan-gradient" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse"><stop stop-color="#0071E3" stop-opacity="0"/><stop offset="0.5" stop-color="#0071E3"/><stop offset="1" stop-color="#0071E3" stop-opacity="0"/></linearGradient></defs></svg>"""
        
        st.markdown(f"""
        <div class="lumina-card" style="padding: 0; text-align: center; box-shadow: none; border: none; background: transparent;">
            {face_id_svg}
        """, unsafe_allow_html=True)

        has_any_user = database.has_users()
        login_tab, register_tab = st.tabs(["Sign In", "Create Account"])

        with login_tab:
            st.markdown("<div style='height: 0.5rem;'></div>", unsafe_allow_html=True)
            login_username = st.text_input(
                "Username",
                placeholder="Username",
                label_visibility="collapsed",
                key="timeline_login_username"
            )
            login_password = st.text_input(
                "Password",
                type="password",
                placeholder="Password",
                label_visibility="collapsed",
                key="timeline_login_password"
            )
            
            st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)
            
            if st.button("Sign In", type="primary", use_container_width=True):
                if check_credentials(login_username, login_password):
                    user = database.get_user_by_username(login_username)
                    st.session_state.timeline_unlocked = True
                    st.session_state.auth_user = login_username.strip()
                    st.session_state.auth_user_id = user["id"] if user else None
                    st.session_state.current_page = "home"
                    st.rerun()
                else:
                    if has_any_user:
                        st.error("Incorrect username or password")
                    else:
                        st.error("No account found")

        with register_tab:
            st.markdown("<div style='height: 0.5rem;'></div>", unsafe_allow_html=True)
            register_username = st.text_input(
                "Register Username",
                placeholder="Username",
                label_visibility="collapsed",
                key="timeline_register_username"
            )
            register_password = st.text_input(
                "Register Password",
                type="password",
                placeholder="Password",
                label_visibility="collapsed",
                key="timeline_register_password"
            )
            register_password_confirm = st.text_input(
                "Confirm Password",
                type="password",
                placeholder="Verify Password",
                label_visibility="collapsed",
                key="timeline_register_password_confirm"
            )
            
            st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)

            if st.button("Create Account", type="primary", use_container_width=True):
                clean_username = register_username.strip()
                if not clean_username:
                    st.error("Username required")
                elif len(register_password) < 6:
                    st.error("Password too short")
                elif register_password != register_password_confirm:
                    st.error("Passwords don't match")
                else:
                    ok, message = database.register_user(
                        clean_username,
                        hash_password(register_password)
                    )
                    if ok:
                        user = database.get_user_by_username(clean_username)
                        st.session_state.timeline_unlocked = True
                        st.session_state.auth_user = clean_username
                        st.session_state.auth_user_id = user["id"] if user else None
                        st.session_state.current_page = "home"
                        st.success("Created!")
                        st.rerun()
                    else:
                        st.error(message)
        
        st.markdown("</div>", unsafe_allow_html=True)


def show_model_selector():
    """Display model selection with detailed info."""
    st.markdown("""
    <p style="font-size: 0.75rem; font-weight: 600; color: #9B9B9B; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.5rem;">
        🤖 AI Model
    </p>
    """, unsafe_allow_html=True)

    # Get current settings
    current_provider, current_model = ai_advisor.get_current_model()

    # Provider selection
    providers = list(ai_advisor.AVAILABLE_MODELS.keys())
    provider_names = [ai_advisor.AVAILABLE_MODELS[p]["name"] for p in providers]

    provider_idx = providers.index(current_provider) if current_provider in providers else 0
    selected_provider_name = st.selectbox(
        "Provider",
        provider_names,
        index=provider_idx,
        label_visibility="collapsed",
        key="model_provider"
    )
    selected_provider = providers[provider_names.index(selected_provider_name)]

    # Model selection with details
    models = ai_advisor.AVAILABLE_MODELS[selected_provider]["models"]
    model_ids = [m["id"] for m in models]

    # Create clean display names (no emojis)
    model_display = [m['name'] for m in models]

    # Find current model index
    model_idx = 0
    if current_model in model_ids:
        model_idx = model_ids.index(current_model)

    selected_display = st.selectbox(
        "Model",
        model_display,
        index=model_idx,
        label_visibility="collapsed",
        key="model_name"
    )
    selected_idx = model_display.index(selected_display)
    selected_model = model_ids[selected_idx]

    # Show model details - Clean minimal text
    model_info = models[selected_idx]
    
    # Simple badge logic
    badges = []
    if model_info.get('free'):
        badges.append('<span style="background:#E6F4EA; color:#1E8E3E; padding:2px 6px; border-radius:4px; font-size:0.65rem;">Free</span>')
    else:
        badges.append('<span style="background:#FCE8E6; color:#C5221F; padding:2px 6px; border-radius:4px; font-size:0.65rem;">Paid</span>')
        
    if model_info.get('multimodal'):
        badges.append('<span style="background:#E8F0FE; color:#1967D2; padding:2px 6px; border-radius:4px; font-size:0.65rem;">Multimodal</span>')
    else:
        badges.append('<span style="background:#F1F3F4; color:#5F6368; padding:2px 6px; border-radius:4px; font-size:0.65rem;">Text only</span>')
        
    badges_html = " ".join(badges)

    st.markdown(f"""
    <div style="font-size: 0.8rem; color: #555; margin-top: 0.5rem; line-height: 1.4;">
        {model_info.get('desc', '')}
    </div>
    <div style="margin-top: 0.5rem;">
        {badges_html}
        <span style="font-size: 0.65rem; color: #9B9B9B; margin-left: 0.5rem;">Context: {model_info.get('context', 'N/A')}</span>
    </div>
    """, unsafe_allow_html=True)

    # Update if changed
    if selected_provider != current_provider or selected_model != current_model:
        ai_advisor.set_model(selected_provider, selected_model)


def main():
    # Initialize DB
    database.init_db()

    # Initialize states
    if "timeline_unlocked" not in st.session_state:
        st.session_state.timeline_unlocked = False
    if "current_page" not in st.session_state:
        st.session_state.current_page = "home"
    if "auth_user" not in st.session_state:
        st.session_state.auth_user = ""
    if "auth_user_id" not in st.session_state:
        st.session_state.auth_user_id = None

    # ===== Sidebar =====
    with st.sidebar:
        # Logo & Brand
        st.markdown("""
        <div style="text-align: center; padding: 1rem 0 1.5rem 0;">
            <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">✨</div>
            <h1 style="font-size: 1.75rem; font-weight: 600; margin: 0; letter-spacing: -0.02em;">Lumina</h1>
            <p style="color: #9B9B9B; font-size: 0.875rem; margin-top: 0.25rem;">Your Skin, Elevated</p>
        </div>
        """, unsafe_allow_html=True)

        st.markdown("---")

        # Navigation
        st.markdown("""
        <p style="font-size: 0.75rem; font-weight: 500; color: #9B9B9B; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 0.75rem;">
            Navigate
        </p>
        """, unsafe_allow_html=True)

        nav_options = {
            "🤖  AI Assistant": "home",
            "📸  Timeline": "timeline",
            "🧾  Profile": "profile"
        }

        # Find current index
        current_idx = 0
        nav_values = list(nav_options.values())
        if st.session_state.current_page in nav_values:
            current_idx = nav_values.index(st.session_state.current_page)

        def on_nav_change():
            selected_key = st.session_state.nav_radio
            st.session_state.current_page = nav_options[selected_key]

        st.radio(
            "Navigation",
            list(nav_options.keys()),
            index=current_idx,
            label_visibility="collapsed",
            key="nav_radio",
            on_change=on_nav_change
        )

        st.markdown("---")

        # Model Selector
        show_model_selector()

        st.markdown("---")

        # Tips
        st.markdown("""
        <div style="padding: 0.75rem; background: rgba(232, 180, 188, 0.1); border-radius: 12px;">
            <p style="font-size: 0.75rem; color: #6B6B6B; margin: 0;">
                <strong style="color: #2D2D2D;">Pro Tip</strong><br>
                Use AI Chat to log your day through simple conversation!
            </p>
        </div>
        """, unsafe_allow_html=True)

        # Lock photos button
        if st.session_state.auth_user_id:
            if st.session_state.auth_user:
                st.caption(f"Logged in as: {st.session_state.auth_user}")
            st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)
            if st.button("🔒 Sign Out", use_container_width=True):
                st.session_state.timeline_unlocked = False
                st.session_state.auth_user = ""
                st.session_state.auth_user_id = None
                st.rerun()

    # ===== Main Content =====
    if not st.session_state.auth_user_id:
        show_timeline_unlock()
    elif st.session_state.current_page == "home":
        show_home_page()
    elif st.session_state.current_page == "timeline":
        show_timeline_page()
    elif st.session_state.current_page == "profile":
        show_profile_page()


if __name__ == "__main__":
    main()
