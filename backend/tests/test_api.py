"""
LegalOS Backend API Test Suite
Tests all core modules: Auth, Matters, Strategy, Hearings, Invoices, AI Skills, and Audit.
"""
import pytest
from fastapi.testclient import TestClient
import sys
import os

# Ensure backend root is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from main import app
from src.db import memory_db

client = TestClient(app)

FOUNDER_ID = "a1c5d96a-04bd-449e-8c38-89c0a6b7d5a5"


def test_health_check():
    """Verify system health endpoint."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "LegalOS API" in data["service"]


def test_user_login_jwt():
    """Verify demo login issues a valid JWT token."""
    response = client.post(
        "/api/v1/users/login",
        json={"email": "founder@legalos.dev", "password": "demo1234"}
    )
    assert response.status_code == 200
    data = response.json()
    assert "token" in data
    assert data["user"]["email"] == "founder@legalos.dev"
    assert data["user"]["role"] == "founder"


def test_list_and_create_matters():
    """Verify listing and creating matters."""
    # List matters
    res = client.get("/api/v1/matters", headers={"X-User-Id": FOUNDER_ID})
    assert res.status_code == 200
    matters = res.json()
    assert isinstance(matters, list)
    assert len(matters) >= 2

    # Create new matter
    new_matter = {
        "client_name": "Test Test Corp",
        "client_email": "test@testcorp.in",
        "case_type": "arbitration",
        "court": "high_court",
        "court_name": "Delhi High Court",
        "brief_facts": "Arbitration dispute regarding supply contract payment default.",
        "relief_sought": "Recovery of ₹1.2 Cr",
        "status": "intake"
    }
    create_res = client.post("/api/v1/matters", json=new_matter, headers={"X-User-Id": FOUNDER_ID})
    assert create_res.status_code == 200
    created = create_res.json()
    assert created["client_name"] == "Test Test Corp"
    assert "LOS-" in created["matter_number"]


def test_strategy_notes():
    """Verify strategy note read and lock."""
    matter_id = "m1-rajesh-kumar"
    res = client.get(f"/api/v1/matters/{matter_id}/strategy")
    assert res.status_code == 200
    note = res.json()
    assert note["matter_id"] == matter_id


def test_hearings_and_client_update():
    """Verify logging a hearing and approving client update."""
    matter_id = "m1-rajesh-kumar"
    hearing_payload = {
        "court_room": "Court 3, Item 12",
        "judge_name": "Hon'ble Justice Singh",
        "bench_composition": "Single Bench",
        "order_summary": "Arguments heard. Notice issued returnable in 3 weeks.",
        "outcome": "Notice issued",
        "next_steps": "File affidavit of service.",
        "adjourned_to": "2024-04-15T10:30:00Z"
    }

    log_res = client.post(
        f"/api/v1/matters/{matter_id}/hearings",
        json=hearing_payload,
        headers={"X-User-Id": FOUNDER_ID}
    )
    assert log_res.status_code == 200
    hearing = log_res.json()
    assert hearing["matter_id"] == matter_id
    assert hearing["client_update_draft"] is not None

    # Approve update
    approve_res = client.post(
        f"/api/v1/hearings/{hearing['id']}/client-update/approve",
        headers={"X-User-Id": FOUNDER_ID}
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["client_update_approved"] is True


def test_invoices_workflow():
    """Verify invoice generation and approval workflow."""
    matter_id = "m1-rajesh-kumar"
    inv_payload = {
        "milestone_name": "Interim Hearing Appearance",
        "description": "Fee for appearance on admission hearing",
        "amount": 75000.0
    }

    create_res = client.post(
        f"/api/v1/matters/{matter_id}/invoices",
        json=inv_payload,
        headers={"X-User-Id": FOUNDER_ID}
    )
    assert create_res.status_code == 200
    inv = create_res.json()
    assert inv["amount"] == 75000.0
    assert inv["total_amount"] == 75000.0 * 1.18

    # Approve invoice
    app_res = client.post(
        f"/api/v1/invoices/{inv['id']}/approve",
        headers={"X-User-Id": FOUNDER_ID}
    )
    assert app_res.status_code == 200
    assert app_res.json()["status"] == "sent"


def test_ai_skills_execution_and_review():
    """Verify AI skills execution with context auto-hydration and human review."""
    matter_id = "m1-rajesh-kumar"
    run_res = client.post(
        "/api/v1/ai-skills/run",
        json={
            "skill_name": "skill_04_engagement_letter",
            "matter_id": matter_id,
            "input_data": {}
        },
        headers={"X-User-Id": FOUNDER_ID}
    )
    assert run_res.status_code == 200
    ai_output = run_res.json()
    assert ai_output["review_status"] == "pending"
    assert ai_output["raw_output"] is not None

    # Review AI output (Approve)
    rev_res = client.post(
        f"/api/v1/ai-skills/{ai_output['id']}/review",
        json={"review_status": "approved", "review_notes": "Terms reviewed by Senior Advocate"},
        headers={"X-User-Id": FOUNDER_ID}
    )
    assert rev_res.status_code == 200
    assert rev_res.json()["review_status"] == "approved"


def test_audit_logs_and_csv():
    """Verify audit trail logging and CSV export."""
    res = client.get("/api/v1/audit", headers={"X-User-Id": FOUNDER_ID})
    assert res.status_code == 200
    logs = res.json()
    assert len(logs) > 0

    export_res = client.get("/api/v1/audit/export")
    assert export_res.status_code == 200
    assert "text/csv" in export_res.headers.get("content-type", "")


def test_documents_upload_rag_and_deviations():
    """Verify document upload, chunking, RAG query (Skill 05), and deviation analysis."""
    # 1. List seeded documents
    list_res = client.get("/api/v1/documents")
    assert list_res.status_code == 200
    assert len(list_res.json()) >= 3

    # 2. Upload new text document
    upload_res = client.post(
        "/api/v1/documents/upload",
        data={
            "matter_id": "m1-rajesh-kumar",
            "display_name": "Vendor Indemnity Addendum",
            "document_type": "Contract",
            "is_confidential": "true",
            "raw_text": "Clause 9: Vendor liability is unilaterally capped at INR 5,00,000. Governing courts at Bengaluru.",
        },
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert upload_res.status_code == 200
    doc = upload_res.json()
    assert doc["chunk_count"] >= 1

    # 3. RAG query
    rag_res = client.post(
        "/api/v1/documents/query",
        json={"query": "What is the arbitration seat and liability cap?", "matter_id": "m1-rajesh-kumar"},
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert rag_res.status_code == 200
    rag_data = rag_res.json()
    assert len(rag_data["matched_sources"]) > 0
    assert rag_data["raw_output"] is not None

    # 4. Deviation flagging
    dev_res = client.post(
        f"/api/v1/documents/{doc['id']}/analyze-deviations",
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert dev_res.status_code == 200
    assert dev_res.json()["skill_name"] == "skill_06_deviation_flagging"


def test_clients_team_settings_search_notifications():
    """Verify Clients CRM, Team, Settings, Cmd+K Search, Notifications, and Dashboard Revenue."""
    # Clients
    c_res = client.get("/api/v1/clients")
    assert c_res.status_code == 200
    assert len(c_res.json()) >= 2

    c_create = client.post(
        "/api/v1/clients",
        json={"name": "Vikram Malhotra", "company": "Malhotra Logistics", "email": "vikram@malhotra.in"},
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert c_create.status_code == 200
    assert c_create.json()["company"] == "Malhotra Logistics"

    # Team
    t_res = client.get("/api/v1/team")
    assert t_res.status_code == 200
    assert len(t_res.json()) >= 5

    # Settings
    s_get = client.get("/api/v1/settings")
    assert s_get.status_code == 200
    assert "active_model" in s_get.json()

    # Global Search
    q_res = client.get("/api/v1/search?q=Rajesh")
    assert q_res.status_code == 200
    assert len(q_res.json()["matters"]) >= 1

    # Notifications
    n_res = client.get("/api/v1/notifications")
    assert n_res.status_code == 200
    assert "items" in n_res.json()

    # Dashboard Revenue Snapshot
    d_res = client.get("/api/v1/dashboard/summary", headers={"X-User-Id": FOUNDER_ID})
    assert d_res.status_code == 200
    assert "revenue_snapshot" in d_res.json()
    assert d_res.json()["revenue_snapshot"]["billed"] > 0


def test_judicial_cause_list_order_and_citations():
    """Verify Path A Cause List Sync, Path B Order Analysis, and Anti-Hallucination Citation Verifier."""
    # Path A: Cause List
    cl_res = client.get("/api/v1/judicial/cause-list")
    assert cl_res.status_code == 200
    entries = cl_res.json()["entries"]
    assert len(entries) >= 2

    imp_res = client.post(
        "/api/v1/judicial/cause-list/import",
        json=entries[0],
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert imp_res.status_code == 200
    assert imp_res.json()["path_type"] == "A"

    # Path B: Court Order Analyzer
    ord_res = client.post(
        "/api/v1/judicial/analyze-order",
        data={
            "matter_id": "m1-rajesh-kumar",
            "order_text": "Respondent directed to file affidavit of assets in Form 16A Appendix E CPC within 2 weeks.",
        },
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert ord_res.status_code == 200
    assert ord_res.json()["review_status"] == "pending"

    # Citation Verifier
    cite_res = client.post(
        "/api/v1/citations/verify",
        json={
            "text": "Reliance placed on (2019) 17 SCC 382 and (2018) 6 SCC 287 and (2099) 1 SCC 999.",
            "log_audit": True,
        },
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert cite_res.status_code == 200
    report = cite_res.json()
    assert report["verified_count"] == 2
    assert report["unverified_count"] == 1
    assert report["overall_status"] == "high_risk"


def test_invoice_mark_paid():
    """Verify invoice mark-paid lifecycle transition."""
    paid_res = client.post(
        "/api/v1/invoices/inv2/mark-paid",
        json={"payment_reference": "UTR-TEST-9988"},
        headers={"X-User-Id": FOUNDER_ID},
    )
    assert paid_res.status_code == 200
    assert paid_res.json()["status"] == "paid"
    assert paid_res.json()["payment_reference"] == "UTR-TEST-9988"


def test_bearer_jwt_auth_password_reset_and_client_portal():
    """Verify Authorization: Bearer JWT works without X-User-Id, plus password reset and client role scoping."""
    login_res = client.post(
        "/api/v1/users/login",
        json={"email": "client@legalos.dev", "password": "demo1234"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["token"]

    # Call protected endpoint using ONLY Bearer token (no X-User-Id)
    sum_res = client.get("/api/v1/dashboard/summary", headers={"Authorization": f"Bearer {token}"})
    assert sum_res.status_code == 200
    assert sum_res.json()["role"] == "client"

    # Client sees their own matter via Bearer token
    m_res = client.get("/api/v1/matters", headers={"Authorization": f"Bearer {token}"})
    assert m_res.status_code == 200
    assert len(m_res.json()) >= 1
    assert any("Rajesh Kumar" in m["client_name"] for m in m_res.json())

    # Password reset request
    reset_res = client.post(
        "/api/v1/users/request-password-reset",
        json={"email": "founder@legalos.dev"},
    )
    assert reset_res.status_code == 200
    assert reset_res.json()["status"] == "sent"


def test_multi_agent_pleading_vakalatnama_and_strategy_export():
    """Verify 4-stage pleading bundle workflow, Vakalatnama + eSign, and Strategy export HTML."""
    login_res = client.post(
        "/api/v1/users/login",
        json={"email": "founder@legalos.dev", "password": "demo1234"},
    )
    token = login_res.json()["token"]
    auth_headers = {"Authorization": f"Bearer {token}"}

    # 1. 4-Stage Pleading Pipeline
    wf_res = client.post(
        "/api/v1/workflows/draft-pleading",
        json={"matter_id": "m1-rajesh-kumar", "petition_type": "Section 9 Interim Application"},
        headers=auth_headers,
    )
    assert wf_res.status_code == 200
    wf_data = wf_res.json()
    assert len(wf_data["stages"]) == 4
    assert wf_data["human_review_required"] is True

    # 2. Vakalatnama + Aadhaar eSign
    vak_res = client.post(
        "/api/v1/workflows/vakalatnama",
        json={"matter_id": "m1-rajesh-kumar"},
        headers=auth_headers,
    )
    assert vak_res.status_code == 200
    esign_id = vak_res.json()["esign_id"]
    assert "VAKALATNAMA" in vak_res.json()["vakalatnama_html"]

    sign_res = client.post(
        f"/api/v1/workflows/esign/{esign_id}/complete",
        json={"signer_name": "Rajesh Kumar"},
        headers=auth_headers,
    )
    assert sign_res.status_code == 200
    assert sign_res.json()["esign_status"] == "signed"

    # 3. Strategy Note Export HTML
    exp_res = client.get("/api/v1/matters/m1-rajesh-kumar/strategy/export")
    assert exp_res.status_code == 200
    assert "Strategy Note" in exp_res.text

