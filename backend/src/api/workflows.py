"""
Workflows Router — LegalOS Backend (v1.3)
Exposes:
- 4-Stage Multi-Agent Pleading Bundle Pipeline
- 1-Click Vakalatnama Generator & Aadhaar eSign Simulation
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from ..db import memory_db
from ..middleware.auth import get_current_user_id
from ..workflows.pleading_pipeline import build_vakalatnama_html, run_pleading_pipeline

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/workflows/draft-pleading")
async def draft_pleading_bundle(
    payload: dict,
    user_id: str = Depends(get_current_user_id),
):
    """Run the 4-stage multi-agent pleading drafting & citation verification pipeline."""
    matter_id = payload.get("matter_id")
    petition_type = payload.get("petition_type") or "Execution / Interim Relief Application"
    if not matter_id:
        raise HTTPException(status_code=400, detail="matter_id is required")

    matter = next((m for m in memory_db.MATTERS if m["id"] == matter_id), None)
    if not matter:
        raise HTTPException(status_code=404, detail="Matter not found")

    result = await run_pleading_pipeline(matter, petition_type, user_id)
    return result


@router.post("/workflows/vakalatnama")
async def generate_vakalatnama(
    payload: dict,
    user_id: str = Depends(get_current_user_id),
):
    """Generate a pre-filled Vakalatnama HTML and eSign request record."""
    matter_id = payload.get("matter_id")
    if not matter_id:
        raise HTTPException(status_code=400, detail="matter_id is required")

    matter = next((m for m in memory_db.MATTERS if m["id"] == matter_id), None)
    if not matter:
        raise HTTPException(status_code=404, detail="Matter not found")

    advocate = next((u for u in memory_db.USERS if u["id"] == user_id), None) or memory_db.USERS[0]
    html = build_vakalatnama_html(matter, advocate)
    esign_id = f"esign-{str(uuid.uuid4())[:8]}"

    memory_db.log_audit(
        user_id=user_id,
        action="workflow.vakalatnama_generated",
        resource_type="matters",
        resource_id=matter_id,
        after={"esign_id": esign_id, "advocate": advocate.get("full_name")},
        matter_id=matter_id,
    )

    return {
        "esign_id": esign_id,
        "matter_id": matter_id,
        "esign_status": "ready_for_esign",
        "provider": "Aadhaar eSign (NSDL / e-Mudhra Sandbox)",
        "vakalatnama_html": html,
    }


@router.post("/workflows/esign/{esign_id}/complete")
async def complete_esign(
    esign_id: str,
    payload: Optional[dict] = None,
    user_id: str = Depends(get_current_user_id),
):
    """Simulate client Aadhaar eSign completion with audit trail."""
    signer = (payload or {}).get("signer_name") or "Authorized Signatory"
    signed_at = datetime.now(timezone.utc).isoformat()
    memory_db.log_audit(
        user_id=user_id,
        action="workflow.aadhaar_esign_completed",
        resource_type="esign_requests",
        resource_id=esign_id,
        after={"signer_name": signer, "signed_at": signed_at, "verified": True},
    )
    return {
        "esign_id": esign_id,
        "esign_status": "signed",
        "signer_name": signer,
        "signed_at": signed_at,
        "certificate_hash": f"SHA256-{esign_id.upper()}",
    }
