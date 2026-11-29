"""Demonstration seed data for PathBridge.

ALL records below are FICTIONAL DEMONSTRATION DATA created for the hackathon demo.
Organizations are invented names, links point to example.com, and none of these
opportunities should be treated as verified real-world openings.
"""

CATEGORIES = [
    "Hackathons",
    "Internships",
    "Jobs",
    "Scholarships",
    "Events",
    "Competitions",
    "Courses and Certifications",
    "Mentorship Programs",
]

EDUCATION_LEVELS = ["High School", "Undergraduate", "Postgraduate", "Graduate"]

_UG_PG = "Undergraduate,Postgraduate"
_ALL = "High School,Undergraduate,Postgraduate,Graduate"
_GRAD = "Graduate,Postgraduate"

# (id, title, org, category, description, location, mode, deadline, start, stipend,
#  required_skills, tags, eligible_education, min_cgpa, min_grad_year, max_grad_year)
_ROWS = [
    # Hackathons
    ("OPP-001", "CodeMonsoon AI Hackathon 2027", "Monsoon Dev Collective (Demo)", "Hackathons",
     "36-hour hackathon focused on building generative AI solutions for agriculture, climate and public services. Teams of 2-4.",
     "Pune", "Hybrid", "2026-12-20", "2027-01-10", "Prize pool INR 3,00,000",
     "Python,Machine Learning,APIs", "AI,Agriculture,Climate", _UG_PG, None, 2026, 2030),
    ("OPP-002", "FinHack Campus Challenge", "LedgerLeaf Labs (Demo)", "Hackathons",
     "Build fintech prototypes for UPI fraud detection, micro-savings or credit scoring.",
     "Online", "Online", "2027-01-05", "2027-01-18", "Prize pool INR 1,50,000",
     "Python,SQL,Data Analysis", "Fintech,Data Science", _UG_PG, None, 2026, 2030),
    ("OPP-003", "GreenGrid Sustainability Hackathon", "TerraNova Foundation (Demo)", "Hackathons",
     "Design data-driven solutions for renewable energy grids and smart cities.",
     "Bengaluru", "Onsite", "2027-02-01", "2027-02-15", "Prize pool INR 2,00,000",
     "IoT,Python,Data Visualization", "Sustainability,Energy,Smart Cities", _ALL, None, None, None),
    ("OPP-004", "HealthStack Open Innovation Sprint", "MediCore Network (Demo)", "Hackathons",
     "Weekend sprint for digital health tools: telemedicine, triage bots and patient record interoperability.",
     "Online", "Online", "2026-12-12", "2026-12-19", "Prize pool INR 1,00,000",
     "JavaScript,React,APIs", "Healthcare,Web Development", _UG_PG, None, None, None),
    ("OPP-005", "Snowfall Data Cloud Buildathon", "CloudPeak Community (Demo)", "Hackathons",
     "Build data apps on a cloud data platform using SQL, Python and LLM features.",
     "Online", "Online", "2027-01-25", "2027-02-05", "Prize pool USD 5,000",
     "SQL,Python,Cloud Computing", "Data Engineering,AI,Cloud", _UG_PG, None, None, None),

    # Internships
    ("OPP-006", "Data Science Intern - Summer 2027", "Quantiva Analytics (Demo)", "Internships",
     "Work with the analytics team on forecasting models, dashboards and A/B test analysis.",
     "Pune", "Hybrid", "2027-01-15", "2027-05-01", "INR 35,000 / month",
     "Python,SQL,Statistics,Machine Learning", "Data Science,Analytics", _UG_PG, 7.0, 2027, 2028),
    ("OPP-007", "Frontend Engineering Intern", "PixelHarbor Studios (Demo)", "Internships",
     "Build responsive React interfaces and design-system components for a consumer app.",
     "Mumbai", "Onsite", "2026-12-28", "2027-02-01", "INR 30,000 / month",
     "JavaScript,React,CSS,HTML", "Web Development,UI/UX", _UG_PG, 6.5, 2026, 2028),
    ("OPP-008", "Cloud & DevOps Intern", "StratoOps Systems (Demo)", "Internships",
     "Automate CI/CD pipelines, containerize services and monitor cloud infrastructure.",
     "Hyderabad", "Hybrid", "2027-02-10", "2027-06-01", "INR 40,000 / month",
     "Linux,Docker,Cloud Computing,Git", "Cloud,DevOps", _UG_PG, 7.0, 2027, 2028),
    ("OPP-009", "Product Management Intern", "Brightpath Commerce (Demo)", "Internships",
     "Support product discovery, user research and roadmap planning for an e-commerce platform.",
     "Bengaluru", "Onsite", "2027-01-30", "2027-05-15", "INR 45,000 / month",
     "Communication,Data Analysis,Product Thinking", "Product Management,E-commerce", _UG_PG, 7.5, 2027, 2028),
    ("OPP-010", "AI Research Intern (NLP)", "Sarvagya AI Lab (Demo)", "Internships",
     "Research multilingual language models for Indian languages. Publication opportunities.",
     "Online", "Online", "2027-03-01", "2027-06-01", "INR 50,000 / month",
     "Python,Deep Learning,NLP,PyTorch", "AI,Research,NLP", "Undergraduate,Postgraduate", 8.0, 2027, 2029),

    # Jobs
    ("OPP-011", "Graduate Software Engineer", "Northwind Tech (Demo)", "Jobs",
     "Full-time role building backend services in Python and Java for logistics products.",
     "Pune", "Hybrid", "2027-02-28", "2027-07-01", "INR 12 LPA",
     "Python,Java,SQL,Data Structures", "Software Engineering,Backend", _GRAD + ",Undergraduate", 6.5, 2026, 2027),
    ("OPP-012", "Junior Data Analyst", "Insightful Retail Co. (Demo)", "Jobs",
     "Analyze sales and customer data, maintain BI dashboards and present insights to leadership.",
     "Chennai", "Onsite", "2027-01-20", "2027-03-01", "INR 7 LPA",
     "SQL,Excel,Power BI,Statistics", "Analytics,Retail", _GRAD + ",Undergraduate", 6.0, 2025, 2027),
    ("OPP-013", "Associate Machine Learning Engineer", "VisionForge AI (Demo)", "Jobs",
     "Deploy computer-vision models to production and build ML pipelines.",
     "Bengaluru", "Hybrid", "2027-03-15", "2027-07-15", "INR 16 LPA",
     "Python,Machine Learning,Deep Learning,Docker", "AI,Computer Vision", _GRAD + ",Undergraduate", 7.5, 2026, 2027),
    ("OPP-014", "Cloud Support Associate", "Nimbus Services (Demo)", "Jobs",
     "Help customers troubleshoot cloud workloads, networking and databases.",
     "Online", "Online", "2027-02-05", "2027-04-01", "INR 8 LPA",
     "Linux,Networking,Cloud Computing,SQL", "Cloud,Customer Success", _GRAD + ",Undergraduate", None, 2025, 2027),

    # Scholarships
    ("OPP-015", "Women in STEM Merit Scholarship", "Aarohi Education Trust (Demo)", "Scholarships",
     "Annual scholarship for women pursuing STEM degrees with strong academic records.",
     "India", "Online", "2027-01-10", "2027-04-01", "INR 1,00,000 per year",
     "Academic Excellence", "STEM,Women in Tech", "Undergraduate,Postgraduate", 8.0, None, None),
    ("OPP-016", "Future Innovators Scholarship", "Kalpana Foundation (Demo)", "Scholarships",
     "Need-cum-merit scholarship for first-year engineering and science students.",
     "India", "Online", "2026-12-31", "2027-03-01", "INR 60,000 one-time",
     "Academic Excellence", "Engineering,Science", "High School,Undergraduate", 7.0, 2029, 2031),
    ("OPP-017", "Global Masters Data Science Fellowship", "Atlas Scholars Network (Demo)", "Scholarships",
     "Funding for students pursuing a master's in data science or AI abroad.",
     "International", "Online", "2027-03-31", "2027-09-01", "Up to USD 20,000",
     "Python,Statistics,Research", "Data Science,AI,Higher Studies", "Undergraduate,Graduate", 8.5, 2026, 2027),
    ("OPP-018", "Open Source Contributor Grant", "CommonCode Fund (Demo)", "Scholarships",
     "Grants for students who maintain or contribute to open-source projects.",
     "Online", "Online", "2027-02-20", "2027-03-15", "USD 1,500 grant",
     "Git,Open Source,Python", "Open Source,Software Engineering", _ALL, None, None, None),

    # Events
    ("OPP-019", "Pune AI & Data Summit 2027", "DataDeccan Meetup (Demo)", "Events",
     "Talks and workshops on applied AI, data engineering and career paths in data.",
     "Pune", "Onsite", "2027-01-08", "2027-01-16", "Free for students",
     "", "AI,Data Engineering,Networking", _ALL, None, None, None),
    ("OPP-020", "Women Who Code Career Fair", "TechSisters Circle (Demo)", "Events",
     "Virtual career fair connecting women technologists with hiring teams.",
     "Online", "Online", "2027-02-14", "2027-02-22", "Free",
     "", "Careers,Women in Tech,Networking", _ALL, None, None, None),
    ("OPP-021", "Cloud Native Day for Students", "KubeCampus (Demo)", "Events",
     "Hands-on day covering containers, Kubernetes and cloud-native architecture.",
     "Hyderabad", "Hybrid", "2026-12-15", "2026-12-21", "Free",
     "Linux,Docker", "Cloud,DevOps", _UG_PG, None, None, None),
    ("OPP-022", "Startup Pitch Night", "LaunchPad Pune (Demo)", "Events",
     "Pitch your student startup idea to mentors and angel investors.",
     "Pune", "Onsite", "2027-01-28", "2027-02-08", "Seed grant INR 50,000 for winner",
     "Communication,Product Thinking", "Entrepreneurship,Startups", _ALL, None, None, None),

    # Courses and Certifications
    ("OPP-023", "Applied Machine Learning Certificate", "SkillSprint Academy (Demo)", "Courses and Certifications",
     "12-week project-based ML certificate covering supervised learning, model evaluation and deployment.",
     "Online", "Online", "2027-01-12", "2027-01-20", "Free for selected students",
     "Python", "AI,Machine Learning,Data Science", _ALL, None, None, None),
    ("OPP-024", "Cloud Data Engineering Bootcamp", "DataForge Institute (Demo)", "Courses and Certifications",
     "Learn SQL, data modeling, ELT pipelines and cloud data warehouses with a capstone.",
     "Online", "Online", "2027-02-01", "2027-02-10", "Scholarship available",
     "SQL", "Data Engineering,Cloud", _UG_PG + ",Graduate", None, None, None),
    ("OPP-025", "Full-Stack Web Development Track", "CodeCraft School (Demo)", "Courses and Certifications",
     "Build and deploy full-stack apps with React, Node.js and PostgreSQL.",
     "Online", "Online", "2026-12-22", "2027-01-05", "INR 4,999 (fee waiver available)",
     "HTML,CSS", "Web Development,Software Engineering", _ALL, None, None, None),
    ("OPP-026", "UI/UX Design Foundations", "DesignDen (Demo)", "Courses and Certifications",
     "Learn user research, wireframing and prototyping with Figma.",
     "Online", "Online", "2027-03-05", "2027-03-15", "Free",
     "", "UI/UX,Design,Product Management", _ALL, None, None, None),

    # Mentorship Programs
    ("OPP-027", "AI Career Mentorship Circle", "MentorBridge (Demo)", "Mentorship Programs",
     "3-month mentorship pairing students with ML engineers for project reviews and interview prep.",
     "Online", "Online", "2027-01-18", "2027-02-01", "Free",
     "Python,Machine Learning", "AI,Careers,Data Science", _UG_PG, 6.5, None, None),
    ("OPP-028", "Women in Product Mentorship", "PM Sisterhood (Demo)", "Mentorship Programs",
     "Mentorship for aspiring women product managers with case-study workshops.",
     "Online", "Online", "2027-02-12", "2027-03-01", "Free",
     "Communication,Product Thinking", "Product Management,Women in Tech", _UG_PG + ",Graduate", None, None, None),
    ("OPP-029", "Open Source Mentorship Season", "FOSS Pathways (Demo)", "Mentorship Programs",
     "Get mentored by maintainers while contributing to real open-source projects.",
     "Online", "Online", "2027-03-10", "2027-04-01", "USD 1,000 stipend",
     "Git,Python,JavaScript", "Open Source,Software Engineering", _ALL, None, None, None),
    ("OPP-030", "First-Gen Founders Mentorship", "Udaan Startup Hub (Demo)", "Mentorship Programs",
     "Mentorship for first-generation student founders covering MVPs, fundraising and go-to-market.",
     "Pune", "Hybrid", "2027-01-31", "2027-02-15", "Free + co-working access",
     "Communication,Product Thinking", "Entrepreneurship,Startups", _ALL, None, None, None),
]

_COLS = [
    "OPPORTUNITY_ID", "TITLE", "ORGANIZATION", "CATEGORY", "DESCRIPTION", "LOCATION", "MODE",
    "DEADLINE", "START_DATE", "STIPEND", "REQUIRED_SKILLS", "TAGS", "ELIGIBLE_EDUCATION",
    "MIN_CGPA", "MIN_GRAD_YEAR", "MAX_GRAD_YEAR",
]


def opportunities() -> list[dict]:
    out = []
    for row in _ROWS:
        rec = dict(zip(_COLS, row))
        rec["APPLY_URL"] = f"https://example.com/pathbridge-demo/{rec['OPPORTUNITY_ID'].lower()}"
        rec["IS_DEMO_DATA"] = True
        rec["VERIFICATION"] = "demo"
        rec["SOURCE_NAME"] = "PathBridge demo data"
        out.append(rec)
    return out


DEMO_STUDENTS = [
    {
        "STUDENT_ID": "STU-DEMO-001", "FULL_NAME": "Aarav Kulkarni (Demo)", "EMAIL": "aarav.demo@example.com",
        "EDUCATION_LEVEL": "Undergraduate", "FIELD_OF_STUDY": "Computer Engineering",
        "INSTITUTION": "Demo Institute of Technology, Pune", "GRADUATION_YEAR": 2027, "CGPA": 8.2,
        "LOCATION": "Pune", "SKILLS": "Python,SQL,Machine Learning,Git,Data Analysis",
        "INTERESTS": "AI,Data Science,Fintech", "CAREER_GOAL": "Become a machine learning engineer at a product company",
    },
    {
        "STUDENT_ID": "STU-DEMO-002", "FULL_NAME": "Meera Iyer (Demo)", "EMAIL": "meera.demo@example.com",
        "EDUCATION_LEVEL": "Undergraduate", "FIELD_OF_STUDY": "Information Technology",
        "INSTITUTION": "Demo College of Engineering, Mumbai", "GRADUATION_YEAR": 2028, "CGPA": 7.4,
        "LOCATION": "Mumbai", "SKILLS": "JavaScript,React,HTML,CSS,Communication",
        "INTERESTS": "Web Development,UI/UX,Product Management", "CAREER_GOAL": "Become a product-minded frontend engineer",
    },
]
