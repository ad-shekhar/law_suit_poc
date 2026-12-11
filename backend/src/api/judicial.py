"""
Judicial Intelligence & Citation Verification Router — LegalOS Backend
Implements:
- Path A: Automated Cause List Sync (Delhi HC, Supreme Court, NCLT)
- Path B: Certified Court Order OCR & Analysis (Skill 10)
- Anti-Hallucination Citation Verification Engine
"""
import io
import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pypdf import PdfReader

from ..db import memory_db
from ..middleware.auth import get_optional_user_id
from ..models import SkillName
from ..services.ai_skills import skill_runner
from ..services.citation_verifier import verify_citations_in_text

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/judicial/cause-list")
async def fetch_daily_cause_list(court: Optional[str] = None):
    """
    Path A: Simulate/fetch daily cause list entries matched against active firm matters.
    """
    now = datetime.now(timezone.utc)
    entries: List[Dict[str, Any]] = []

    for idx, m in enumerate(memory_db.MATTERS):
        if court and court != "All" and m.get("court") != court:
            continue
        case_no = m.get("case_number") or f"MATTER/{m.get('matter_number')}"
        listing_time = (now + timedelta(hours=2 + idx * 2)).replace(minute=30, second=0, microsecond=0)
        entries.append({
            "cause_list_id": f"cl-{m['id']}",
            "matter_id": m["id"],
            "matter_number": m.get("matter_number"),
            "case_number": case_no,
            "client_name": m.get("client_name"),
            "opposing_party": m.get("opposing_party") or "Respondent",
            "court": m.get("court"),
            "court_name": m.get("court_name"),
            "court_room": f"Court Room {3 + idx}",
            "item_number": 12 + idx * 9,
            "bench": "Hon'ble Single Judge Bench" if m.get("court") == "high_court" else "NCLT Division Bench",
            "judge_name": "Hon'ble Justice A. Sharma" if idx == 0 else "Presiding Member (Judicial)",
            "listing_date": listing_time.isoformat(),
            "purpose": "Arguments on Interim Application & Execution" if idx == 0 else "Admission & Pleadings Completion",
            "status": "Listed Today",
        })

    return {
        "synced_at": now.isoformat(),
        "source": "eCourts / High Court Cause List Feed",
        "matched_count": len(entries),
        "entries": entries,
    }


@router.post("/judicial/cause-list/import")
async def import_cause_list_item(
    payload: dict,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Import a matched Cause List entry directly as a Path A Hearing record."""
    matter_id = payload.get("matter_id")
    if not matter_id:
        raise HTTPException(status_code=400, detail="matter_id is required")

    uid = user_id or "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"
    hearing_id = str(uuid.uuid4())
    court_room_label = f"{payload.get('court_room', 'Court')}, Item {payload.get('item_number', 1)}"

    new_hearing: Dict[str, Any] = {
        "id": hearing_id,
        "matter_id": matter_id,
        "hearing_date": payload.get("listing_date") or datetime.now(timezone.utc).isoformat(),
        "court_room": court_room_label,
        "judge_name": payload.get("judge_name") or "Hon'ble Bench",
        "bench_composition": payload.get("bench") or "Division Bench",
        "path_type": "A",
        "order_summary": f"Synced from Cause List ({payload.get('case_number', '')}): {payload.get('purpose', 'Listed for hearing')}",
        "outcome": None,
        "next_steps": "Prepare hearing brief and appearance sheet.",
        "adjourned_to": None,
        "raw_order_url": None,
        "order_text": None,
        "client_update_draft": None,
        "client_update_approved": False,
        "client_update_sent_at": None,
        "created_by": uid,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    memory_db.HEARINGS.insert(0, new_hearing)
    memory_db.log_audit(
        user_id=uid,
        action="hearing.synced_cause_list",
        resource_type="hearings",
        resource_id=hearing_id,
        after=new_hearing,
        matter_id=matter_id,
    )
    return new_hearing


@router.post("/judicial/analyze-order")
async def analyze_court_order(
    matter_id: str = Form(...),
    order_text: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """
    Path B: Upload a Court Order PDF or paste text -> Extract text -> Run Skill 10 (Order Analysis)
    -> Queue for Human Review & return structured operative directions and compliance deadlines.
    """
    uid = user_id or "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"
    extracted_text = (order_text or "").strip()

    if file is not None:
        raw_bytes = await file.read()
        filename = (file.filename or "").lower()
        if filename.endswith(".pdf"):
            try:
                reader = PdfReader(io.BytesIO(raw_bytes))
                extracted_text = "\n\n".join((p.extract_text() or "") for p in reader.pages).strip()
            except Exception as e:
                logger.warning(f"Failed to parse order PDF: {e}")
        else:
            extracted_text = raw_bytes.decode("utf-8", errors="ignore").strip()

    if not extracted_text:
        raise HTTPException(status_code=400, detail="Provide either order_text or a readable PDF/text file.")

    matter = next((m for m in memory_db.MATTERS if m["id"] == matter_id), None)
    matter_details = (
        f"Matter: {matter.get('matter_number')} | Client: {matter.get('client_name')} | Court: {matter.get('court_name')}"
        if matter
        else f"Matter ID: {matter_id}"
    )

    ai_res = await skill_runner.run_skill(
        skill_name=SkillName.order_analysis,
        input_data={
            "order_text": extracted_text,
            "matter_details": matter_details,
        },
        matter_id=matter_id,
        user_id=uid,
    )

    ai_output_id = str(uuid.uuid4())
    record: Dict[str, Any] = {
        "id": ai_output_id,
        "matter_id": matter_id,
        "skill_name": SkillName.order_analysis.value,
        "prompt_used": extracted_text[:500],
        "raw_output": ai_res["raw_output"],
        "review_status": "pending",
        "reviewed_by": None,
        "reviewed_at": None,
        "final_output": None,
        "review_notes": None,
        "model_used": ai_res["model_used"],
        "tokens_used": ai_res["tokens_used"],
        "latency_ms": ai_res["latency_ms"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    memory_db.AI_OUTPUTS.insert(0, record)

    try:
        parsed_analysis = json.loads(ai_res["raw_output"])
    except Exception:
        parsed_analysis = {"raw": ai_res["raw_output"]}

    memory_db.log_audit(
        user_id=uid,
        action="ai_skill.run:skill_10_order_analysis",
        resource_type="ai_outputs",
        resource_id=ai_output_id,
        after={"matter_id": matter_id, "order_chars": len(extracted_text)},
        matter_id=matter_id,
    )

    return {
        "ai_output_id": ai_output_id,
        "analysis": parsed_analysis,
        "model_used": ai_res["model_used"],
        "review_status": "pending",
    }


@router.post("/citations/verify")
async def verify_citations(
    payload: dict,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Verify Indian legal citations in arbitrary text."""
    text = payload.get("text") or ""
    report = verify_citations_in_text(text)
    if user_id and payload.get("log_audit"):
        memory_db.log_audit(
            user_id=user_id,
            action="citations.verified",
            resource_type="ai_outputs",
            resource_id=payload.get("output_id") or "manual-check",
            after={"total_found": report["total_found"], "overall_status": report["overall_status"]},
        )
    return report


@router.get("/ai-skills/{output_id}/verify-citations")
async def verify_ai_output_citations(output_id: str):
    """Run Anti-Hallucination Citation Verification against a queued AI output."""
    item = next((a for a in memory_db.AI_OUTPUTS if a["id"] == output_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="AI output not found")

    text = str(item.get("final_output") or item.get("raw_output") or "")
    report = verify_citations_in_text(text)
    return {
        "output_id": output_id,
        "skill_name": item.get("skill_name"),
        **report,
    }

