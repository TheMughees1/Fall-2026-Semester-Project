import getpass
import os
import subprocess
import sys
from pathlib import Path

key = getpass.getpass("Gemini API key (hidden, blank to cancel): ").strip()
if not key:
    raise SystemExit("Cancelled.")
env = os.environ.copy()
env["GEMINI_API_KEY"] = key
raise SystemExit(subprocess.call([sys.executable, "-B", "-X", "utf8", "app.py", "--gemini-chat"],
                                cwd=Path(__file__).resolve().parent, env=env))
