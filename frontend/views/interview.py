"""Interview preparation hub: curated questions, practice topics and free official resources."""
from __future__ import annotations

import streamlit as st

from components import ui

TECH = {
    "Data Structures & Algorithms": [
        "Explain the difference between an array and a linked list. When would you use each?",
        "How does a hash map work, and what is a collision?",
        "Reverse a linked list iteratively and recursively.",
        "Find the first non-repeating character in a string.",
        "Explain BFS vs DFS and give a use case for each.",
        "What is the time complexity of binary search and why?",
    ],
    "Object-Oriented Programming": [
        "What are the four pillars of OOP? Give an example of each.",
        "Difference between an abstract class and an interface.",
        "What is method overloading vs overriding?",
        "Explain SOLID principles briefly.",
    ],
    "Databases & SQL": [
        "What is normalization? Explain 1NF, 2NF and 3NF.",
        "Difference between INNER JOIN, LEFT JOIN and FULL OUTER JOIN.",
        "Write a query to find the second highest salary.",
        "What is an index and when can it hurt performance?",
        "Explain ACID properties of transactions.",
    ],
    "Operating Systems & Networks": [
        "Process vs thread. What is a context switch?",
        "What is a deadlock and how can it be prevented?",
        "What happens when you type a URL into the browser?",
        "TCP vs UDP - differences and use cases.",
    ],
    "Web & System Design": [
        "Explain REST and the meaning of common HTTP status codes.",
        "How would you design a URL shortener?",
        "What is caching and where would you add it in a web app?",
        "Explain horizontal vs vertical scaling.",
    ],
    "Machine Learning": [
        "Explain bias-variance tradeoff.",
        "Difference between supervised, unsupervised and reinforcement learning.",
        "How do you handle an imbalanced dataset?",
        "What is overfitting and how do you prevent it?",
    ],
}
HR = [
    ("Tell me about yourself.", "Use a 60-second present-past-future structure tied to the role."),
    ("Why do you want to join our company?", "Mention the product, mission and how your skills fit - research first."),
    ("What are your strengths and weaknesses?", "Pick a real weakness and show what you are doing to improve it."),
    ("Describe a challenge you faced in a project.", "Answer with STAR: Situation, Task, Action, Result."),
    ("Where do you see yourself in five years?", "Show ambition aligned with growth in the role."),
    ("Tell me about a time you worked in a team.", "Highlight collaboration, conflict resolution and your contribution."),
    ("Do you have any questions for us?", "Always ask 2-3 thoughtful questions about the team and work."),
]
RESOURCES = [
    ("Tech Interview Handbook", "https://www.techinterviewhandbook.org/", "Free guide to coding interviews and resumes"),
    ("NeetCode roadmap", "https://neetcode.io/roadmap", "Structured DSA practice path"),
    ("LeetCode", "https://leetcode.com/problemset/", "Coding practice problems"),
    ("roadmap.sh", "https://roadmap.sh/", "Community career roadmaps for developers"),
    ("System Design Primer", "https://github.com/donnemartin/system-design-primer", "Open-source system design guide"),
    ("Google Tech Dev Guide", "https://techdevguide.withgoogle.com/", "Official learning paths from Google"),
]


def render():
    ui.section("Interview preparation", "Practice the questions recruiters actually ask, then apply with confidence.",
               "Interview prep")
    tab1, tab2, tab3, tab4 = st.tabs(["Technical", "HR & behavioral", "Practice plan", "Resources"])
    with tab1:
        topic = st.radio("Topic", list(TECH), key="ip_topic", horizontal=True, label_visibility="collapsed")
        for i, q in enumerate(TECH.get(topic or list(TECH)[0], []), 1):
            with st.container(border=True):
                st.markdown(f"**Q{i}.** {q}")
                st.checkbox("I can answer this confidently", key=f"ip_{topic}_{i}")
        done = sum(1 for k, v in st.session_state.items() if str(k).startswith(f"ip_{topic}_") and v)
        st.caption(f"{done} of {len(TECH.get(topic, []))} questions marked ready in this session")
    with tab2:
        for q, tip in HR:
            with st.expander(q):
                st.markdown(f"**How to answer:** {tip}")
    with tab3:
        plan = [("Week 1", "Arrays, strings, hashing - 3 problems a day; prepare your 60-second intro."),
                ("Week 2", "Linked lists, stacks, queues, recursion; write 3 STAR stories."),
                ("Week 3", "Trees, graphs, DP basics; revise DBMS, OS and networks fundamentals."),
                ("Week 4", "Mock interviews, project deep-dives and company research before each application.")]
        cols = st.columns(4)
        for col, (w, t) in zip(cols, plan):
            col.markdown(f'<div class="pb-feature"><div class="num">{ui.icon("event_note")}</div><h4>{w}</h4><p>{t}</p></div>',
                         unsafe_allow_html=True)
    with tab4:
        cols = st.columns(3)
        for i, (name, url, desc) in enumerate(RESOURCES):
            with cols[i % 3]:
                with st.container(border=True):
                    st.markdown(f"**{name}**")
                    st.caption(desc)
                    st.link_button("Open resource", url, width="stretch", icon=":material/open_in_new:")
