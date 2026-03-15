"""
Lumina AI Advisor Page - Skincare Consultation Chat

Interactive AI-powered skincare consultation with photo analysis.
"""

import streamlit as st
from datetime import date
import os
import database
import ai_advisor


def show_advisor_page():
    """Display the AI advisor chat interface."""

    st.markdown("""
    <h1 style="margin-bottom: 0.25rem;">🤖 AI Advisor</h1>
    <p style="color: #6B6B6B; margin-bottom: 2rem;">Your personal skincare consultant</p>
    """, unsafe_allow_html=True)

    # ===== Quick Actions Row =====
    col1, col2, col3, col4 = st.columns(4)

    with col1:
        if st.button("📸 Analyze Photo", use_container_width=True):
            st.session_state.advisor_mode = "analyze"

    with col2:
        if st.button("💬 Ask Question", use_container_width=True):
            st.session_state.advisor_mode = "chat"

    with col3:
        if st.button("📋 Get Report", use_container_width=True):
            st.session_state.advisor_mode = "report"

    with col4:
        if st.button("🧴 Product Advice", use_container_width=True):
            st.session_state.advisor_mode = "product"

    # Initialize mode
    if "advisor_mode" not in st.session_state:
        st.session_state.advisor_mode = "chat"

    st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)

    # ===== Mode-specific Content =====
    if st.session_state.advisor_mode == "analyze":
        show_photo_analysis()
    elif st.session_state.advisor_mode == "report":
        show_skin_report()
    elif st.session_state.advisor_mode == "product":
        show_product_advice()
    else:
        show_chat_interface()


def show_chat_interface():
    """Display the main chat interface."""

    st.markdown("""
    <div class="lumina-card">
        <h3 style="margin-top: 0;">💬 Skincare Chat</h3>
        <p style="color: #6B6B6B;">Ask me anything about skincare, ingredients, or your skin concerns</p>
    </div>
    """, unsafe_allow_html=True)

    # Initialize chat history
    if "chat_history" not in st.session_state:
        st.session_state.chat_history = []

    # Display chat history
    for message in st.session_state.chat_history:
        if message["role"] == "user":
            with st.chat_message("user"):
                st.write(message["content"])
        else:
            with st.chat_message("assistant", avatar="✨"):
                st.markdown(message["content"])

    # Chat input
    if prompt := st.chat_input("Ask about skincare..."):
        # Add user message
        st.session_state.chat_history.append({"role": "user", "content": prompt})

        with st.chat_message("user"):
            st.write(prompt)

        # Generate response
        with st.chat_message("assistant", avatar="✨"):
            with st.spinner("Thinking..."):
                # Build context from recent logs
                logs_df = database.get_logs(days=7)
                context = ""
                if not logs_df.empty:
                    avg_redness = logs_df['redness_score'].mean()
                    avg_acne = logs_df['acne_count'].mean()
                    context = f"\n\nUser's recent skin data: Average redness {avg_redness:.1f}/10, Average acne count {avg_acne:.1f}"

                response = ai_advisor.chat_with_ai(prompt + context)
                st.markdown(response)
                st.session_state.chat_history.append({"role": "assistant", "content": response})

    # Quick prompts
    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

    st.markdown("""
    <p style="color: #9B9B9B; font-size: 0.875rem; margin-bottom: 0.75rem;">Suggested questions:</p>
    """, unsafe_allow_html=True)

    col1, col2 = st.columns(2)

    quick_prompts = [
        "What causes skin redness?",
        "Best ingredients for acne?",
        "How to build a routine?",
        "Niacinamide vs Vitamin C?"
    ]

    for i, prompt in enumerate(quick_prompts):
        with [col1, col2][i % 2]:
            if st.button(prompt, key=f"quick_{i}", use_container_width=True):
                st.session_state.chat_history.append({"role": "user", "content": prompt})
                st.rerun()

    # Clear chat button
    if st.session_state.chat_history:
        st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)
        if st.button("🗑️ Clear Chat", use_container_width=True):
            st.session_state.chat_history = []
            st.rerun()


def show_photo_analysis():
    """Photo upload and AI analysis interface."""

    st.markdown("""
    <div class="lumina-card">
        <h3 style="margin-top: 0;">📸 Photo Analysis</h3>
        <p style="color: #6B6B6B;">Upload a photo for AI-powered skin analysis</p>
    </div>
    """, unsafe_allow_html=True)

    uploaded_file = st.file_uploader(
        "Upload your skin photo",
        type=['jpg', 'png', 'jpeg', 'heic'],
        label_visibility="collapsed"
    )

    if uploaded_file:
        col1, col2 = st.columns([1, 1])

        with col1:
            st.image(uploaded_file, caption="Your Photo", use_column_width=True)

        with col2:
            if st.button("✨ Analyze", type="primary", use_container_width=True):
                with st.spinner("Analyzing your skin..."):
                    # Save temporarily
                    temp_path = f"images/temp_analysis_{uploaded_file.name}"
                    os.makedirs("images", exist_ok=True)
                    with open(temp_path, "wb") as f:
                        f.write(uploaded_file.getbuffer())

                    # Get analysis
                    result = ai_advisor.extract_skin_metrics(temp_path)

                    if result:
                        st.markdown("""
                        <div class="lumina-card" style="margin-top: 1rem;">
                            <div class="lumina-card-header">Analysis Results</div>
                        </div>
                        """, unsafe_allow_html=True)

                        # Display metrics
                        metric_cols = st.columns(3)

                        with metric_cols[0]:
                            st.metric("Redness", f"{result.get('redness', 'N/A')}/10")

                        with metric_cols[1]:
                            st.metric("Acne Count", result.get('acne_count', 'N/A'))

                        with metric_cols[2]:
                            st.metric("Skin Health", f"{result.get('overall_score', 'N/A')}/10")

                        # Summary
                        if result.get('summary'):
                            st.markdown(f"""
                            <div class="lumina-card" style="margin-top: 1rem;">
                                <div class="lumina-card-header">AI Summary</div>
                                <p style="color: #2D2D2D;">{result.get('summary')}</p>
                            </div>
                            """, unsafe_allow_html=True)

                        # Recommendations
                        if result.get('recommendations'):
                            st.markdown("""
                            <div class="lumina-card" style="margin-top: 1rem;">
                                <div class="lumina-card-header">Recommendations</div>
                            </div>
                            """, unsafe_allow_html=True)
                            for rec in result.get('recommendations', []):
                                st.write(f"• {rec}")

                        # Cleanup
                        if os.path.exists(temp_path):
                            os.remove(temp_path)
                    else:
                        st.error("Unable to analyze the image. Please try again with a clearer photo.")


def show_skin_report():
    """Generate a comprehensive skin report based on logged data."""

    st.markdown("""
    <div class="lumina-card">
        <h3 style="margin-top: 0;">📋 Skin Health Report</h3>
        <p style="color: #6B6B6B;">AI-generated summary of your skin health journey</p>
    </div>
    """, unsafe_allow_html=True)

    # Time range selection
    report_period = st.selectbox(
        "Report Period",
        ["Last 7 Days", "Last 30 Days", "Last 90 Days"]
    )

    days_map = {"Last 7 Days": 7, "Last 30 Days": 30, "Last 90 Days": 90}
    days = days_map[report_period]

    if st.button("Generate Report", type="primary", use_container_width=True):
        logs_df = database.get_logs(days=days)

        if logs_df.empty:
            st.warning("No data available for the selected period.")
            return

        with st.spinner("Generating your personalized report..."):
            # Prepare data summary
            avg_redness = logs_df['redness_score'].mean()
            avg_acne = logs_df['acne_count'].mean()
            total_entries = len(logs_df)

            # Get trend
            if len(logs_df) > 1:
                first_half = logs_df.iloc[len(logs_df)//2:]
                second_half = logs_df.iloc[:len(logs_df)//2]
                redness_trend = second_half['redness_score'].mean() - first_half['redness_score'].mean()
            else:
                redness_trend = 0

            # Generate AI report
            prompt = f"""Generate a comprehensive skin health report based on this data:

**Period:** {report_period}
**Total Entries:** {total_entries}
**Average Redness:** {avg_redness:.1f}/10
**Average Acne Count:** {avg_acne:.1f}
**Redness Trend:** {'Improving' if redness_trend < 0 else 'Worsening' if redness_trend > 0 else 'Stable'} ({redness_trend:+.1f})

Please provide:
1. **Overall Assessment** - Brief summary of skin health status
2. **Key Observations** - Notable patterns or concerns
3. **Progress Analysis** - How things are trending
4. **Recommendations** - Actionable advice
5. **Focus Areas** - What to prioritize next

Use a professional but friendly tone."""

            report = ai_advisor.chat_with_ai(prompt)

            # Display report
            st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

            st.markdown(f"""
            <div class="lumina-card" style="background: linear-gradient(135deg, rgba(232,180,188,0.1) 0%, rgba(201,184,217,0.1) 100%);">
                <h3 style="margin-top: 0;">Your Skin Report</h3>
                <p style="color: #9B9B9B; font-size: 0.875rem;">{report_period} • Generated {date.today().strftime('%B %d, %Y')}</p>
            </div>
            """, unsafe_allow_html=True)

            st.markdown(report)

            # Quick stats
            st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

            col1, col2, col3 = st.columns(3)

            with col1:
                st.markdown(f"""
                <div class="lumina-card" style="text-align: center;">
                    <div class="lumina-card-header">Avg Redness</div>
                    <div class="lumina-card-value">{avg_redness:.1f}</div>
                </div>
                """, unsafe_allow_html=True)

            with col2:
                st.markdown(f"""
                <div class="lumina-card" style="text-align: center;">
                    <div class="lumina-card-header">Avg Acne</div>
                    <div class="lumina-card-value">{avg_acne:.1f}</div>
                </div>
                """, unsafe_allow_html=True)

            with col3:
                trend_icon = "📈" if redness_trend > 0 else "📉" if redness_trend < 0 else "➡️"
                st.markdown(f"""
                <div class="lumina-card" style="text-align: center;">
                    <div class="lumina-card-header">Trend</div>
                    <div class="lumina-card-value">{trend_icon}</div>
                </div>
                """, unsafe_allow_html=True)


def show_product_advice():
    """Get AI advice on specific products or ingredients."""

    st.markdown("""
    <div class="lumina-card">
        <h3 style="margin-top: 0;">🧴 Product Advice</h3>
        <p style="color: #6B6B6B;">Get AI insights on products and ingredients</p>
    </div>
    """, unsafe_allow_html=True)

    advice_type = st.radio(
        "What would you like advice on?",
        ["Ingredient Analysis", "Product Review", "Routine Check"],
        horizontal=True
    )

    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

    if advice_type == "Ingredient Analysis":
        ingredients = st.text_area(
            "Paste ingredient list",
            placeholder="Water, Glycerin, Niacinamide, Hyaluronic Acid...",
            height=150
        )

        if st.button("Analyze Ingredients", type="primary", use_container_width=True):
            if not ingredients:
                st.warning("Please paste an ingredient list")
            else:
                with st.spinner("Analyzing ingredients..."):
                    prompt = f"""Analyze this ingredient list for a skincare product:

{ingredients}

Please provide:
1. **Key Active Ingredients** - What's good in this formula
2. **Potential Irritants** - Any concerning ingredients
3. **Skin Types** - Who this is best for
4. **Compatibility** - What to avoid using with this
5. **Overall Rating** - Score out of 10 with brief explanation"""

                    analysis = ai_advisor.chat_with_ai(prompt)
                    st.markdown(analysis)

    elif advice_type == "Product Review":
        product_name = st.text_input("Product Name", placeholder="e.g., CeraVe Moisturizing Cream")

        if st.button("Get Review", type="primary", use_container_width=True):
            if not product_name:
                st.warning("Please enter a product name")
            else:
                with st.spinner("Researching product..."):
                    prompt = f"""Provide a skincare expert review of: {product_name}

Include:
1. **What it does** - Key benefits and claims
2. **Key Ingredients** - Notable active ingredients
3. **Best for** - Skin types and concerns
4. **How to use** - Application tips
5. **Pros & Cons** - Honest assessment
6. **Verdict** - Would you recommend it?"""

                    review = ai_advisor.chat_with_ai(prompt)
                    st.markdown(review)

    else:  # Routine Check
        st.markdown("""
        <p style="color: #6B6B6B; font-size: 0.875rem; margin-bottom: 1rem;">
            Enter your current routine and I'll check for any issues or improvements
        </p>
        """, unsafe_allow_html=True)

        morning_routine = st.text_area(
            "Morning Routine",
            placeholder="1. Cleanser\n2. Vitamin C Serum\n3. Moisturizer\n4. Sunscreen",
            height=100
        )

        evening_routine = st.text_area(
            "Evening Routine",
            placeholder="1. Oil Cleanser\n2. Water Cleanser\n3. Retinol\n4. Moisturizer",
            height=100
        )

        if st.button("Check Routine", type="primary", use_container_width=True):
            if not morning_routine and not evening_routine:
                st.warning("Please enter at least one routine")
            else:
                with st.spinner("Analyzing your routine..."):
                    prompt = f"""Review this skincare routine:

**Morning:**
{morning_routine or "Not provided"}

**Evening:**
{evening_routine or "Not provided"}

Please check:
1. **Order** - Are products in the right order?
2. **Conflicts** - Any ingredient conflicts?
3. **Missing Steps** - What's missing?
4. **Improvements** - Specific suggestions
5. **Rating** - Score out of 10"""

                    check = ai_advisor.chat_with_ai(prompt)
                    st.markdown(check)
