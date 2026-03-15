"""
Lumina Routine Page - AI-Powered Skincare Routine Management

Build and optimize your morning and evening skincare routines with AI assistance.
"""

import streamlit as st
from datetime import date, time
import database
import ai_advisor


def show_routine_page():
    """Display the routine management page."""

    st.markdown("""
    <h1 style="margin-bottom: 0.25rem;">💆 My Routine</h1>
    <p style="color: #6B6B6B; margin-bottom: 2rem;">Build your perfect skincare ritual</p>
    """, unsafe_allow_html=True)

    # ===== Time-based greeting and routine suggestion =====
    current_hour = date.today().hour if hasattr(date.today(), 'hour') else 12
    # Use a simple check since date doesn't have hour
    import datetime as dt
    current_hour = dt.datetime.now().hour

    if current_hour < 12:
        routine_type = "morning"
        greeting = "Good Morning ☀️"
        routine_emoji = "🌅"
    else:
        routine_type = "evening"
        greeting = "Good Evening 🌙"
        routine_emoji = "🌃"

    # ===== Current Routine Card =====
    st.markdown(f"""
    <div class="lumina-card" style="background: linear-gradient(135deg, rgba(232,180,188,0.2) 0%, rgba(201,184,217,0.2) 100%);">
        <h3 style="margin-top: 0;">{greeting}</h3>
        <p style="color: #6B6B6B;">Ready for your {routine_type} routine?</p>
    </div>
    """, unsafe_allow_html=True)

    st.markdown("<div style='height: 1.5rem;'></div>", unsafe_allow_html=True)

    # ===== Tabs =====
    tab1, tab2, tab3 = st.tabs(["🌅 Morning", "🌃 Evening", "✨ AI Suggestions"])

    with tab1:
        show_routine_editor("morning")

    with tab2:
        show_routine_editor("evening")

    with tab3:
        show_ai_suggestions()


def show_routine_editor(routine_type: str):
    """Display routine editor for morning or evening."""

    routine = database.get_routine(routine_type)
    products = database.get_products(active_only=True)

    st.markdown(f"""
    <div class="lumina-card">
        <div class="lumina-card-header">{routine_type.title()} Routine</div>
    </div>
    """, unsafe_allow_html=True)

    if not routine or not routine.get('steps'):
        st.info(f"No {routine_type} routine set up yet. Add steps below!")
        steps = []
    else:
        steps = routine.get('steps', [])

    # Display current steps
    if steps:
        st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

        for i, step in enumerate(steps):
            col1, col2, col3 = st.columns([0.5, 3, 1])

            with col1:
                st.markdown(f"""
                <div style="width: 32px; height: 32px; background: linear-gradient(135deg, #E8B4BC, #C9B8D9);
                     border-radius: 50%; display: flex; align-items: center; justify-content: center;
                     color: white; font-weight: 600; font-size: 0.875rem; margin-top: 0.5rem;">
                    {i + 1}
                </div>
                """, unsafe_allow_html=True)

            with col2:
                st.markdown(f"""
                <div class="lumina-card" style="padding: 1rem; margin-bottom: 0.5rem;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <strong>{step.get('product_name', 'Unknown Product')}</strong>
                            <p style="color: #9B9B9B; font-size: 0.875rem; margin: 0.25rem 0 0 0;">
                                {step.get('category', '')}
                            </p>
                        </div>
                    </div>
                    {f"<p style='color: #6B6B6B; font-size: 0.8125rem; margin-top: 0.5rem;'>{step.get('notes', '')}</p>" if step.get('notes') else ""}
                </div>
                """, unsafe_allow_html=True)

            with col3:
                if st.button("🗑️", key=f"remove_{routine_type}_{i}"):
                    database.remove_routine_step(routine_type, i)
                    st.rerun()

    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

    # Add new step form
    with st.expander("➕ Add Step", expanded=not bool(steps)):
        show_add_step_form(routine_type, products, len(steps))

    # Log routine completion
    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

    if steps:
        if st.button(f"✅ Log {routine_type.title()} Routine Complete", type="primary", use_container_width=True):
            database.log_routine_completion(routine_type, date.today())
            st.success(f"{routine_type.title()} routine logged for today!")
            st.balloons()


def show_add_step_form(routine_type: str, products: list, current_step_count: int):
    """Form to add a new step to the routine."""

    with st.form(f"add_step_{routine_type}"):
        col1, col2 = st.columns(2)

        with col1:
            # Option to select from existing products or add custom
            use_existing = st.checkbox("Use existing product", value=True)

            if use_existing and products:
                product_options = {f"{p['name']} ({p['brand']})": p for p in products}
                selected = st.selectbox("Select Product", list(product_options.keys()))
                product = product_options.get(selected, {})
                product_name = product.get('name', '')
                category = product.get('category', 'Other')
            else:
                product_name = st.text_input("Product Name")
                category = st.selectbox(
                    "Category",
                    ["Cleanser", "Toner", "Serum", "Moisturizer", "Sunscreen",
                     "Treatment", "Mask", "Eye Cream", "Exfoliant", "Other"]
                )

        with col2:
            order = st.number_input("Step Order", min_value=1, value=current_step_count + 1)
            notes = st.text_input("Notes (optional)", placeholder="e.g., Wait 1 minute before next step")

        submitted = st.form_submit_button("Add Step", use_container_width=True)

        if submitted:
            if not product_name:
                st.error("Please enter a product name or select an existing product")
            else:
                database.add_routine_step(
                    routine_type=routine_type,
                    product_name=product_name,
                    category=category,
                    order=order,
                    notes=notes
                )
                st.success(f"Added {product_name} to {routine_type} routine!")
                st.rerun()


def show_ai_suggestions():
    """AI-powered routine suggestions based on skin analysis."""

    st.markdown("""
    <div class="lumina-card">
        <h3 style="margin-top: 0;">✨ AI Routine Advisor</h3>
        <p style="color: #6B6B6B;">Get personalized routine suggestions based on your skin concerns</p>
    </div>
    """, unsafe_allow_html=True)

    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

    # Skin concerns selection
    col1, col2 = st.columns(2)

    with col1:
        skin_type = st.selectbox(
            "Skin Type",
            ["Normal", "Dry", "Oily", "Combination", "Sensitive"]
        )

    with col2:
        concerns = st.multiselect(
            "Primary Concerns",
            ["Acne", "Redness", "Dryness", "Oiliness", "Aging", "Hyperpigmentation",
             "Texture", "Large Pores", "Dullness", "Sensitivity"]
        )

    # Additional context
    current_products = st.text_area(
        "Current Products (optional)",
        placeholder="List any products you're currently using...",
        height=80
    )

    budget = st.select_slider(
        "Budget",
        options=["Budget-Friendly", "Moderate", "Premium", "Luxury"]
    )

    if st.button("✨ Get AI Suggestions", type="primary", use_container_width=True):
        if not concerns:
            st.warning("Please select at least one skin concern")
        else:
            with st.spinner("Analyzing your skin needs..."):
                suggestion = get_ai_routine_suggestion(skin_type, concerns, current_products, budget)

                if suggestion:
                    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

                    st.markdown("""
                    <div class="lumina-card" style="background: linear-gradient(135deg, rgba(232,180,188,0.1) 0%, rgba(201,184,217,0.1) 100%);">
                        <h3 style="margin-top: 0;">🎯 Personalized Recommendations</h3>
                    </div>
                    """, unsafe_allow_html=True)

                    st.markdown(suggestion)

    # ===== Routine Streaks =====
    st.markdown("<div style='height: 2rem;'></div>", unsafe_allow_html=True)

    st.markdown("""
    <h3 style="margin-bottom: 1rem;">📊 Routine Consistency</h3>
    """, unsafe_allow_html=True)

    col1, col2 = st.columns(2)

    with col1:
        morning_streak = database.get_routine_streak("morning")
        st.markdown(f"""
        <div class="lumina-card" style="text-align: center;">
            <div style="font-size: 2.5rem;">🌅</div>
            <div class="lumina-card-value">{morning_streak}</div>
            <div class="lumina-card-subtitle">Morning Streak</div>
        </div>
        """, unsafe_allow_html=True)

    with col2:
        evening_streak = database.get_routine_streak("evening")
        st.markdown(f"""
        <div class="lumina-card" style="text-align: center;">
            <div style="font-size: 2.5rem;">🌃</div>
            <div class="lumina-card-value">{evening_streak}</div>
            <div class="lumina-card-subtitle">Evening Streak</div>
        </div>
        """, unsafe_allow_html=True)


def get_ai_routine_suggestion(skin_type: str, concerns: list, current_products: str, budget: str) -> str:
    """Get AI-powered routine suggestions."""

    prompt = f"""As a skincare expert, provide a personalized routine recommendation.

**Client Profile:**
- Skin Type: {skin_type}
- Primary Concerns: {', '.join(concerns)}
- Budget Level: {budget}
{f"- Current Products: {current_products}" if current_products else ""}

**Please provide:**

1. **Morning Routine** (step-by-step with product type suggestions)
2. **Evening Routine** (step-by-step with product type suggestions)
3. **Key Ingredients to Look For** based on their concerns
4. **Ingredients to Avoid**
5. **Pro Tips** for their specific skin type

Format your response with clear headers and bullet points. Be specific about product types but recommend ingredient categories rather than specific brands."""

    try:
        response = ai_advisor.chat_with_ai(prompt)
        return response
    except Exception as e:
        return f"Unable to generate suggestions. Error: {str(e)}"
