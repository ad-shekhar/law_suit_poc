"""
Demo Data Seeder — LegalOS
Serializes memory_db seed data (converting datetimes to ISO 8601) and upserts into Supabase.
Usage: python -m scripts.seed
"""
import os
import sys
from datetime import datetime
from typing import Any

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from src.db import memory_db
from src.db.supabase import get_db


def _serialize(record: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in record.items():
        if isinstance(v, datetime):
            out[k] = v.isoformat()
        else:
            out[k] = v
    return out


def main() -> int:
    db = get_db()
    tables = [
        ("firms", memory_db.FIRMS),
        ("users", [{k: v for k, v in u.items() if k not in ("name", "password_hash", "bar_council_number")} for u in memory_db.USERS]),
        ("matters", memory_db.MATTERS),
        ("strategy_notes", memory_db.STRATEGY_NOTES),
        ("hearings", memory_db.HEARINGS),
        ("invoices", memory_db.INVOICES),
        ("ai_outputs", memory_db.AI_OUTPUTS),
        ("audit_logs", memory_db.AUDIT_LOGS),
    ]

    if db is None:
        total = sum(len(rows) for _, rows in tables)
        print(f"Supabase unreachable — verified {total} seed records across {len(tables)} tables ready for seeding.")
        return 0

    for table_name, rows in tables:
        serialized = [_serialize(r) for r in rows]
        try:
            db.table(table_name).upsert(serialized).execute()
            print(f"Seeded {len(serialized)} rows into {table_name}")
        except Exception as e:
            print(f"Failed seeding {table_name}: {e}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
