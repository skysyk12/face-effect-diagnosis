import streamlit as st
import pandas as pd
import altair as alt
import database

def show_dashboard_page():
    st.header("Analytics Dashboard")
    
    # Fetch data
    df = database.get_logs(days=30)
    
    if df.empty:
        st.info("No data available yet. Start logging your skin health!")
        return
        
    # --- 1. Line Chart: Redness vs Sleep ---
    st.subheader("Redness vs. Sleep Over Time")
    
    # Create a base chart
    base = alt.Chart(df).encode(
        x=alt.X('date:T', axis=alt.Axis(format='%b %d', title='Date'))
    )
    
    # Redness Line
    redness_line = base.mark_line(color='red').encode(
        y=alt.Y('redness_score:Q', title='Redness Score', scale=alt.Scale(domain=[0, 10]))
    )
    
    # Sleep Line (on secondary axis conceptually, or just dual plot)
    # Altair dual axis is a bit verbose, let's just plot them or use different colors.
    # To make it clear, let's use two layers.
    
    sleep_line = base.mark_line(color='blue').encode(
        y=alt.Y('sleep_hours:Q', title='Sleep Hours')
    )
    
    # Combine
    chart = alt.layer(redness_line, sleep_line).resolve_scale(
        y='independent'
    ).properties(
        width=700,
        height=400,
        title="Redness (Red) vs Sleep Hours (Blue)"
    )
    
    st.altair_chart(chart, use_container_width=True)
    
    # --- 2. Trigger Heatmap / Correlation ---
    st.subheader("Trigger Analysis")
    st.markdown("Which factors correlate most with high redness?")
    
    # Process tags for correlation
    # Explode the list of tags into columns (One-Hot Encoding)
    
    if 'diet_tags' in df.columns:
        # Create a list of all unique tags
        all_tags = set()
        for tags in df['diet_tags']:
            if isinstance(tags, list):
                all_tags.update(tags)
        
        if not all_tags:
            st.info("No lifestyle tags recorded yet.")
        else:
            # Create columns for each tag
            tag_data = []
            for index, row in df.iterrows():
                row_tags = row['diet_tags'] if isinstance(row['diet_tags'], list) else []
                row_dict = {'redness_score': row['redness_score']}
                for tag in all_tags:
                    row_dict[tag] = 1 if tag in row_tags else 0
                tag_data.append(row_dict)
            
            tags_df = pd.DataFrame(tag_data)
            
            # Calculate correlation with redness_score
            if len(tags_df) > 1:
                corr = tags_df.corr()['redness_score'].drop('redness_score')
                
                # Convert to DataFrame for Altair
                corr_df = corr.reset_index()
                corr_df.columns = ['Factor', 'Correlation']
                
                # Bar Chart for Correlation
                corr_chart = alt.Chart(corr_df).mark_bar().encode(
                    x=alt.X('Correlation:Q', scale=alt.Scale(domain=[-1, 1])),
                    y=alt.Y('Factor:N', sort='-x'),
                    color=alt.Color('Correlation:Q', scale=alt.Scale(scheme='redblue', domain=[-1, 1], reverse=True))
                ).properties(
                    width=700,
                    height=400,
                    title="Correlation with Redness Score (Positive = Worse Skin)"
                )
                
                st.altair_chart(corr_chart, use_container_width=True)
                
                st.caption("Positive correlation (Red) means the factor tends to appear on days with higher redness.")
            else:
                st.info("Not enough data for correlation analysis.")
    
