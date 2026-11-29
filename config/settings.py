"""Central configuration for PathBridge. No secrets live here."""
import os

APP_NAME = "PathBridge"
TAGLINE = "Every opportunity. One intelligent path."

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

LOCAL_STORE_PATH = os.getenv("PATHBRIDGE_LOCAL_STORE") or os.path.join(
    os.path.dirname(os.path.dirname(__file__)), ".local_data", "store.json")

APPLICATION_STATUSES = ["Planning", "Applied", "Interview", "Offer", "Rejected"]
DEFAULT_STUDENT_ID = "STU-DEMO-001"
