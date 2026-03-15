"""
Lumina Insights Page - Data Visualization Dashboard

Beautiful charts and analytics for tracking skin health trends.
"""

import streamlit as st
from datetime import date, timedelta
import database
import pandas as pd
import altair as alt

# Lumina color palette
LUMINA_PINK = "#E8B4BC"
LUMINA_LAVENDER = "#C9B8D9"
LUMINA_ROSE = "#D4A5A5"
LUMINA_MAUVE = "#9B7AA0"
LUMINA_CREAM = "#FDF6F0"
LUMINA_COLORS = [LUMINA_PINK, LUMINA_LAVENDER, LUMINA_ROSE, LUMINA_MAUVE]


def show_insights_page():
    """Display the insights and analytics dashboard."""

    st.markdown("""
    <h1 style="margin-bottom: 0.25rem;">📊 Insights</h1>
    <p style="color: #6B6B6B; margin-bottom: 2rem;">Understand your skin health trends</p>
    """, unsafe_allow_html=True)

    # ===== Time Range Selector =====
    col1, col2, col3 = st.columns([1, 1, 2])

    with col1:
        time_range = st.selectbox(
            "Time Range",
            ["Last 7 Days", "Last 30 Days", "Last 90 Days", "All Time"],
            index=1
        )

    days_map = {
        "Last 7 Days": 7,
        "Last 30 Days": 30,
        "Last 90 Days": 90,
        "All Time": 365
    }
    days = days_map[time_range]

    # Fetch data
    logs_df = database.get_logs(days=days)

    if logs_df.empty:
        st.markdown("""
        <div class="lumina-card" style="text-align: center; padding: 3rem;">
            <div style="font-size: 3rem; margin-bottom: 1rem;">📊</div>
            <h3>No Data Yet</h3>
            <p style="color: #6B6B6B;">Start logging your skin to see insights</p>
        </div>
        """, unsafe_allow_html=True)
        return

    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

    # ===== Summary Stats Row =====
    show_summary_stats(logs_df)

    st.markdown("<div style='height: 2rem;'></div>", unsafe_allow_html=True)

    # ===== Charts Section =====
    tab1, tab2, tab3 = st.tabs(["📈 Trends", "🔍 Correlations", "📅 Calendar"])

    with tab1:
        show_trends_charts(logs_df)

    with tab2:
        show_correlations(logs_df)

    with tab3:
        show_calendar_view(logs_df)


def show_summary_stats(logs_df: pd.DataFrame):
    """Display summary statistics cards."""

    col1, col2, col3, col4 = st.columns(4)

    # Calculate metrics
    avg_redness = logs_df['redness_score'].mean()
    avg_acne = logs_df['acne_count'].mean()
    avg_sleep = logs_df['sleep_hours'].mean() if 'sleep_hours' in logs_df.columns else 0
    total_entries = len(logs_df)

    # Calculate trends (compared to previous period)
    mid_point = len(logs_df) // 2
    if mid_point > 0:
        recent_redness = logs_df.iloc[:mid_point]['redness_score'].mean()
        older_redness = logs_df.iloc[mid_point:]['redness_score'].mean()
        redness_trend = recent_redness - older_redness

        recent_acne = logs_df.iloc[:mid_point]['acne_count'].mean()
        older_acne = logs_df.iloc[mid_point:]['acne_count'].mean()
        acne_trend = recent_acne - older_acne
    else:
        redness_trend = 0
        acne_trend = 0

    with col1:
        trend_color = "#90EE90" if redness_trend < 0 else "#E8B4BC" if redness_trend > 0 else "#9B9B9B"
        trend_arrow = "↓" if redness_trend < 0 else "↑" if redness_trend > 0 else "→"
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Avg Redness</div>
            <div class="lumina-card-value">{avg_redness:.1f}</div>
            <div style="color: {trend_color}; font-size: 0.875rem; margin-top: 0.25rem;">
                {trend_arrow} {abs(redness_trend):.1f} vs prior period
            </div>
        </div>
        """, unsafe_allow_html=True)

    with col2:
        trend_color = "#90EE90" if acne_trend < 0 else "#E8B4BC" if acne_trend > 0 else "#9B9B9B"
        trend_arrow = "↓" if acne_trend < 0 else "↑" if acne_trend > 0 else "→"
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Avg Acne</div>
            <div class="lumina-card-value">{avg_acne:.1f}</div>
            <div style="color: {trend_color}; font-size: 0.875rem; margin-top: 0.25rem;">
                {trend_arrow} {abs(acne_trend):.1f} vs prior period
            </div>
        </div>
        """, unsafe_allow_html=True)

    with col3:
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Avg Sleep</div>
            <div class="lumina-card-value">{avg_sleep:.1f}h</div>
            <div class="lumina-card-subtitle">per night</div>
        </div>
        """, unsafe_allow_html=True)

    with col4:
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Total Entries</div>
            <div class="lumina-card-value">{total_entries}</div>
            <div class="lumina-card-subtitle">logs recorded</div>
        </div>
        """, unsafe_allow_html=True)


def show_trends_charts(logs_df: pd.DataFrame):
    """Display trend charts for skin metrics with Lumina styling."""

    st.markdown("""
    <h3 style="margin-bottom: 1rem;">Skin Health Trends</h3>
    """, unsafe_allow_html=True)

    # Ensure date column is sorted
    if 'date' in logs_df.columns:
        logs_df = logs_df.sort_values('date')

    # ===== Redness & Acne Over Time (Dual Line Chart) =====
    st.markdown("""
    <div class="lumina-card" style="padding: 1.5rem;">
        <div class="lumina-card-header">Skin Metrics Over Time</div>
    </div>
    """, unsafe_allow_html=True)

    # Prepare data for Altair
    chart_data = logs_df[['date', 'redness_score', 'acne_count']].copy()
    chart_data['date'] = pd.to_datetime(chart_data['date'])

    # Melt for multi-line chart
    melted = chart_data.melt(id_vars=['date'], value_vars=['redness_score', 'acne_count'],
                              var_name='Metric', value_name='Value')
    melted['Metric'] = melted['Metric'].replace({
        'redness_score': 'Redness',
        'acne_count': 'Acne'
    })

    line_chart = alt.Chart(melted).mark_line(
        strokeWidth=3,
        point=alt.OverlayMarkDef(size=60)
    ).encode(
        x=alt.X('date:T', title=None, axis=alt.Axis(format='%m/%d', labelAngle=0)),
        y=alt.Y('Value:Q', title=None),
        color=alt.Color('Metric:N', scale=alt.Scale(range=[LUMINA_PINK, LUMINA_LAVENDER]),
                       legend=alt.Legend(orient='top', title=None)),
        strokeDash=alt.StrokeDash('Metric:N')
    ).properties(height=200).configure_axis(
        grid=True,
        gridColor='#F0E8EC',
        domainColor='#E0D8DC'
    ).configure_view(
        strokeWidth=0
    )

    st.altair_chart(line_chart, use_container_width=True)

    st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)

    # ===== Sleep & Redness Distribution (Side by Side) =====
    if 'sleep_hours' in logs_df.columns:
        col1, col2 = st.columns(2)

        with col1:
            st.markdown("""
            <div class="lumina-card" style="padding: 1rem;">
                <div class="lumina-card-header">Sleep Pattern</div>
            </div>
            """, unsafe_allow_html=True)

            sleep_data = logs_df[['date', 'sleep_hours']].copy()
            sleep_data['date'] = pd.to_datetime(sleep_data['date'])

            # Simple area + line chart for sleep
            base = alt.Chart(sleep_data).encode(
                x=alt.X('date:T', title=None, axis=alt.Axis(format='%m/%d', labelAngle=0))
            )

            area = base.mark_area(
                opacity=0.3,
                color=LUMINA_LAVENDER
            ).encode(
                y=alt.Y('sleep_hours:Q', title=None, scale=alt.Scale(domain=[0, 12]))
            )

            line = base.mark_line(
                color=LUMINA_LAVENDER,
                strokeWidth=2
            ).encode(y='sleep_hours:Q')

            points = base.mark_circle(
                color=LUMINA_MAUVE,
                size=40
            ).encode(y='sleep_hours:Q')

            sleep_chart = (area + line + points).properties(height=150)
            st.altair_chart(sleep_chart, use_container_width=True)

        with col2:
            st.markdown("""
            <div class="lumina-card" style="padding: 1rem;">
                <div class="lumina-card-header">Redness Levels</div>
            </div>
            """, unsafe_allow_html=True)

            # Create simple bar chart for redness distribution
            def categorize_redness(score):
                if score <= 3:
                    return 'Low'
                elif score <= 6:
                    return 'Medium'
                else:
                    return 'High'

            redness_data = logs_df.copy()
            redness_data['Level'] = redness_data['redness_score'].apply(categorize_redness)
            redness_counts = redness_data['Level'].value_counts().reset_index()
            redness_counts.columns = ['Level', 'Count']

            # Ensure all categories exist
            all_levels = pd.DataFrame({'Level': ['Low', 'Medium', 'High']})
            redness_counts = all_levels.merge(redness_counts, on='Level', how='left').fillna(0)

            bars = alt.Chart(redness_counts).mark_bar(
                cornerRadiusTopLeft=8,
                cornerRadiusTopRight=8
            ).encode(
                x=alt.X('Level:N', title=None, sort=['Low', 'Medium', 'High'],
                       axis=alt.Axis(labelAngle=0)),
                y=alt.Y('Count:Q', title=None),
                color=alt.Color('Level:N',
                               scale=alt.Scale(domain=['Low', 'Medium', 'High'],
                                              range=['#90EE90', LUMINA_PINK, LUMINA_MAUVE]),
                               legend=None)
            ).properties(height=150)

            st.altair_chart(bars, use_container_width=True)

    # ===== Trend Overview =====
    st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)

    if len(logs_df) >= 2:
        st.markdown("""
        <div class="lumina-card" style="padding: 1rem;">
            <div class="lumina-card-header">Trend Overview (Moving Average)</div>
        </div>
        """, unsafe_allow_html=True)

        ma_data = logs_df[['date', 'redness_score']].copy()
        ma_data['date'] = pd.to_datetime(ma_data['date'])
        ma_data['MA'] = ma_data['redness_score'].rolling(window=min(3, len(ma_data)), min_periods=1).mean()

        # Simple area + line + points chart
        base = alt.Chart(ma_data).encode(
            x=alt.X('date:T', title=None, axis=alt.Axis(format='%m/%d', labelAngle=0))
        )

        area = base.mark_area(
            opacity=0.2,
            color=LUMINA_PINK
        ).encode(y=alt.Y('MA:Q', title=None))

        line = base.mark_line(
            color=LUMINA_PINK,
            strokeWidth=2
        ).encode(y='MA:Q')

        points = base.mark_circle(
            color=LUMINA_ROSE,
            size=50
        ).encode(
            y='redness_score:Q',
            tooltip=['date:T', 'redness_score:Q']
        )

        combined = (area + line + points).properties(height=150)
        st.altair_chart(combined, use_container_width=True)


def show_correlations(logs_df: pd.DataFrame):
    """Show correlations between different factors with Lumina styling."""

    st.markdown("""
    <h3 style="margin-bottom: 1rem;">Factor Analysis</h3>
    """, unsafe_allow_html=True)

    # ===== Sleep vs Skin Metrics Correlation =====
    if 'sleep_hours' in logs_df.columns and len(logs_df) >= 3:
        col1, col2 = st.columns(2)

        with col1:
            st.markdown("""
            <div class="lumina-card" style="padding: 1rem;">
                <div class="lumina-card-header">Sleep vs Redness</div>
            </div>
            """, unsafe_allow_html=True)

            correlation = logs_df['sleep_hours'].corr(logs_df['redness_score'])

            scatter = alt.Chart(logs_df).mark_circle(
                size=80,
                color=LUMINA_PINK,
                opacity=0.7
            ).encode(
                x=alt.X('sleep_hours:Q', title='Sleep (hrs)', scale=alt.Scale(zero=False)),
                y=alt.Y('redness_score:Q', title='Redness'),
                tooltip=['date', 'sleep_hours', 'redness_score']
            ).properties(height=150).configure_axis(
                gridColor='#F0E8EC',
                domainColor='#E0D8DC'
            ).configure_view(strokeWidth=0)

            st.altair_chart(scatter, use_container_width=True)

            if correlation < -0.3:
                interpretation = "✓ Better sleep → Less redness"
                color = "#90EE90"
            elif correlation > 0.3:
                interpretation = "⚠ Unusual pattern"
                color = "#E8B4BC"
            else:
                interpretation = "○ No strong link"
                color = "#9B9B9B"

            st.markdown(f"""
            <p style="color: {color}; font-size: 0.8rem; text-align: center; margin-top: 0.5rem;">
                r = {correlation:.2f} • {interpretation}
            </p>
            """, unsafe_allow_html=True)

        with col2:
            st.markdown("""
            <div class="lumina-card" style="padding: 1rem;">
                <div class="lumina-card-header">Sleep vs Acne</div>
            </div>
            """, unsafe_allow_html=True)

            correlation = logs_df['sleep_hours'].corr(logs_df['acne_count'])

            scatter = alt.Chart(logs_df).mark_circle(
                size=80,
                color=LUMINA_LAVENDER,
                opacity=0.7
            ).encode(
                x=alt.X('sleep_hours:Q', title='Sleep (hrs)', scale=alt.Scale(zero=False)),
                y=alt.Y('acne_count:Q', title='Acne'),
                tooltip=['date', 'sleep_hours', 'acne_count']
            ).properties(height=150).configure_axis(
                gridColor='#F0E8EC',
                domainColor='#E0D8DC'
            ).configure_view(strokeWidth=0)

            st.altair_chart(scatter, use_container_width=True)

            if correlation < -0.3:
                interpretation = "✓ Better sleep → Less acne"
                color = "#90EE90"
            elif correlation > 0.3:
                interpretation = "⚠ Unusual pattern"
                color = "#E8B4BC"
            else:
                interpretation = "○ No strong link"
                color = "#9B9B9B"

            st.markdown(f"""
            <p style="color: {color}; font-size: 0.8rem; text-align: center; margin-top: 0.5rem;">
                r = {correlation:.2f} • {interpretation}
            </p>
            """, unsafe_allow_html=True)

    # ===== Trigger Analysis =====
    st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)

    st.markdown("""
    <div class="lumina-card" style="padding: 1rem;">
        <div class="lumina-card-header">Trigger Impact</div>
    </div>
    """, unsafe_allow_html=True)

    if 'diet_tags' in logs_df.columns:
        show_trigger_analysis(logs_df)
    else:
        st.info("Log triggers in your daily entries to see their impact.")


def show_trigger_analysis(logs_df: pd.DataFrame):
    """Analyze the impact of different triggers on skin metrics with Lumina styling."""

    import json

    # Parse diet_tags
    trigger_impacts = {}

    for _, row in logs_df.iterrows():
        tags_raw = row.get('diet_tags')
        if not tags_raw:
            continue

        try:
            tags = json.loads(tags_raw) if isinstance(tags_raw, str) else tags_raw
            if isinstance(tags, list):
                for tag in tags:
                    if tag not in trigger_impacts:
                        trigger_impacts[tag] = {'redness': [], 'acne': []}
                    trigger_impacts[tag]['redness'].append(row['redness_score'])
                    trigger_impacts[tag]['acne'].append(row['acne_count'])
        except:
            pass

    if not trigger_impacts:
        st.markdown("""
        <p style="color: #9B9B9B; font-size: 0.875rem; text-align: center; padding: 1rem;">
            Add triggers to your daily logs to see their impact
        </p>
        """, unsafe_allow_html=True)
        return

    # Calculate averages
    trigger_stats = []
    for trigger, data in trigger_impacts.items():
        if len(data['redness']) >= 1:
            trigger_stats.append({
                'Trigger': trigger,
                'Redness': round(sum(data['redness']) / len(data['redness']), 1),
                'Acne': round(sum(data['acne']) / len(data['acne']), 1),
                'Count': len(data['redness'])
            })

    if trigger_stats:
        trigger_df = pd.DataFrame(trigger_stats)
        trigger_df = trigger_df.sort_values('Redness', ascending=True)

        # Horizontal bar chart with Lumina colors
        bars = alt.Chart(trigger_df).mark_bar(
            cornerRadiusTopRight=8,
            cornerRadiusBottomRight=8,
            height=20
        ).encode(
            x=alt.X('Redness:Q', title=None, scale=alt.Scale(domain=[0, 10])),
            y=alt.Y('Trigger:N', title=None, sort='-x'),
            color=alt.Color('Redness:Q',
                           scale=alt.Scale(domain=[0, 5, 10],
                                          range=['#90EE90', LUMINA_PINK, LUMINA_MAUVE]),
                           legend=None),
            tooltip=['Trigger', 'Redness', 'Acne', 'Count']
        ).properties(height=max(100, len(trigger_stats) * 35)).configure_axis(
            gridColor='#F0E8EC',
            domainColor='transparent'
        ).configure_view(strokeWidth=0)

        st.altair_chart(bars, use_container_width=True)

        # Compact summary below
        st.markdown("<div style='height: 0.5rem;'></div>", unsafe_allow_html=True)
        cols = st.columns(len(trigger_stats[:4]))  # Show max 4 triggers
        for i, row in enumerate(trigger_stats[:4]):
            with cols[i]:
                st.markdown(f"""
                <div style="text-align: center; padding: 0.5rem; background: rgba(232,180,188,0.1); border-radius: 8px;">
                    <div style="font-size: 0.7rem; color: #9B9B9B;">{row['Trigger']}</div>
                    <div style="font-size: 1rem; font-weight: 600; color: #2D2D2D;">{row['Redness']}</div>
                </div>
                """, unsafe_allow_html=True)


def show_calendar_view(logs_df: pd.DataFrame):
    """Display a calendar heatmap of logging activity."""

    st.markdown("""
    <h3 style="margin-bottom: 1rem;">Activity Calendar</h3>
    """, unsafe_allow_html=True)

    # Create a 4-week calendar view
    today = date.today()
    start_date = today - timedelta(days=27)

    # Create date range
    dates = [start_date + timedelta(days=i) for i in range(28)]

    # Get logged dates
    logged_dates = set(logs_df['date'].tolist()) if not logs_df.empty else set()

    # Group by week
    weeks = [dates[i:i+7] for i in range(0, 28, 7)]

    st.markdown("""
    <div class="lumina-card">
        <div class="lumina-card-header">Last 4 Weeks</div>
    </div>
    """, unsafe_allow_html=True)

    # Day headers
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    cols = st.columns(7)
    for i, name in enumerate(day_names):
        with cols[i]:
            st.markdown(f"<div style='text-align: center; color: #9B9B9B; font-size: 0.75rem;'>{name}</div>",
                       unsafe_allow_html=True)

    # Calendar grid
    for week in weeks:
        cols = st.columns(7)
        for i, day in enumerate(week):
            with cols[i]:
                is_logged = day in logged_dates
                is_today = day == today
                is_future = day > today

                if is_future:
                    bg_color = "rgba(200,200,200,0.1)"
                    text_color = "#CCCCCC"
                elif is_logged:
                    bg_color = "linear-gradient(135deg, #E8B4BC, #C9B8D9)"
                    text_color = "white"
                else:
                    bg_color = "rgba(232,180,188,0.1)"
                    text_color = "#9B9B9B"

                border = "2px solid #E8B4BC" if is_today else "none"

                st.markdown(f"""
                <div style="
                    width: 100%;
                    aspect-ratio: 1;
                    background: {bg_color};
                    border-radius: 8px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: {text_color};
                    font-weight: 500;
                    font-size: 0.875rem;
                    border: {border};
                    margin: 0.25rem 0;
                ">
                    {day.day}
                </div>
                """, unsafe_allow_html=True)

    # Legend
    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)
    st.markdown("""
    <div style="display: flex; gap: 2rem; justify-content: center; font-size: 0.8125rem;">
        <div style="display: flex; align-items: center; gap: 0.5rem;">
            <div style="width: 16px; height: 16px; background: linear-gradient(135deg, #E8B4BC, #C9B8D9); border-radius: 4px;"></div>
            <span style="color: #6B6B6B;">Logged</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
            <div style="width: 16px; height: 16px; background: rgba(232,180,188,0.1); border-radius: 4px;"></div>
            <span style="color: #6B6B6B;">Missed</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
            <div style="width: 16px; height: 16px; background: rgba(200,200,200,0.1); border-radius: 4px;"></div>
            <span style="color: #6B6B6B;">Future</span>
        </div>
    </div>
    """, unsafe_allow_html=True)
