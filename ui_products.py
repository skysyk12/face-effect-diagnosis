"""
Lumina Products Page - Skincare Product Management

Track your products, view ingredients, and manage your skincare arsenal.
"""

import streamlit as st
from datetime import date, datetime
import database


def show_products_page():
    """Display the products management page."""

    st.markdown("""
    <h1 style="margin-bottom: 0.25rem;">🧴 My Products</h1>
    <p style="color: #6B6B6B; margin-bottom: 2rem;">Manage your skincare arsenal</p>
    """, unsafe_allow_html=True)

    # ===== Stats Row =====
    products = database.get_products()
    active_products = [p for p in products if p.get('is_active', True)]

    col1, col2, col3, col4 = st.columns(4)

    with col1:
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Total Products</div>
            <div class="lumina-card-value">{len(products)}</div>
        </div>
        """, unsafe_allow_html=True)

    with col2:
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Active</div>
            <div class="lumina-card-value">{len(active_products)}</div>
        </div>
        """, unsafe_allow_html=True)

    with col3:
        # Count by category
        categories = {}
        for p in active_products:
            cat = p.get('category', 'Other')
            categories[cat] = categories.get(cat, 0) + 1
        top_cat = max(categories.keys(), key=lambda k: categories[k]) if categories else "None"
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">Top Category</div>
            <div class="lumina-card-value" style="font-size: 1.5rem;">{top_cat}</div>
        </div>
        """, unsafe_allow_html=True)

    with col4:
        # Products added this month
        this_month = sum(1 for p in products
                        if p.get('date_started') and
                        p['date_started'].month == date.today().month)
        st.markdown(f"""
        <div class="lumina-card">
            <div class="lumina-card-header">This Month</div>
            <div class="lumina-card-value">{this_month}</div>
            <div class="lumina-card-subtitle">new products</div>
        </div>
        """, unsafe_allow_html=True)

    st.markdown("<div style='height: 2rem;'></div>", unsafe_allow_html=True)

    # ===== Tabs for View/Add =====
    tab1, tab2 = st.tabs(["📦 My Products", "➕ Add New"])

    with tab1:
        show_products_list(products)

    with tab2:
        show_add_product_form()


def show_products_list(products):
    """Display list of products with filters."""

    # Filter controls
    col1, col2, col3 = st.columns([1, 1, 2])

    with col1:
        filter_status = st.selectbox(
            "Status",
            ["All", "Active", "Inactive"],
            key="product_status_filter"
        )

    with col2:
        categories = ["All"] + list(set(p.get('category', 'Other') for p in products))
        filter_category = st.selectbox(
            "Category",
            categories,
            key="product_category_filter"
        )

    with col3:
        search = st.text_input("Search", placeholder="Search products...", key="product_search")

    # Apply filters
    filtered = products

    if filter_status == "Active":
        filtered = [p for p in filtered if p.get('is_active', True)]
    elif filter_status == "Inactive":
        filtered = [p for p in filtered if not p.get('is_active', True)]

    if filter_category != "All":
        filtered = [p for p in filtered if p.get('category') == filter_category]

    if search:
        search_lower = search.lower()
        filtered = [p for p in filtered if
                   search_lower in p.get('name', '').lower() or
                   search_lower in p.get('brand', '').lower()]

    st.markdown("<div style='height: 1rem;'></div>", unsafe_allow_html=True)

    if not filtered:
        st.markdown("""
        <div class="lumina-card" style="text-align: center; padding: 3rem;">
            <div style="font-size: 3rem; margin-bottom: 1rem;">🧴</div>
            <h3>No Products Found</h3>
            <p style="color: #6B6B6B;">Add your first product to start tracking!</p>
        </div>
        """, unsafe_allow_html=True)
        return

    # Display products in grid
    cols = st.columns(3)

    for i, product in enumerate(filtered):
        with cols[i % 3]:
            status_color = "#90EE90" if product.get('is_active', True) else "#9B9B9B"
            status_text = "Active" if product.get('is_active', True) else "Inactive"

            # Category emoji mapping
            cat_emoji = {
                "Cleanser": "🧼",
                "Toner": "💧",
                "Serum": "✨",
                "Moisturizer": "🧴",
                "Sunscreen": "☀️",
                "Treatment": "💊",
                "Mask": "🎭",
                "Eye Cream": "👁️",
                "Exfoliant": "🌟",
                "Other": "📦"
            }.get(product.get('category', 'Other'), "📦")

            st.markdown(f"""
            <div class="lumina-card" style="margin-bottom: 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: start;">
                    <div style="font-size: 2rem;">{cat_emoji}</div>
                    <span style="font-size: 0.75rem; background: {status_color}20; color: {status_color};
                           padding: 0.25rem 0.75rem; border-radius: 999px;">{status_text}</span>
                </div>
                <h3 style="margin: 0.75rem 0 0.25rem 0; font-size: 1.125rem;">{product.get('name', 'Unknown')}</h3>
                <p style="color: #9B9B9B; margin: 0; font-size: 0.875rem;">{product.get('brand', 'Unknown Brand')}</p>
                <p style="color: #6B6B6B; margin-top: 0.5rem; font-size: 0.8125rem;">
                    {product.get('category', 'Other')}
                </p>
            </div>
            """, unsafe_allow_html=True)

            # Action buttons
            col_a, col_b = st.columns(2)
            with col_a:
                if st.button("Edit", key=f"edit_{product.get('id', i)}", use_container_width=True):
                    st.session_state.editing_product = product
            with col_b:
                new_status = not product.get('is_active', True)
                btn_text = "Deactivate" if product.get('is_active', True) else "Activate"
                if st.button(btn_text, key=f"toggle_{product.get('id', i)}", use_container_width=True):
                    database.update_product_status(product['id'], new_status)
                    st.rerun()


def show_add_product_form():
    """Form to add a new product."""

    st.markdown("""
    <div class="lumina-card">
        <h3 style="margin-top: 0;">Add New Product</h3>
        <p style="color: #6B6B6B;">Track a new skincare product in your collection</p>
    </div>
    """, unsafe_allow_html=True)

    with st.form("add_product_form"):
        col1, col2 = st.columns(2)

        with col1:
            name = st.text_input("Product Name *", placeholder="e.g., Vitamin C Serum")
            brand = st.text_input("Brand", placeholder="e.g., The Ordinary")

            category = st.selectbox(
                "Category *",
                ["Cleanser", "Toner", "Serum", "Moisturizer", "Sunscreen",
                 "Treatment", "Mask", "Eye Cream", "Exfoliant", "Other"]
            )

        with col2:
            date_started = st.date_input("Date Started", value=date.today())
            is_active = st.checkbox("Currently Using", value=True)

            # Price tracking (optional)
            price = st.number_input("Price ($)", min_value=0.0, step=0.01, format="%.2f")

        # Ingredients (optional)
        ingredients = st.text_area(
            "Ingredients (optional)",
            placeholder="Paste the ingredient list here for future analysis...",
            height=100
        )

        notes = st.text_area(
            "Notes",
            placeholder="Any observations or reasons for using this product...",
            height=80
        )

        submitted = st.form_submit_button("Add Product", type="primary", use_container_width=True)

        if submitted:
            if not name:
                st.error("Please enter a product name")
            else:
                database.add_product(
                    name=name,
                    brand=brand,
                    category=category,
                    date_started=date_started,
                    is_active=is_active,
                    ingredients=ingredients,
                    notes=notes,
                    price=price
                )
                st.success(f"Added {name} to your products!")
                st.rerun()


def show_product_detail(product_id):
    """Show detailed view of a single product."""
    product = database.get_product_by_id(product_id)

    if not product:
        st.error("Product not found")
        return

    st.markdown(f"""
    <div class="lumina-card">
        <h2 style="margin-top: 0;">{product.get('name')}</h2>
        <p style="color: #9B9B9B;">{product.get('brand', 'Unknown Brand')}</p>
    </div>
    """, unsafe_allow_html=True)

    # Product details
    col1, col2 = st.columns(2)

    with col1:
        st.markdown("""
        <div class="lumina-card">
            <div class="lumina-card-header">Details</div>
        </div>
        """, unsafe_allow_html=True)

        st.write(f"**Category:** {product.get('category')}")
        st.write(f"**Started:** {product.get('date_started')}")
        st.write(f"**Status:** {'Active' if product.get('is_active') else 'Inactive'}")

        if product.get('price'):
            st.write(f"**Price:** ${product.get('price'):.2f}")

    with col2:
        if product.get('ingredients'):
            st.markdown("""
            <div class="lumina-card">
                <div class="lumina-card-header">Ingredients</div>
            </div>
            """, unsafe_allow_html=True)
            st.text(product.get('ingredients'))

    if product.get('notes'):
        st.markdown("""
        <div class="lumina-card">
            <div class="lumina-card-header">Notes</div>
        </div>
        """, unsafe_allow_html=True)
        st.write(product.get('notes'))
