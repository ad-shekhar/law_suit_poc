"""
Clients Router — LegalOS Backend
Manages firm clients with dynamic aggregation of active matters and billing totals.
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException

from ..config import settings
from ..db import memory_db
from ..middleware.auth import get_optional_user_id

logger = logging.getLogger(__name__)
router = APIRouter()


def _compute_client_metrics(client: Dict[str, Any]) -> Dict[str, Any]:
    """Attach live matter counts, total billed, and outstanding INR from matters/invoices."""
    email = (client.get("email") or "").lower()
    company = (client.get("company") or "").lower()
    name = (client.get("name") or "").lower()

    matched_matters = [
        m
        for m in memory_db.MATTERS
        if (email and (m.get("client_email") or "").lower() == email)
        or (company and company in (m.get("client_name") or "").lower())
        or (name and name in (m.get("client_name") or "").lower())
    ]
    matter_ids = {m["id"] for m in matched_matters}
    active_count = len(
        [
            m
            for m in matched_matters
            if not str(m.get("status", "")).startswith("closed") and m.get("status") != "archived"
        ]
    )

    matched_invoices = [inv for inv in memory_db.INVOICES if inv.get("matter_id") in matter_ids]
    total_billed = sum(float(inv.get("total_amount") or 0) for inv in matched_invoices)
    outstanding = sum(
        float(inv.get("total_amount") or 0)
        for inv in matched_invoices
        if inv.get("status") in ["sent", "approved", "overdue", "draft"]
    )

    return {
        **client,
        "active_matters_count": active_count,
        "total_matters_count": len(matched_matters),
        "total_billed_amount": total_billed,
        "outstanding_amount": outstanding,
    }


@router.get("/clients", response_model=List[dict])
async def list_clients(search: Optional[str] = None):
    """List all clients with live matter & billing metrics."""
    enriched = [_compute_client_metrics(c) for c in memory_db.CLIENTS]
    if search:
        s = search.lower()
        enriched = [
            c
            for c in enriched
            if s in str(c.get("name", "")).lower()
            or s in str(c.get("company", "")).lower()
            or s in str(c.get("email", "")).lower()
        ]
    return enriched


@router.post("/clients")
async def create_client(
    payload: dict,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Register a new client and log to audit trail."""
    name = (payload.get("name") or "").strip()
    email = (payload.get("email") or "").strip()
    if not name or not email:
        raise HTTPException(status_code=400, detail="name and email are required")

    client_id = f"c-{str(uuid.uuid4())[:8]}"
    new_client: Dict[str, Any] = {
        "id": client_id,
        "firm_id": settings.default_firm_id,
        "name": name,
        "company": payload.get("company") or name,
        "email": email,
        "phone": payload.get("phone") or "+91-9000000000",
        "primary_counsel": payload.get("primary_counsel") or "Arjun Sharma (Founder)",
        "portal_active": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    memory_db.CLIENTS.insert(0, new_client)

    uid = user_id or "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"
    memory_db.log_audit(
        user_id=uid,
        action="client.created",
        resource_type="clients",
        resource_id=client_id,
        after=new_client,
    )
    return _compute_client_metrics(new_client)

