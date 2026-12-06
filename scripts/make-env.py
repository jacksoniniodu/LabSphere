"""Generate local Compose credentials. Run this once in a fresh checkout."""
from pathlib import Path
import os
import secrets

path = Path(__file__).resolve().parents[1] / ".env"
try:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
except FileExistsError:
    raise SystemExit("Existing .env preserved.")
with os.fdopen(fd, "w", encoding="utf-8") as output:
    for field in ("DB", "RESEARCHER", "MANAGER", "TECHNICIAN"):
        print(f"LAB_{field}_PASSWORD={secrets.token_urlsafe(24)}", file=output)
print("Created .env. Use the corresponding role password to sign in.")
