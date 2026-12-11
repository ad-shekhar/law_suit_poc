"""
Documents & Legal RAG Router — LegalOS Backend
Supports file upload (PDF/TXT extraction via pypdf), chunking, RAG query (Skill 05),
and clause deviation flagging (Skill 06).
"""
import io
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pypdf import PdfReader

from ..config import settings
from ..db import memory_db
from ..db.supabase import get_db
from ..middleware.auth import get_optional_user_id
from ..models import SkillName
from ..services.ai_skills import skill_runner

logger = logging.getLogger(__name__)
router = APIRouter()

UPLOAD_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "uploads"))
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _chunk_text(text: str, chunk_size: int = 1500, overlap: int = 250) -> List[str]:
    """Split text into overlapping chunks for RAG retrieval."""
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    if not cleaned:
        return []
    chunks: List[str] = []
    start = 0
    step = max(1, chunk_size - overlap)
    while start < len(cleaned):
        end = start + chunk_size
        chunks.append(cleaned[start:end])
        if end >= len(cleaned):
            break
        start += step
    return chunks


def _extract_text_from_bytes(content: bytes, filename: str) -> str:
    """Extract readable text from PDF or UTF-8 text/markdown files."""
    lower = (filename or "").lower()
    if lower.endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(content))
            pages = [page.extract_text() or "" for page in reader.pages]
            return "\n\n".join(p for p in pages if p.strip())
        except Exception as e:
            logger.warning(f"PDF text extraction failed for {filename}: {e}")
            return ""
    try:
        return content.decode("utf-8", errors="ignore")
    except Exception:
        return ""


def _enrich_document(doc: Dict[str, Any], db: Any) -> Dict[str, Any]:
    """Attach matter_number and client_name to a document dict."""
    matter_id = doc.get("matter_id")
    matter = next((m for m in memory_db.MATTERS if m["id"] == matter_id), None)
    if db is not None and not matter and matter_id:
        try:
            m_res = db.table("matters").select("*").eq("id", matter_id).execute()
            if m_res.data:
                matter = m_res.data[0]
        except Exception as e:
            logger.error(f"Database operation failed: {e}")
    enriched = dict(doc)
    enriched["matter"] = matter
    enriched["matter_number"] = matter.get("matter_number") if matter else "—"
    enriched["client_name"] = matter.get("client_name") if matter else "Matter"
    return enriched


@router.get("/documents")
async def list_documents(
    matter_id: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
):
    """List documents with optional filtering by matter_id, category, and search."""
    db = get_db()
    docs: List[Dict[str, Any]] = []

    if db is not None:
        try:
            query = db.table("documents").select("*")
            if matter_id:
                query = query.eq("matter_id", matter_id)
            if category and category != "All":
                query = query.eq("document_type", category)
            res = query.order("uploaded_at", desc=True).execute()
            docs = res.data or []
        except Exception as e:
            logger.error(f"Database operation failed: {e}")
            docs = list(memory_db.DOCUMENTS)
    else:
        docs = list(memory_db.DOCUMENTS)

    if db is None:
        if matter_id:
            docs = [d for d in docs if d.get("matter_id") == matter_id]
        if category and category != "All":
            docs = [d for d in docs if d.get("document_type") == category]

    enriched = [_enrich_document(d, db) for d in docs]

    if search:
        s = search.lower()
        enriched = [
            d
            for d in enriched
            if s in str(d.get("display_name", "")).lower()
            or s in str(d.get("client_name", "")).lower()
            or s in str(d.get("matter_number", "")).lower()
            or s in str(d.get("extracted_text", "")).lower()
        ]

    return enriched


@router.get("/documents/{doc_id}")
async def get_document(doc_id: str):
    """Get document details and extracted text."""
    db = get_db()
    if db is not None:
        try:
            res = db.table("documents").select("*").eq("id", doc_id).execute()
            if res.data:
                return _enrich_document(res.data[0], db)
        except Exception as e:
            logger.error(f"Database operation failed: {e}")

    doc = next((d for d in memory_db.DOCUMENTS if d["id"] == doc_id), None)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return _enrich_document(doc, db)


@router.post("/documents/upload")
async def upload_document(
    matter_id: str = Form(...),
    display_name: str = Form(...),
    document_type: str = Form("Contract"),
    is_confidential: bool = Form(False),
    raw_text: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Upload a document file (PDF/TXT) or raw text, extract chunks, and index for RAG."""
    doc_id = str(uuid.uuid4())
    extracted_text = (raw_text or "").strip()
    file_size = len(extracted_text.encode("utf-8")) if extracted_text else 0
    mime_type = "text/plain"
    file_url = f"/uploads/{doc_id}.txt"

    if file is not None:
        content = await file.read()
        file_size = len(content)
        mime_type = file.content_type or "application/octet-stream"
        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", file.filename or f"{doc_id}.bin")
        dest_path = os.path.join(UPLOAD_DIR, f"{doc_id}_{safe_name}")
        with open(dest_path, "wb") as f:
            f.write(content)
        file_url = f"/uploads/{doc_id}_{safe_name}"
        file_text = _extract_text_from_bytes(content, file.filename or safe_name)
        if file_text:
            extracted_text = file_text

    if not extracted_text:
        extracted_text = f"Indexed legal document: {display_name} (Category: {document_type})."

    chunks = _chunk_text(extracted_text)
    now_iso = datetime.now(timezone.utc).isoformat()
    uid = user_id or "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"

    new_doc: Dict[str, Any] = {
        "id": doc_id,
        "matter_id": matter_id,
        "document_type": document_type,
        "display_name": display_name,
        "file_url": file_url,
        "file_size": file_size,
        "mime_type": mime_type,
        "is_confidential": is_confidential,
        "embedding_status": "done",
        "chunk_count": len(chunks),
        "extracted_text": extracted_text,
        "chunks": chunks,
        "uploaded_by": uid,
        "uploaded_at": now_iso,
    }

    db = get_db()
    if db is not None:
        try:
            db_record = {
                k: v
                for k, v in new_doc.items()
                if k not in ("extracted_text", "chunks", "is_confidential")
            }
            db.table("documents").insert(db_record).execute()
            db.table("audit_logs").insert({
                "firm_id": settings.default_firm_id,
                "user_id": uid,
                "user_role": "associate",
                "action": "document.uploaded",
                "resource_type": "documents",
                "resource_id": doc_id,
                "matter_id": matter_id,
                "after_state": {"display_name": display_name, "chunk_count": len(chunks)},
            }).execute()
        except Exception as e:
            logger.error(f"Database operation failed: {e}")

    memory_db.DOCUMENTS.insert(0, new_doc)
    memory_db.log_audit(
        user_id=uid,
        action="document.uploaded",
        resource_type="documents",
        resource_id=doc_id,
        after={"display_name": display_name, "document_type": document_type, "chunk_count": len(chunks)},
        matter_id=matter_id,
    )

    return _enrich_document(new_doc, db)


@router.post("/documents/query")
async def query_documents_rag(
    payload: dict,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """
    RAG Search over indexed matter documents using chunk scoring + AI Skill 05.
    """
    query_text = (payload.get("query") or "").strip()
    matter_id = payload.get("matter_id")
    if not query_text:
        raise HTTPException(status_code=400, detail="query is required")

    uid = user_id or "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"
    candidate_docs = [
        d for d in memory_db.DOCUMENTS if not matter_id or d.get("matter_id") == matter_id
    ]
    if not candidate_docs:
        candidate_docs = list(memory_db.DOCUMENTS)

    # Score chunks by query token overlap
    query_tokens = {w for w in re.findall(r"[a-z0-9]{3,}", query_text.lower())}
    scored_chunks: List[tuple[int, str, str]] = []
    for d in candidate_docs:
        chunks = d.get("chunks") or _chunk_text(d.get("extracted_text", ""))
        for ch in chunks:
            ch_lower = ch.lower()
            score = sum(1 for tok in query_tokens if tok in ch_lower)
            scored_chunks.append((score, d.get("display_name", "Document"), ch))

    scored_chunks.sort(key=lambda x: x[0], reverse=True)
    top_chunks = scored_chunks[:4]
    context_text = "\n\n".join(
        f"[{doc_title}]: {chunk}" for _, doc_title, chunk in top_chunks
    ) or "No indexed documents available."

    target_matter_id = matter_id or (candidate_docs[0]["matter_id"] if candidate_docs else "m1-rajesh-kumar")
    matter = next((m for m in memory_db.MATTERS if m["id"] == target_matter_id), None)
    matter_context = (
        f"Matter: {matter['matter_number']} | Client: {matter['client_name']} | Court: {matter['court_name']}"
        if matter
        else "Firm Document Repository"
    )

    ai_res = await skill_runner.run_skill(
        skill_name=SkillName.document_query,
        input_data={
            "query": query_text,
            "document_text": context_text,
            "matter_context": matter_context,
        },
        matter_id=target_matter_id,
        user_id=uid,
    )

    ai_output_id = str(uuid.uuid4())
    record = {
        "id": ai_output_id,
        "matter_id": target_matter_id,
        "skill_name": SkillName.document_query.value,
        "prompt_used": query_text,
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
    memory_db.log_audit(
        user_id=uid,
        action="ai_skill.run:skill_05_document_query",
        resource_type="ai_outputs",
        resource_id=ai_output_id,
        after={"query": query_text, "chunks_used": len(top_chunks)},
        matter_id=target_matter_id,
    )

    return {
        "ai_output_id": ai_output_id,
        "raw_output": ai_res["raw_output"],
        "model_used": ai_res["model_used"],
        "matched_sources": [
            {"document": doc_title, "excerpt": chunk[:220]} for _, doc_title, chunk in top_chunks
        ],
    }


@router.post("/documents/{doc_id}/analyze-deviations")
async def analyze_document_deviations(
    doc_id: str,
    user_id: Optional[str] = Depends(get_optional_user_id),
):
    """Run Skill 06 (Deviation Flagging) against a specific document's text."""
    doc = next((d for d in memory_db.DOCUMENTS if d["id"] == doc_id), None)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    uid = user_id or "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"
    matter_id = doc["matter_id"]
    matter = next((m for m in memory_db.MATTERS if m["id"] == matter_id), None)
    matter_context = (
        f"Matter: {matter['matter_number']} | Client: {matter['client_name']}"
        if matter
        else matter_id
    )

    ai_res = await skill_runner.run_skill(
        skill_name=SkillName.deviation_flagging,
        input_data={
            "document_text": doc.get("extracted_text") or doc.get("display_name"),
            "matter_context": matter_context,
        },
        matter_id=matter_id,
        user_id=uid,
    )

    ai_output_id = str(uuid.uuid4())
    record = {
        "id": ai_output_id,
        "matter_id": matter_id,
        "skill_name": SkillName.deviation_flagging.value,
        "prompt_used": f"Deviation analysis for {doc['display_name']}",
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
    memory_db.log_audit(
        user_id=uid,
        action="ai_skill.run:skill_06_deviation_flagging",
        resource_type="ai_outputs",
        resource_id=ai_output_id,
        after={"document_id": doc_id, "document_name": doc["display_name"]},
        matter_id=matter_id,
    )

    return record

