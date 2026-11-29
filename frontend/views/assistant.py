from __future__ import annotations

import streamlit as st

from ai_engine import assistant
from components import ui
from config import settings
from frontend import state

SUGGESTIONS = [
    "Which internships fit my skills best?",
    "Find hackathons closing in the next month",
    "What scholarships am I eligible for?",
    "Which courses should I take to reach my career goal?",
]


def _ask(question: str):
    question = assistant.sanitize_question(question)
    if not question:
        return
    ss = st.session_state
    student = state.current_student()
    cache_key = f"{student['STUDENT_ID']}|{question.lower()}"
    use_cortex = ss.ai_calls < settings.CORTEX_MAX_CALLS_PER_SESSION
    if cache_key in ss.ai_cache:
        result = ss.ai_cache[cache_key]
    else:
        with st.spinner("PathBridge AI is analyzing opportunity records..."):
            result = assistant.answer(question, student, state.opportunities(), state.get_store(), use_cortex=use_cortex)
        if result["engine"].startswith("cortex"):
            ss.ai_calls += 1
        ss.ai_cache[cache_key] = result
    ss.chat.append({"role": "user", "content": question})
    ss.chat.append({"role": "assistant", "content": result["text"], "engine": result["engine"],
                    "cited": result["cited"] or [r["OPPORTUNITY_ID"] for r in result["records"][:3]]})


def _suggest(q: str):
    st.session_state.ai_pending = q


def render():
    ss = st.session_state
    ui.section("Career Assistant",
               "Ask in plain language about opportunities, eligibility and next steps. Answers are based on real "
               "PathBridge listings.", "Assistant")
    if ss.ai_calls >= settings.CORTEX_MAX_CALLS_PER_SESSION:
        st.caption("You've reached this session's limit for detailed answers - quick answers are still available.")

    cols = st.columns(len(SUGGESTIONS))
    for col, q in zip(cols, SUGGESTIONS):
        col.button(q, key=f"sg_{q}", on_click=_suggest, args=(q,), width="stretch")

    pending = ss.pop("ai_pending", None)
    typed = st.chat_input("Ask about internships, scholarships, skills to learn ...")
    question = typed or pending
    if question:
        _ask(question)

    if not ss.chat:
        with st.container(border=True):
            st.markdown("**Hi! I'm the PathBridge Career Assistant.** I compare your profile with open listings and explain "
                        "what fits, what you're eligible for, and what to do next. Pick a suggestion or type a question.")
    for i, m in enumerate(ss.chat):
        with st.chat_message(m["role"], avatar=":material/person:" if m["role"] == "user" else ":material/forum:"):
            st.markdown(m["content"])
            if m["role"] == "assistant":
                st.caption("Suggestions are based on PathBridge listings - confirm details on the official site.")
                cited = [state.opp_by_id(c) for c in m.get("cited", [])]
                cited = [c for c in cited if c]
                if cited:
                    bcols = st.columns(min(3, len(cited)))
                    for j, o in enumerate(cited[:3]):
                        bcols[j].button(f"Open: {o['TITLE'][:40]}", key=f"ai_open_{i}_{j}", on_click=state.go,
                                        args=(None, o["OPPORTUNITY_ID"]), width="stretch")
    if ss.chat:
        st.button("Clear conversation", on_click=lambda: ss.update(chat=[]), icon=":material/delete_sweep:")
