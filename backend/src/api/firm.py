"""
Firm Operations Router — LegalOS Backend
Handles Team Management, Firm Settings, Global Search (Cmd+K), and Live Notifications.
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException

from ..config import settings
from ..db import memory_db
from ..middleware.auth import get_optional_user_id, get_password_hash
from ..services.ai_skills import skill_runner

logger = logging.getLogger(__name__)
router = APIRouter()


# ─── Team Management ──────────────────────────────────────────────────────────

@router.get("/team", response_model=List[dict])
async def list_team_members():
    """List all firm team members (excludes external client portal users) with matter load."""
    members: List[Dict[str, Any]] = []
    for u in memory_db.USERS:
        if u.get("role") == "client":
            continue
        uid = u["id"]
        assigned_count = len(
            [
                m
                for m in memory_db.MATTERS
                if m.get("assigned_founder_id") == uid or m.get("assigned_associate_id") == uid
            ]
        )
        safe_u = {k: v for k, v in u.items() if k != "password_hash"}
        safe_u["assigned_matters"] = assigned_count
        safe_u["status"] = "active" if u.get("is_active", True) else "invited"
        members.append(safe_u)
    return members


@router.post("/team/invite")
async def invite_team_member(
    payload: dict,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Invite / add a new firm team member."""
    full_name = (payload.get("full_name") or payload.get("name") or "").strip()
    email = (payload.get("email") or "").strip().lower()
    role = payload.get("role") or "associate"

    if not full_name or not email:
        raise HTTPException(status_code=400, detail="full_name and email are required")

    if any(u["email"].lower() == email for u in memory_db.USERS):
        raise HTTPException(status_code=409, detail="A user with this email already exists")

    new_id = str(uuid.uuid4())
    new_user: Dict[str, Any] = {
        "id": new_id,
        "firm_id": settings.default_firm_id,
        "email": email,
        "full_name": full_name,
        "name": full_name,
        "role": role,
        "bar_council_number": payload.get("bar_council_number") or None,
        "avatar_url": None,
        "is_active": True,
        "password_hash": get_password_hash(settings.default_password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    memory_db.USERS.append(new_user)

    uid = user_id or "f6a0a1bf-59aa-49e3-d18d-34a5fba2faea"
    memory_db.log_audit(
        user_id=uid,
        action="team.member_invited",
        resource_type="users",
        resource_id=new_id,
        after={"email": email, "role": role, "full_name": full_name},
    )

    safe_u = {k: v for k, v in new_user.items() if k != "password_hash"}
    safe_u["assigned_matters"] = 0
    safe_u["status"] = "active"
    return safe_u


@router.patch("/team/{member_id}")
async def update_team_member(
    member_id: str,
    payload: dict,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Update team member role or active status."""
    member = next((u for u in memory_db.USERS if u["id"] == member_id), None)
    if not member:
        raise HTTPException(status_code=404, detail="Team member not found")

    before = {"role": member.get("role"), "is_active": member.get("is_active")}
    if "role" in payload:
        member["role"] = payload["role"]
    if "is_active" in payload:
        member["is_active"] = bool(payload["is_active"])
    if "bar_council_number" in payload:
        member["bar_council_number"] = payload["bar_council_number"]

    uid = user_id or "f6a0a1bf-59aa-49e3-d18d-34a5fba2faea"
    memory_db.log_audit(
        user_id=uid,
        action="team.member_updated",
        resource_type="users",
        resource_id=member_id,
        before=before,
        after={"role": member.get("role"), "is_active": member.get("is_active")},
    )
    return {k: v for k, v in member.items() if k != "password_hash"}


# ─── Firm Settings ────────────────────────────────────────────────────────────

@router.get("/settings")
async def get_firm_settings():
    """Retrieve firm identity, GSTIN, and AI engine configuration."""
    firm = memory_db.FIRMS[0]
    cfg = dict(firm.get("settings") or {})
    cfg["ai_mock_mode"] = skill_runner.mock_mode
    cfg["active_model"] = settings.gemini_model
    return cfg


@router.put("/settings")
async def update_firm_settings(
    payload: dict,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Update firm configuration and live AI runner settings."""
    firm = memory_db.FIRMS[0]
    current = dict(firm.get("settings") or {})
    before = dict(current)

    for key in [
        "firm_name",
        "gstin",
        "address",
        "ai_strict_citations",
        "zero_data_retention",
        "ai_mock_mode",
    ]:
        if key in payload:
            current[key] = payload[key]

    if "firm_name" in payload:
        firm["name"] = payload["firm_name"]

    if "ai_mock_mode" in payload:
        skill_runner.mock_mode = bool(payload["ai_mock_mode"])

    firm["settings"] = current

    uid = user_id or "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"
    memory_db.log_audit(
        user_id=uid,
        action="settings.updated",
        resource_type="firms",
        resource_id=firm["id"],
        before=before,
        after=current,
    )
    return current


# ─── Global Search (Cmd+K) ────────────────────────────────────────────────────

@router.get("/search")
async def global_search(q: str = ""):
    """Search across Matters, Documents, Clients, and Hearings."""
    query = q.strip().lower()
    if not query:
        return {"matters": [], "documents": [], "clients": [], "hearings": []}

    matters = [
        {
            "id": m["id"],
            "title": m.get("client_name"),
            "subtitle": f"{m.get('matter_number')} · {m.get('court_name')} ({m.get('case_number') or m.get('status')})",
            "href": f"/dashboard/matters/{m['id']}",
            "type": "matter",
        }
        for m in memory_db.MATTERS
        if query in str(m.get("client_name", "")).lower()
        or query in str(m.get("matter_number", "")).lower()
        or query in str(m.get("case_number", "")).lower()
        or query in str(m.get("court_name", "")).lower()
        or query in str(m.get("brief_facts", "")).lower()
    ][:6]

    documents = [
        {
            "id": d["id"],
            "title": d.get("display_name"),
            "subtitle": f"{d.get('document_type')} · {d.get('matter_id')}",
            "href": "/dashboard/documents",
            "type": "document",
        }
        for d in memory_db.DOCUMENTS
        if query in str(d.get("display_name", "")).lower()
        or query in str(d.get("document_type", "")).lower()
        or query in str(d.get("extracted_text", "")).lower()
    ][:5]

    clients = [
        {
            "id": c["id"],
            "title": c.get("company") or c.get("name"),
            "subtitle": f"{c.get('name')} · {c.get('email')}",
            "href": "/dashboard/clients",
            "type": "client",
        }
        for c in memory_db.CLIENTS
        if query in str(c.get("name", "")).lower()
        or query in str(c.get("company", "")).lower()
        or query in str(c.get("email", "")).lower()
    ][:5]

    hearings = []
    for h in memory_db.HEARINGS:
        m = next((mat for mat in memory_db.MATTERS if mat["id"] == h["matter_id"]), None)
        client_nm = m.get("client_name", "") if m else ""
        if (
            query in str(h.get("court_room", "")).lower()
            or query in str(h.get("judge_name", "")).lower()
            or query in str(h.get("order_summary", "")).lower()
            or query in client_nm.lower()
        ):
            hearings.append({
                "id": h["id"],
                "title": f"{client_nm or 'Hearing'} — {h.get('court_room') or 'Court'}",
                "subtitle": h.get("order_summary") or h.get("outcome") or "Scheduled hearing",
                "href": f"/dashboard/matters/{h['matter_id']}",
                "type": "hearing",
            })

    return {
        "matters": matters,
        "documents": documents,
        "clients": clients,
        "hearings": hearings[:5],
    }


# ─── Live Notifications ───────────────────────────────────────────────────────

@router.get("/notifications")
async def get_notifications():
    """Generate real-time actionable notifications from AI Queue, Hearings, and Invoices."""
    items: List[Dict[str, Any]] = []

    pending_ai = [a for a in memory_db.AI_OUTPUTS if a.get("review_status") == "pending"]
    for a in pending_ai[:4]:
        m = next((mat for mat in memory_db.MATTERS if mat["id"] == a.get("matter_id")), None)
        items.append({
            "id": f"notif-ai-{a['id']}",
            "type": "ai_review",
            "title": f"AI Draft Pending: {str(a.get('skill_name', '')).replace('_', ' ')}",
            "detail": m.get("client_name") if m else "Review required before dispatch",
            "href": "/dashboard/ai-queue",
            "severity": "warning",
        })

    for h in memory_db.HEARINGS:
        if not h.get("outcome"):
            m = next((mat for mat in memory_db.MATTERS if mat["id"] == h.get("matter_id")), None)
            items.append({
                "id": f"notif-hr-{h['id']}",
                "type": "hearing",
                "title": f"Upcoming Hearing: {m.get('matter_number') if m else 'Matter'}",
                "detail": f"{h.get('court_room') or 'Court'} · {h.get('judge_name') or 'Bench'}",
                "href": "/dashboard/hearings",
                "severity": "info",
            })

    for inv in memory_db.INVOICES:
        if inv.get("status") in ("draft", "overdue"):
            items.append({
                "id": f"notif-inv-{inv['id']}",
                "type": "invoice",
                "title": f"Invoice {inv['invoice_number']} ({inv['status']})",
                "detail": f"{inv['milestone_name']} — ₹{inv['total_amount']:,.0f}",
                "href": "/dashboard/invoices",
                "severity": "warning" if inv["status"] == "overdue" else "info",
            })

    return {"count": len(items), "items": items}

