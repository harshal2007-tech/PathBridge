"""Auth/profile, settings, eligibility, saved, application tracker and career roadmap views."""
from __future__ import annotations

import json
import os
from datetime import date

import streamlit as st

from ai_engine import roadmap
from ai_engine.eligibility import check
from ai_engine.recommender import score
from backend import auth
from components import ui
from config import settings
from database.seed_data import CATEGORIES, EDUCATION_LEVELS
from frontend import state

DEGREES = ["B.Tech / B.E.", "B.Sc", "BCA", "B.Com", "BBA", "B.A.", "M.Tech / M.E.", "M.Sc", "MCA", "MBA", "Diploma",
           "Class 11-12", "Other"]
PROFILE_KEYS = [("FULL_NAME", "name"), ("INSTITUTION", "college"), ("DEGREE", "degree"), ("BRANCH", "branch"),
                ("EDUCATION_YEAR", "year"), ("GRADUATION_YEAR", "graduation year"), ("CGPA", "CGPA"),
                ("LOCATION", "location"), ("SKILLS", "skills"), ("INTERESTS", "interests"), ("CAREER_GOAL", "career goal")]


def profile_completion(s: dict) -> tuple[int, list[str]]:
    missing = [label for k, label in PROFILE_KEYS if s.get(k) in (None, "", 0)]
    return round(100 * (len(PROFILE_KEYS) - len(missing)) / len(PROFILE_KEYS)), missing


# ---------------- Auth ----------------
def _after_login(student_id: str, next_page: str | None = None):
    ss = st.session_state
    ss.student_id = student_id
    state.invalidate()
    ss._next_nav = next_page or ss.pop("after_login", None) or "Dashboard"
    state.flash("Welcome to PathBridge")


def auth_page():
    _, mid, _ = st.columns([1, 1.4, 1])
    with mid:
        st.markdown(f'<div class="pb-brand" style="justify-content:center;margin:24px 0 8px"><div class="pb-logo">'
                    f'{ui.icon("conversion_path")}</div>PathBridge</div>', unsafe_allow_html=True)
        if st.session_state.pop("auth_mode", None) == "register":
            st.session_state.auth_seg = "Create account"
        st.session_state.setdefault("auth_seg", "Sign in")
        mode = st.radio("Account", ["Sign in", "Create account"], key="auth_seg", horizontal=True,
                        label_visibility="collapsed")
        store = state.get_store()
        with st.container(border=True):
            if mode == "Create account":
                st.markdown("#### Create your free account")
                with st.form("register_form", clear_on_submit=False):
                    name = st.text_input("Full name", max_chars=120)
                    email = st.text_input("Email", max_chars=200)
                    pw = st.text_input("Password", type="password", max_chars=128,
                                       help="At least 8 characters with letters and numbers")
                    pw2 = st.text_input("Confirm password", type="password", max_chars=128)
                    ok = st.form_submit_button("Create account", type="primary", width="stretch")
                if ok:
                    if pw != pw2:
                        st.error("Passwords do not match.")
                    else:
                        try:
                            _after_login(auth.register(store, name, email, pw), "Profile")
                            st.rerun()
                        except auth.AuthError as ex:
                            st.error(str(ex))
            else:
                st.markdown("#### Welcome back")
                with st.form("login_form"):
                    email = st.text_input("Email", max_chars=200)
                    pw = st.text_input("Password", type="password", max_chars=128)
                    ok = st.form_submit_button("Sign in", type="primary", width="stretch")
                if ok:
                    try:
                        _after_login(auth.login(store, email, pw))
                        st.rerun()
                    except auth.AuthError as ex:
                        st.error(str(ex))
        st.caption("Your data is private to your account. Passwords are stored only as salted hashes.")


# ---------------- Profile ----------------
def _csv(v: str) -> str:
    return ",".join(dict.fromkeys(x.strip()[:60] for x in str(v or "").split(",") if x.strip()))[:2000]


def profile():
    if not state.signed_in():
        return auth_page()
    s = state.current_student()
    pct, missing = profile_completion(s)
    ui.section("Your profile", "Your profile powers recommendations and eligibility checks.", "Profile")
    st.markdown(f"<div class='pb-meta'>Profile {pct}% complete" + (f" &middot; missing: {', '.join(missing)}" if missing else "")
                + f"</div>{ui.progress(pct)}", unsafe_allow_html=True)
    st.write("")
    with st.form("profile_form"):
        st.markdown("##### Personal details")
        c1, c2 = st.columns(2)
        name = c1.text_input("Full name *", value=s.get("FULL_NAME", "") or "", max_chars=120)
        loc = c2.text_input("City", value=s.get("LOCATION", "") or "", max_chars=120)
        st.markdown("##### Education")
        c1, c2 = st.columns(2)
        inst = c1.text_input("College / institution", value=s.get("INSTITUTION", "") or "", max_chars=200)
        deg_idx = DEGREES.index(s["DEGREE"]) if s.get("DEGREE") in DEGREES else 0
        degree = c2.selectbox("Degree", DEGREES, index=deg_idx)
        branch = c1.text_input("Branch / major", value=s.get("BRANCH") or s.get("FIELD_OF_STUDY") or "", max_chars=120)
        edu_idx = EDUCATION_LEVELS.index(s["EDUCATION_LEVEL"]) if s.get("EDUCATION_LEVEL") in EDUCATION_LEVELS else 1
        edu = c2.selectbox("Education level", EDUCATION_LEVELS, index=edu_idx)
        c1, c2, c3 = st.columns(3)
        year = c1.number_input("Current year of study", 1, 6, int(s.get("EDUCATION_YEAR") or 1))
        gy = c2.number_input("Graduation year", 2024, 2035, int(s.get("GRADUATION_YEAR") or date.today().year + 2))
        cgpa = c3.number_input("CGPA (out of 10)", 0.0, 10.0, float(s.get("CGPA") or 0.0), step=0.1)
        st.markdown("##### Skills, interests and goals")
        skills = st.text_input("Skills (comma separated)", value=s.get("SKILLS", "") or "",
                               placeholder="Python, SQL, React, Communication", max_chars=1000)
        interests = st.text_input("Interests (comma separated)", value=s.get("INTERESTS", "") or "",
                                  placeholder="AI, Fintech, Web Development", max_chars=1000)
        goal = st.text_area("Career goal", value=s.get("CAREER_GOAL", "") or "", max_chars=500,
                            placeholder="e.g. Become a machine learning engineer at a product company")
        submitted = st.form_submit_button("Save profile", type="primary")
    if submitted:
        if len(name.strip()) < 2:
            st.error("Full name is required.")
            return
        rec = {**{k: s.get(k) for k in ("STUDENT_ID", "EMAIL")},
               "FULL_NAME": name.strip(), "EDUCATION_LEVEL": edu, "FIELD_OF_STUDY": branch.strip(), "BRANCH": branch.strip(),
               "DEGREE": degree, "EDUCATION_YEAR": int(year), "INSTITUTION": inst.strip(), "GRADUATION_YEAR": int(gy),
               "CGPA": round(float(cgpa), 2) or None, "LOCATION": loc.strip(), "SKILLS": _csv(skills),
               "INTERESTS": _csv(interests), "CAREER_GOAL": goal.strip()}
        state.get_store().upsert_student(rec)
        st.session_state.ai_cache = {}
        state.invalidate()
        state.flash("Profile saved")
        st.rerun()


# ---------------- Settings ----------------
def settings_page():
    ui.section("Settings", "Account, privacy and data preferences.", "Settings")
    s = state.current_student()
    with st.container(border=True):
        st.markdown("#### Account")
        st.markdown(f"<div class='pb-meta'>Signed in as <b style='color:#fff'>{ui.e(s.get('EMAIL') or s.get('FULL_NAME'))}</b></div>",
                    unsafe_allow_html=True)
        st.button("Sign out", on_click=state.sign_out, icon=":material/logout:")
    with st.container(border=True):
        st.markdown("#### Listings")
        st.session_state["_show_demo_w"] = st.session_state.get("show_demo", not state.has_real_data())
        st.toggle("Show demonstration listings", key="_show_demo_w",
                  on_change=lambda: st.session_state.update(show_demo=st.session_state["_show_demo_w"]),
                  help="Fictional sample listings used for demos. Hidden by default when real listings are available.")
    with st.container(border=True):
        st.markdown("#### Data sources")
        path = os.path.join(os.path.dirname(settings.LIVE_SNAPSHOT_PATH), "collection_report.json")
        rep = None
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                rep = json.load(f)
        if rep:
            st.caption(f"Last refresh: {rep['run_at'][:16].replace('T', ' ')} UTC")
            rows = [{"Source": k, "Status": v["status"], "Listings": v.get("collected", 0)} for k, v in rep["sources"].items()]
            rows += [{"Source": x["name"], "Status": "linked only", "Listings": 0} for x in rep.get("link_only_sources", [])]
            st.dataframe(rows, hide_index=True, width="stretch")
        else:
            st.caption("No refresh report available.")
        st.caption("Listings are collected only from public pages and APIs that permit it, and always link to the original.")


# ---------------- Eligibility ----------------
def eligibility():
    ui.section("Eligibility checker", "See whether you qualify - and exactly what's missing.", "Eligibility")
    student = state.current_student()
    opps = [o for o in state.opportunities() if o["DEADLINE"] and o["DEADLINE"] >= date.today()]
    if not opps:
        return ui.empty("No open opportunities", "Check back after the next refresh.")
    results = [(o, check(student, o)) for o in opps]
    n_ok = sum(1 for _, r in results if r["eligible"])
    c = st.columns(3)
    with c[0]:
        ui.stat("Eligible now", n_ok, f"of {len(opps)} open", "check_circle")
    with c[1]:
        ui.stat("Not yet eligible", len(opps) - n_ok, "see blockers below", "block")
    with c[2]:
        ui.stat("Eligibility rate", f"{round(100 * n_ok / max(1, len(opps)))}%", "for your profile", "percent")
    st.write("")
    with st.container(border=True):
        st.markdown("#### Check a specific opportunity")
        cat = st.selectbox("Category", ["All"] + CATEGORIES, key="elig_cat")
        pool = [o for o in opps if cat == "All" or o["CATEGORY"] == cat] or opps
        labels = {o["OPPORTUNITY_ID"]: f"{o['TITLE'][:70]} - {o['ORGANIZATION'][:30]}" for o in pool}
        oid = st.selectbox("Opportunity", list(labels), format_func=labels.get, key="elig_pick")
        o = state.opp_by_id(oid)
        res, m = check(student, o), score(student, o)
        l, r = st.columns([1, 1.4])
        with l:
            (st.success if res["eligible"] else st.warning)(
                f"{'Eligible' if res['eligible'] else 'Not eligible yet'} - {res['score']}% of checks passed")
            st.metric("Profile match", f"{m['score']}%")
            if o.get("ELIGIBILITY_TEXT"):
                st.caption(f"Listed eligibility: {o['ELIGIBILITY_TEXT']}")
            b1, b2 = st.columns(2)
            b1.button("View details", on_click=state.go, args=(None, oid), width="stretch", type="primary")
            b2.button("Save", key="elig_save", on_click=state.toggle_save, args=(oid,), width="stretch")
        with r:
            for ch in res["checks"]:
                ic = ":material/check_circle:" if ch["passed"] else (":material/cancel:" if ch["hard"] else ":material/info:")
                st.markdown(f"{ic} **{ch['label']}** ({'required' if ch['hard'] else 'advisory'})  \n"
                            f"<span class='pb-meta'>{ui.e(ch['detail'])}</span>", unsafe_allow_html=True)
            missing = [ch for ch in res["checks"] if not ch["passed"]]
            if missing:
                st.markdown("**What's missing:** " + "; ".join(f"{ch['label']} ({ch['detail']})" for ch in missing))


# ---------------- Saved ----------------
def saved():
    ids = state.saved_ids()
    ui.section("Saved opportunities", f"{len(ids)} opportunities on your shortlist.", "Shortlist")
    if not ids:
        ui.empty("Nothing saved yet", "Browse opportunities and click Save to build your shortlist.", "bookmark_add")
        st.button("Explore opportunities", type="primary", on_click=state.go, args=("Explore",))
        return
    student = state.current_student()
    items = []
    for oid in ids:
        o = state.opp_by_id(oid)
        if o:
            r = score(student, o)
            items.append({**o, "MATCH": r["score"], "REASONS": r["reasons"], "ELIGIBLE": r["eligible"]})
    items.sort(key=lambda o: o["DEADLINE"] or date.max)
    ui.grid(items, "saved", cols=2)


# ---------------- Applications ----------------
def _update_app(app_id: str):
    ss = st.session_state
    status = ss[f"st_{app_id}"]
    if status not in settings.APPLICATION_STATUSES:
        return
    state.get_store().update_application(app_id, ss.student_id, status, str(ss[f"nt_{app_id}"])[:2000])
    state.invalidate()
    state.flash("Application updated")


def _delete_app(app_id: str):
    state.get_store().delete_application(app_id, st.session_state.student_id)
    state.invalidate()
    state.flash("Application removed")


def applications():
    apps = state.applications()
    ui.section("Application tracker", "Move each application through your pipeline. Changes save instantly.", "Tracker")
    statuses = settings.APPLICATION_STATUSES
    c = st.columns(len(statuses))
    icons = ["star", "bookmark", "send", "forum", "workspace_premium", "block"]
    for col, s_, ic in zip(c, statuses, icons):
        with col:
            ui.stat(s_, sum(1 for a in apps if a["STATUS"] == s_), "", ic)
    st.write("")
    if not apps:
        ui.empty("No applications tracked yet", "Click Track on any opportunity to add it here.", "view_kanban")
        st.button("Find opportunities", type="primary", on_click=state.go, args=("Explore",))
        return
    for row in (statuses[:3], statuses[3:]):
        cols = st.columns(3)
        for col, status in zip(cols, row):
            with col:
                group = [a for a in apps if a["STATUS"] == status]
                st.markdown(f'<div class="pb-col-head"><span>{status}</span><span>{len(group)}</span></div>',
                            unsafe_allow_html=True)
                if not group:
                    st.caption("Empty")
                for a in group:
                    o = state.opp_by_id(a["OPPORTUNITY_ID"]) or {"TITLE": "Listing removed", "CATEGORY": "", "DEADLINE": None,
                                                               "ORGANIZATION": ""}
                    aid = a["APPLICATION_ID"]
                    with st.container(border=True):
                        st.markdown(f'<div class="pb-card-title" style="font-size:.9rem">{ui.e(o["TITLE"])}</div>'
                                    f'<div class="pb-meta">{ui.e(o.get("ORGANIZATION"))}</div>'
                                    f'<div class="pb-chips">{ui.deadline_chip(o.get("DEADLINE"))}</div>', unsafe_allow_html=True)
                        if a.get("NOTES"):
                            st.caption(a["NOTES"][:140])
                        with st.popover("Update", width="stretch", icon=":material/edit:"):
                            cur = a["STATUS"] if a["STATUS"] in statuses else statuses[0]
                            st.selectbox("Status", statuses, index=statuses.index(cur), key=f"st_{aid}")
                            st.text_area("Notes", value=a.get("NOTES") or "", key=f"nt_{aid}", max_chars=2000)
                            st.button("Save changes", key=f"up_{aid}", on_click=_update_app, args=(aid,), type="primary",
                                      width="stretch")
                            st.button("Remove", key=f"rm_{aid}", on_click=_delete_app, args=(aid,), width="stretch")
                        if o.get("OPPORTUNITY_ID"):
                            st.button("Open", key=f"op_{aid}", on_click=state.go, args=(None, o["OPPORTUNITY_ID"]),
                                      width="stretch")


# ---------------- Career roadmap ----------------
CAREER_PATHS = {
    "Software Engineer": ["Data Structures & Algorithms", "Git & GitHub", "One backend language (Java/Python/Go)",
                          "Databases & SQL", "System design basics", "Build and deploy 2 full projects"],
    "Data Scientist / ML Engineer": ["Python & pandas", "Statistics & probability", "SQL", "Machine learning (scikit-learn)",
                                     "Deep learning (PyTorch)", "Kaggle / real-world ML project"],
    "Frontend / Full-stack Developer": ["HTML, CSS & accessibility", "JavaScript & TypeScript", "React", "APIs & Node.js",
                                        "Databases", "Ship a production web app"],
    "Cloud / DevOps Engineer": ["Linux & networking", "Docker", "CI/CD", "One cloud platform", "Infrastructure as code",
                                "Monitoring & reliability"],
    "Product Manager": ["User research", "Product analytics & SQL", "Writing PRDs", "Prioritization frameworks",
                        "Communication & stakeholder management", "Case studies / PM internship"],
    "Cybersecurity Analyst": ["Networking fundamentals", "Linux", "Web security (OWASP Top 10)", "CTF practice",
                              "SIEM & incident response", "Security certification"],
}


def roadmap_view():
    student = state.current_student()
    ui.section("Career roadmap", "Skills and learning paths for your target career, with matching opportunities.", "Roadmap")
    path = st.selectbox("Target career", list(CAREER_PATHS), key="rm_path")
    have = {x.strip().lower() for x in str(student.get("SKILLS") or "").split(",")}
    with st.container(border=True):
        st.markdown(f"#### Learning path: {path}")
        cols = st.columns(3)
        for i, step in enumerate(CAREER_PATHS[path]):
            done = any(h and h in step.lower() for h in have)
            cols[i % 3].markdown(f"{':material/check_circle:' if done else ':material/radio_button_unchecked:'} "
                                 f"**Step {i + 1}.** {step}")
    rm = roadmap.build(student, state.opportunities())
    c = st.columns([1, 2])
    with c[0]:
        ui.stat("Career readiness", f"{rm['readiness']}%", "avg. match with top roles", "speed")
    with c[1]:
        with st.container(border=True):
            st.markdown("**Top skill gaps from real listings**")
            st.markdown('<div class="pb-chips">' + ("".join(ui.chip(s, "warn") for s in rm["skill_gaps"])
                        or ui.chip("No major gaps", "neon")) + "</div>", unsafe_allow_html=True)
    for pi, ph in enumerate(rm["phases"]):
        with st.container(border=True):
            st.markdown(f'<div class="pb-eyebrow">{ui.e(ph["window"])}</div><div class="pb-title" style="font-size:1.2rem">'
                        f'{ui.e(ph["name"])}</div><div class="pb-sub">{ui.e(ph["goal"])}</div>', unsafe_allow_html=True)
            l, r = st.columns([1, 2])
            with l:
                for a in ph["actions"]:
                    st.markdown(f":material/radio_button_unchecked: {a}")
            with r:
                if not ph["opportunities"]:
                    st.caption("No matching open listings right now.")
                for oi, o in enumerate(ph["opportunities"]):
                    cc = st.columns([3, 1])
                    cc[0].markdown(f"**{o['TITLE']}**  \n<span class='pb-meta'>{ui.e(o['CATEGORY'])} &middot; due "
                                   f"{o['DEADLINE']:%d %b %Y} &middot; {o['MATCH']}% match</span>", unsafe_allow_html=True)
                    cc[1].button("Open", key=f"rm_{pi}_{oi}", on_click=state.go, args=(None, o["OPPORTUNITY_ID"]),
                                 width="stretch")
