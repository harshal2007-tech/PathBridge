"""Eligibility checker, saved opportunities, application tracker, roadmap and profile views."""
from __future__ import annotations

from datetime import date

import streamlit as st

from ai_engine import roadmap
from ai_engine.eligibility import check
from ai_engine.recommender import score
from components import ui
from config import settings
from database.seed_data import CATEGORIES, EDUCATION_LEVELS
from frontend import state


# ---------------- Eligibility ----------------
def eligibility():
    ui.section("Eligibility checker", "See instantly whether you qualify - and exactly what's missing.", "Eligibility assistant")
    student = state.current_student()
    opps = [o for o in state.opportunities() if o["DEADLINE"] >= date.today()]
    results = [(o, check(student, o)) for o in opps]
    n_ok = sum(1 for _, r in results if r["eligible"])
    c = st.columns(3)
    with c[0]:
        ui.stat("Eligible now", n_ok, f"of {len(opps)} open opportunities")
    with c[1]:
        ui.stat("Not yet eligible", len(opps) - n_ok, "see blockers below")
    with c[2]:
        ui.stat("Eligibility rate", f"{round(100 * n_ok / max(1, len(opps)))}%", "for your profile")
    st.write("")

    with st.container(border=True):
        st.markdown("#### Check a specific opportunity")
        labels = {o["OPPORTUNITY_ID"]: f"{o['TITLE']} - {o['CATEGORY']}" for o in opps}
        oid = st.selectbox("Opportunity", list(labels), format_func=labels.get, key="elig_pick")
        o = state.opp_by_id(oid)
        res = check(student, o)
        m = score(student, o)
        l, r = st.columns([1, 1.4])
        with l:
            if res["eligible"]:
                st.success(f"Eligible - {res['score']}% of checks passed")
            else:
                st.error(f"Not eligible yet - {res['score']}% of checks passed")
            st.metric("Profile match", f"{m['score']}%")
            b1, b2 = st.columns(2)
            b1.button("View details", on_click=state.go, args=("Discover", oid), width="stretch", type="primary")
            b2.button("Save", key="elig_save", on_click=state.toggle_save, args=(oid,), width="stretch")
        with r:
            for ch in res["checks"]:
                icon = ":material/check_circle:" if ch["passed"] else (":material/cancel:" if ch["hard"] else ":material/info:")
                kind = "required" if ch["hard"] else "advisory"
                st.markdown(f"{icon} **{ch['label']}** ({kind})  \n<span class='pb-meta'>{ui.e(ch['detail'])}</span>",
                            unsafe_allow_html=True)

    st.write("")
    st.markdown("#### All open opportunities")
    cat = st.selectbox("Filter category", ["All"] + CATEGORIES, key="elig_cat")
    rows = []
    for o, res in results:
        if cat != "All" and o["CATEGORY"] != cat:
            continue
        blockers = [ch["label"] for ch in res["checks"] if ch["hard"] and not ch["passed"]]
        rows.append({"Opportunity": o["TITLE"], "Category": o["CATEGORY"], "Deadline": o["DEADLINE"],
                     "Eligible": "Yes" if res["eligible"] else "No", "Checks passed": res["score"],
                     "Blockers": ", ".join(blockers) or "-"})
    st.dataframe(rows, hide_index=True, width="stretch",
                 column_config={"Checks passed": st.column_config.ProgressColumn("Checks passed", min_value=0,
                                                                                 max_value=100, format="%d%%")})


# ---------------- Saved ----------------
def saved():
    ids = state.saved_ids()
    ui.section("Saved opportunities", f"{len(ids)} opportunities on your shortlist.", "Shortlist")
    if not ids:
        with st.container(border=True):
            st.markdown("You haven't saved anything yet. Browse opportunities and click **Save** to build your shortlist.")
            st.button("Discover opportunities", type="primary", on_click=state.go, args=("Discover",))
        return
    student = state.current_student()
    items = []
    for oid in ids:
        o = state.opp_by_id(oid)
        if o:
            r = score(student, o)
            items.append({**o, "MATCH": r["score"], "REASONS": r["reasons"], "ELIGIBLE": r["eligible"]})
    items.sort(key=lambda o: o["DEADLINE"])
    ui.grid(items, "saved", cols=2)


# ---------------- Applications ----------------
def _update_app(app_id: str):
    ss = st.session_state
    state.get_store().update_application(app_id, ss.student_id, ss[f"st_{app_id}"], ss[f"nt_{app_id}"][:2000])
    state.invalidate()
    state.flash("Application updated")


def _delete_app(app_id: str):
    state.get_store().delete_application(app_id, st.session_state.student_id)
    state.invalidate()
    state.flash("Application removed")


def applications():
    apps = state.applications()
    ui.section("Application tracker", "Move each application through your pipeline. Changes are saved instantly.", "Pipeline")
    statuses = settings.APPLICATION_STATUSES
    c = st.columns(len(statuses))
    for col, s in zip(c, statuses):
        with col:
            ui.stat(s, sum(1 for a in apps if a["STATUS"] == s))
    st.write("")
    if not apps:
        with st.container(border=True):
            st.markdown("No applications tracked yet. Click **Track** on any opportunity to add it here.")
            st.button("Find opportunities", type="primary", on_click=state.go, args=("Discover",))
        return
    cols = st.columns(len(statuses))
    for col, status in zip(cols, statuses):
        with col:
            group = [a for a in apps if a["STATUS"] == status]
            st.markdown(f'<div class="pb-col-head"><span>{status}</span><span>{len(group)}</span></div>',
                        unsafe_allow_html=True)
            for a in group:
                o = state.opp_by_id(a["OPPORTUNITY_ID"]) or {"TITLE": a["OPPORTUNITY_ID"], "CATEGORY": "", "DEADLINE": None}
                aid = a["APPLICATION_ID"]
                with st.container(border=True):
                    st.markdown(f'<div class="pb-opp-title" style="font-size:.92rem">{ui.e(o["TITLE"])}</div>'
                                f'<div class="pb-chips">{ui.deadline_chip(o.get("DEADLINE"))}</div>', unsafe_allow_html=True)
                    with st.popover("Update", width="stretch"):
                        st.selectbox("Status", statuses, index=statuses.index(a["STATUS"]) if a["STATUS"] in statuses else 0,
                                     key=f"st_{aid}")
                        st.text_area("Notes", value=a.get("NOTES") or "", key=f"nt_{aid}", max_chars=2000)
                        st.button("Save changes", key=f"up_{aid}", on_click=_update_app, args=(aid,), type="primary",
                                  width="stretch")
                        st.button("Remove", key=f"rm_{aid}", on_click=_delete_app, args=(aid,), width="stretch")
                    if a.get("NOTES"):
                        st.caption(a["NOTES"][:120])


# ---------------- Roadmap ----------------
def roadmap_view():
    student = state.current_student()
    rm = roadmap.build(student, state.opportunities())
    ui.section("Your career roadmap", f"A personalized plan toward: {student.get('CAREER_GOAL') or 'your goal'}", "Roadmap")
    c = st.columns([1, 2])
    with c[0]:
        ui.stat("Career readiness", f"{rm['readiness']}%", "avg. match with top roles")
    with c[1]:
        with st.container(border=True):
            st.markdown("**Top skill gaps to close**")
            st.markdown('<div class="pb-chips">' + ("".join(ui.chip(s, "amber") for s in rm["skill_gaps"])
                        or ui.chip("No major gaps - great work!", "green")) + "</div>", unsafe_allow_html=True)
            st.caption("Derived from the required skills of your best-matching internships, jobs and hackathons.")
    st.write("")
    for pi, ph in enumerate(rm["phases"]):
        with st.container(border=True):
            st.markdown(f'<div class="pb-phase"><div class="pb-eyebrow">{ui.e(ph["window"])}</div>'
                        f'<div class="pb-section-title" style="font-size:1.25rem">{ui.e(ph["name"])}</div>'
                        f'<div class="pb-section-sub">{ui.e(ph["goal"])}</div></div>', unsafe_allow_html=True)
            l, r = st.columns([1, 2])
            with l:
                for a in ph["actions"]:
                    st.markdown(f":material/radio_button_unchecked: {a}")
            with r:
                for oi, o in enumerate(ph["opportunities"]):
                    cc = st.columns([3, 1])
                    cc[0].markdown(f"**{o['TITLE']}**  \n<span class='pb-meta'>{ui.e(o['CATEGORY'])} &middot; "
                                   f"due {o['DEADLINE']:%d %b %Y} &middot; {o['MATCH']}% match</span>", unsafe_allow_html=True)
                    cc[1].button("Open", key=f"rm_{pi}_{oi}", on_click=state.go, args=("Discover", o["OPPORTUNITY_ID"]),
                                 width="stretch")


# ---------------- Profile ----------------
def _csv(v: str) -> str:
    return ",".join(dict.fromkeys(x.strip()[:60] for x in str(v or "").split(",") if x.strip()))[:2000]


def profile():
    s = state.current_student()
    ui.section("Student profile", "Your profile powers recommendations, eligibility and the AI assistant.", "Profile")
    mode = st.radio("Mode", ["Edit current profile", "Create new profile"], horizontal=True, label_visibility="collapsed",
                    key="profile_mode")
    new = mode == "Create new profile"
    base = {} if new else s
    with st.form("profile_form"):
        c1, c2 = st.columns(2)
        name = c1.text_input("Full name *", value=base.get("FULL_NAME", ""), max_chars=120)
        email = c2.text_input("Email", value=base.get("EMAIL", "") or "", max_chars=200)
        edu_idx = EDUCATION_LEVELS.index(base["EDUCATION_LEVEL"]) if base.get("EDUCATION_LEVEL") in EDUCATION_LEVELS else 1
        edu = c1.selectbox("Education level", EDUCATION_LEVELS, index=edu_idx)
        field = c2.text_input("Field of study", value=base.get("FIELD_OF_STUDY", "") or "", max_chars=120)
        inst = c1.text_input("Institution", value=base.get("INSTITUTION", "") or "", max_chars=200)
        loc = c2.text_input("City", value=base.get("LOCATION", "") or "", max_chars=120)
        gy = c1.number_input("Graduation year", 2024, 2035, int(base.get("GRADUATION_YEAR") or 2027))
        cgpa = c2.number_input("CGPA (out of 10)", 0.0, 10.0, float(base.get("CGPA") or 7.0), step=0.1)
        skills = st.text_input("Skills (comma separated)", value=base.get("SKILLS", "") or "",
                               placeholder="Python, SQL, React, Communication", max_chars=1000)
        interests = st.text_input("Interests (comma separated)", value=base.get("INTERESTS", "") or "",
                                  placeholder="AI, Fintech, Web Development", max_chars=1000)
        goal = st.text_area("Career goal", value=base.get("CAREER_GOAL", "") or "", max_chars=500)
        submitted = st.form_submit_button("Create profile" if new else "Save profile", type="primary")
    if submitted:
        if not name.strip():
            st.error("Full name is required.")
            return
        if email and ("@" not in email or " " in email.strip()):
            st.error("Please enter a valid email address.")
            return
        from backend.repository import new_id

        rec = {
            "STUDENT_ID": new_id("STU") if new else s["STUDENT_ID"], "FULL_NAME": name.strip(), "EMAIL": email.strip() or None,
            "EDUCATION_LEVEL": edu, "FIELD_OF_STUDY": field.strip(), "INSTITUTION": inst.strip(),
            "GRADUATION_YEAR": int(gy), "CGPA": round(float(cgpa), 2), "LOCATION": loc.strip(),
            "SKILLS": _csv(skills), "INTERESTS": _csv(interests), "CAREER_GOAL": goal.strip(),
        }
        state.get_store().upsert_student(rec)
        st.session_state.student_id = rec["STUDENT_ID"]
        st.session_state["_students"] = None
        st.session_state.ai_cache = {}
        state.invalidate()
        state.flash("Profile created" if new else "Profile saved")
        st.rerun()
