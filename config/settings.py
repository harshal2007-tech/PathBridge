"""Central configuration for PathBridge. No secrets live here."""
import os

APP_NAME = "PathBridge"
TAGLINE = "Discover Opportunities. Unlock Your Potential."

DATABASE = os.getenv("PATHBRIDGE_DATABASE", "PATHBRIDGE_DB")
SCHEMA = os.getenv("PATHBRIDGE_SCHEMA", "APP")
FQ = f"{DATABASE}.{SCHEMA}"

# Cortex model for the AI assistant. Small, inexpensive, generally available.
CORTEX_MODEL = os.getenv("PATHBRIDGE_CORTEX_MODEL", "llama3.3-70b")
CORTEX_MAX_CALLS_PER_SESSION = int(os.getenv("PATHBRIDGE_CORTEX_MAX_CALLS", "15"))
MAX_QUESTION_CHARS = 500

# Optional: name of a connection in ~/.snowflake/connections.toml for local runs.
# When unset (and not running inside Snowflake) the app uses a local JSON demo store.
LOCAL_CONNECTION_NAME = os.getenv("PATHBRIDGE_SNOWFLAKE_CONNECTION", "")

# Application data backend: "auto" (Convex if configured -> Snowflake -> local JSON), "convex", "snowflake", "local".
DATA_BACKEND = os.getenv("PATHBRIDGE_DATA_BACKEND", "auto").lower()
LIVE_REFRESH_SECONDS = int(os.getenv("PATHBRIDGE_LIVE_REFRESH_SECONDS", "4"))

LOCAL_STORE_PATH = os.getenv("PATHBRIDGE_LOCAL_STORE") or os.path.join(
    os.path.dirname(os.path.dirname(__file__)), ".local_data", "store.json")

APPLICATION_STATUSES = ["Saved", "Applied", "In Progress", "Interview", "Accepted", "Rejected", "Expired"]
DEFAULT_STUDENT_ID = "STU-DEMO-001"
PAGE_SIZE = 12
LIVE_SNAPSHOT_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "opportunities_live.json")
# Auth hardening
PBKDF2_ITERATIONS = 310_000
MAX_FAILED_LOGINS = 5
LOCKOUT_MINUTES = 15
AUTH_RATE_LIMIT = int(os.getenv("PATHBRIDGE_AUTH_RATE_LIMIT", "10"))  # attempts per client per window
AUTH_RATE_WINDOW_SECONDS = int(os.getenv("PATHBRIDGE_AUTH_RATE_WINDOW", "300"))
SESSION_IDLE_MINUTES = int(os.getenv("PATHBRIDGE_SESSION_IDLE_MINUTES", "30"))
SESSION_MAX_HOURS = int(os.getenv("PATHBRIDGE_SESSION_MAX_HOURS", "8"))
