import getpass
import json
from pathlib import Path

values = {
    "GEMINI_API_KEY": getpass.getpass("Gemini API key (hidden): ").strip(),
    "CLOUDFLARE_API_TOKEN": getpass.getpass("Cloudflare API token (hidden): ").strip(),
    "CLOUDFLARE_ACCOUNT_ID": input("Cloudflare account ID: ").strip(),
}
if not all(values.values()):
    raise SystemExit("All three values are required. Nothing saved.")
path = Path(__file__).resolve().parent / "local_credentials.json"
path.write_text(json.dumps(values, indent=2), encoding="utf8")
print("Saved local_credentials.json on this computer. Do not share this file.")
