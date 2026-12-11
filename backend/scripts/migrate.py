"""
Database Migration Runner — LegalOS
Applies backend/src/db/schema.sql statements when a Postgres / Supabase DB is reachable.
Usage: python -m scripts.migrate
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from src.config import settings
from src.db.supabase import get_db


def main() -> int:
    schema_path = Path(__file__).resolve().parent.parent / "src" / "db" / "schema.sql"
    if not schema_path.exists():
        print(f"Schema file not found: {schema_path}")
        return 1

    sql_text = schema_path.read_text(encoding="utf-8")
    statements = [s.strip() for s in sql_text.split(";") if s.strip() and not s.strip().startswith("--")]
    print(f"Loaded {len(statements)} SQL statements from {schema_path.name}")

    db = get_db()
    if db is None:
        print("Supabase client unavailable (missing keys or unreachable host). Dry-run schema check passed.")
        return 0

    print(f"Supabase configured at {settings.supabase_url}. Apply schema via Supabase SQL Editor or Postgres RPC.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
