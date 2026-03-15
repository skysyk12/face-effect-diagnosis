"""
Lumina Theme - Elegant skincare app styling

Soft, premium aesthetic with glassmorphism effects and Apple-inspired design.
Color palette: Soft pinks, lavender, cream, with subtle gradients.
"""

import streamlit as st


def apply_lumina_theme():
    """Apply the Lumina premium theme to the Streamlit app."""

    st.markdown("""
    <style>
    /* ===== Import Fonts ===== */
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');

    /* ===== Root Variables ===== */
    :root {
        --primary-pink: #E8B4BC;
        --primary-lavender: #C9B8D9;
        --primary-cream: #FDF6F0;
        --accent-rose: #D4A5A5;
        --accent-mauve: #9B7AA0;
        --text-primary: #2D2D2D;
        --text-secondary: #6B6B6B;
        --text-light: #9B9B9B;
        --bg-main: #FEFCFB;
        --bg-card: rgba(255, 255, 255, 0.7);
        --bg-glass: rgba(255, 255, 255, 0.25);
        --shadow-soft: 0 4px 24px rgba(0, 0, 0, 0.06);
        --shadow-medium: 0 8px 32px rgba(0, 0, 0, 0.08);
        --border-radius: 16px;
        --border-radius-sm: 12px;
        --transition: all 0.3s ease;
    }

    /* ===== Global Styles ===== */
    .stApp {
        background: linear-gradient(135deg, var(--primary-cream) 0%, #FFF5F5 50%, #F5F0FF 100%);
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    }

    /* ===== Sidebar Styling ===== */
    /* Safari compatible sidebar */
    section[data-testid="stSidebar"] {
        background: linear-gradient(180deg, #FDF6F0 0%, #FFF 100%) !important;
        border-right: 1px solid rgba(200, 180, 190, 0.2) !important;
    }

    [data-testid="stSidebar"] .block-container {
        padding-top: 2rem;
    }

    [data-testid="stSidebar"] [data-testid="stMarkdown"] h1 {
        font-size: 1.5rem;
        font-weight: 600;
        color: var(--text-primary);
        letter-spacing: -0.02em;
    }

    /* Sidebar Radio Buttons */
    [data-testid="stSidebar"] .stRadio > div {
        gap: 0.5rem;
    }

    [data-testid="stSidebar"] .stRadio label {
        background: var(--bg-card);
        padding: 0.75rem 1rem;
        border-radius: var(--border-radius-sm);
        border: 1px solid rgba(200, 180, 190, 0.15);
        transition: var(--transition);
        cursor: pointer;
    }

    [data-testid="stSidebar"] .stRadio label:hover {
        background: rgba(232, 180, 188, 0.15);
        border-color: var(--primary-pink);
    }

    [data-testid="stSidebar"] .stRadio label[data-checked="true"] {
        background: linear-gradient(135deg, var(--primary-pink) 0%, var(--primary-lavender) 100%);
        color: white;
        border-color: transparent;
    }

    /* ===== Main Content ===== */
    .main .block-container {
        padding: 2rem 3rem;
        max-width: 1200px;
    }

    /* ===== Headers ===== */
    h1, h2, h3 {
        font-family: 'Inter', sans-serif;
        color: var(--text-primary);
        letter-spacing: -0.02em;
    }

    h1 {
        font-size: 2rem;
        font-weight: 600;
    }

    h2 {
        font-size: 1.5rem;
        font-weight: 600;
    }

    h3 {
        font-size: 1.25rem;
        font-weight: 500;
    }

    /* ===== Cards (Glassmorphism) ===== */
    .lumina-card {
        background: var(--bg-card);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        border-radius: var(--border-radius);
        border: 1px solid rgba(255, 255, 255, 0.5);
        box-shadow: var(--shadow-soft);
        padding: 1.5rem;
        transition: var(--transition);
    }

    .lumina-card:hover {
        box-shadow: var(--shadow-medium);
        transform: translateY(-2px);
    }

    .lumina-card-header {
        font-size: 0.875rem;
        font-weight: 500;
        color: var(--text-secondary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 0.75rem;
    }

    .lumina-card-value {
        font-size: 2.5rem;
        font-weight: 600;
        color: var(--text-primary);
        line-height: 1.2;
    }

    .lumina-card-subtitle {
        font-size: 0.875rem;
        color: var(--text-light);
        margin-top: 0.5rem;
    }

    /* ===== Buttons ===== */
    .stButton > button {
        background: linear-gradient(135deg, var(--primary-pink) 0%, var(--primary-lavender) 100%);
        color: white;
        border: none;
        border-radius: var(--border-radius-sm);
        padding: 0.75rem 1.5rem;
        font-weight: 500;
        font-size: 0.9375rem;
        transition: var(--transition);
        box-shadow: 0 4px 12px rgba(232, 180, 188, 0.3);
    }

    .stButton > button:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 20px rgba(232, 180, 188, 0.4);
    }

    .stButton > button:active {
        transform: translateY(0);
    }

    /* Secondary Button */
    .secondary-btn > button {
        background: var(--bg-card);
        color: var(--text-primary);
        border: 1px solid rgba(200, 180, 190, 0.3);
        box-shadow: none;
    }

    .secondary-btn > button:hover {
        background: rgba(232, 180, 188, 0.1);
        border-color: var(--primary-pink);
    }

    /* ===== Input Fields ===== */
    .stTextInput > div > div > input,
    .stTextArea > div > div > textarea,
    .stSelectbox > div > div {
        background: var(--bg-card);
        border: 1px solid rgba(200, 180, 190, 0.2);
        border-radius: var(--border-radius-sm);
        font-family: 'Inter', sans-serif;
        transition: var(--transition);
    }

    .stTextInput > div > div > input:focus,
    .stTextArea > div > div > textarea:focus {
        border-color: var(--primary-pink);
        box-shadow: 0 0 0 3px rgba(232, 180, 188, 0.2);
    }

    /* ===== Sliders ===== */
    .stSlider > div > div > div {
        background: linear-gradient(90deg, var(--primary-pink), var(--primary-lavender));
    }

    .stSlider > div > div > div > div {
        background: white;
        border: 2px solid var(--primary-pink);
        box-shadow: var(--shadow-soft);
    }

    /* ===== File Uploader ===== */
    [data-testid="stFileUploader"] {
        background: var(--bg-card);
        border: 2px dashed rgba(200, 180, 190, 0.3);
        border-radius: var(--border-radius);
        padding: 2rem;
        transition: var(--transition);
    }

    [data-testid="stFileUploader"]:hover {
        border-color: var(--primary-pink);
        background: rgba(232, 180, 188, 0.05);
    }

    /* ===== Metrics ===== */
    [data-testid="stMetric"] {
        background: var(--bg-card);
        backdrop-filter: blur(20px);
        border-radius: var(--border-radius);
        padding: 1.25rem;
        border: 1px solid rgba(255, 255, 255, 0.5);
        box-shadow: var(--shadow-soft);
    }

    [data-testid="stMetric"] label {
        color: var(--text-secondary);
        font-weight: 500;
        text-transform: uppercase;
        font-size: 0.75rem;
        letter-spacing: 0.05em;
    }

    [data-testid="stMetric"] [data-testid="stMetricValue"] {
        font-size: 2rem;
        font-weight: 600;
        color: var(--text-primary);
    }

    /* ===== Expander ===== */
    .streamlit-expanderHeader {
        background: var(--bg-card);
        border-radius: var(--border-radius-sm);
        font-weight: 500;
    }

    /* ===== Tabs ===== */
    .stTabs [data-baseweb="tab-list"] {
        gap: 0.5rem;
        background: transparent;
    }

    .stTabs [data-baseweb="tab"] {
        background: var(--bg-card);
        border-radius: var(--border-radius-sm);
        border: 1px solid rgba(200, 180, 190, 0.15);
        padding: 0.75rem 1.5rem;
        font-weight: 500;
    }

    .stTabs [aria-selected="true"] {
        background: linear-gradient(135deg, var(--primary-pink) 0%, var(--primary-lavender) 100%);
        color: white;
        border-color: transparent;
    }

    /* ===== Progress Bar ===== */
    .stProgress > div > div > div {
        background: linear-gradient(90deg, var(--primary-pink), var(--primary-lavender));
        border-radius: 999px;
    }

    /* ===== Alerts/Messages ===== */
    .stSuccess {
        background: rgba(144, 238, 144, 0.1);
        border-left: 4px solid #90EE90;
        border-radius: var(--border-radius-sm);
    }

    .stInfo {
        background: rgba(201, 184, 217, 0.15);
        border-left: 4px solid var(--primary-lavender);
        border-radius: var(--border-radius-sm);
    }

    .stWarning {
        background: rgba(255, 218, 185, 0.2);
        border-left: 4px solid #FFDAB9;
        border-radius: var(--border-radius-sm);
    }

    /* ===== Chat Messages ===== */
    [data-testid="stChatMessage"] {
        background: var(--bg-card);
        backdrop-filter: blur(20px);
        border-radius: var(--border-radius);
        border: 1px solid rgba(255, 255, 255, 0.5);
        padding: 1rem;
        margin-bottom: 1rem;
    }

    /* ===== Divider ===== */
    hr {
        border: none;
        height: 1px;
        background: linear-gradient(90deg, transparent, rgba(200, 180, 190, 0.3), transparent);
        margin: 2rem 0;
    }

    /* ===== Image Container ===== */
    .lumina-image-card {
        background: var(--bg-card);
        backdrop-filter: blur(20px);
        border-radius: var(--border-radius);
        border: 1px solid rgba(255, 255, 255, 0.5);
        overflow: hidden;
        box-shadow: var(--shadow-soft);
    }

    .lumina-image-card img {
        border-radius: var(--border-radius-sm);
    }

    /* ===== Timeline ===== */
    .timeline-container {
        display: flex;
        overflow-x: auto;
        gap: 1rem;
        padding: 1rem 0;
        scroll-snap-type: x mandatory;
    }

    .timeline-item {
        flex: 0 0 200px;
        scroll-snap-align: start;
        background: var(--bg-card);
        backdrop-filter: blur(20px);
        border-radius: var(--border-radius);
        border: 1px solid rgba(255, 255, 255, 0.5);
        padding: 1rem;
        text-align: center;
    }

    /* ===== Score Indicator ===== */
    .score-ring {
        width: 80px;
        height: 80px;
        border-radius: 50%;
        background: conic-gradient(
            var(--primary-pink) calc(var(--score) * 1%),
            rgba(200, 180, 190, 0.2) 0
        );
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto;
    }

    .score-ring-inner {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        background: white;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.25rem;
        font-weight: 600;
        color: var(--text-primary);
    }

    /* ===== Quick Action Buttons ===== */
    .quick-action {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        background: var(--bg-card);
        backdrop-filter: blur(20px);
        border: 1px solid rgba(255, 255, 255, 0.5);
        border-radius: var(--border-radius-sm);
        padding: 0.75rem 1.25rem;
        cursor: pointer;
        transition: var(--transition);
    }

    .quick-action:hover {
        background: rgba(232, 180, 188, 0.15);
        border-color: var(--primary-pink);
    }

    /* ===== Hide Streamlit Branding (but keep sidebar toggle) ===== */
    footer {visibility: hidden;}

    /* Hide only the deploy button, keep everything else */
    [data-testid="stToolbar"] [data-testid="stToolbarActions"] > div:first-child {
        display: none;
    }

    /* ===== Scrollbar ===== */
    ::-webkit-scrollbar {
        width: 8px;
        height: 8px;
    }

    ::-webkit-scrollbar-track {
        background: transparent;
    }

    ::-webkit-scrollbar-thumb {
        background: rgba(200, 180, 190, 0.3);
        border-radius: 999px;
    }

    ::-webkit-scrollbar-thumb:hover {
        background: rgba(200, 180, 190, 0.5);
    }
    </style>
    """, unsafe_allow_html=True)


def card(content: str, header: str = None):
    """Render a glassmorphism card with optional header."""
    header_html = f'<div class="lumina-card-header">{header}</div>' if header else ''
    st.markdown(f"""
    <div class="lumina-card">
        {header_html}
        {content}
    </div>
    """, unsafe_allow_html=True)


def metric_card(label: str, value: str, subtitle: str = None):
    """Render a metric in a styled card."""
    subtitle_html = f'<div class="lumina-card-subtitle">{subtitle}</div>' if subtitle else ''
    st.markdown(f"""
    <div class="lumina-card">
        <div class="lumina-card-header">{label}</div>
        <div class="lumina-card-value">{value}</div>
        {subtitle_html}
    </div>
    """, unsafe_allow_html=True)


def score_ring(score: int, max_score: int = 10, label: str = None):
    """Render a circular score indicator."""
    percentage = (score / max_score) * 100
    label_html = f'<div style="margin-top: 0.5rem; font-size: 0.875rem; color: #6B6B6B;">{label}</div>' if label else ''
    st.markdown(f"""
    <div style="text-align: center;">
        <div class="score-ring" style="--score: {percentage};">
            <div class="score-ring-inner">{score}</div>
        </div>
        {label_html}
    </div>
    """, unsafe_allow_html=True)


def section_header(title: str, subtitle: str = None):
    """Render a styled section header."""
    subtitle_html = f'<p style="color: #6B6B6B; font-size: 0.9375rem; margin-top: 0.25rem;">{subtitle}</p>' if subtitle else ''
    st.markdown(f"""
    <div style="margin-bottom: 1.5rem;">
        <h2 style="margin-bottom: 0;">{title}</h2>
        {subtitle_html}
    </div>
    """, unsafe_allow_html=True)
