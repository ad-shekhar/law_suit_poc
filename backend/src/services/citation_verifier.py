"""
Citation Verification & Anti-Hallucination Engine — LegalOS
Extracts and verifies Indian legal citations (SCC, AIR, SCR, DLT, SCC OnLine)
against known verified precedent records and structural reporter rules.
"""
import re
from typing import Any, Dict, List

VERIFIED_PRECEDENTS: List[Dict[str, Any]] = [
    {
        "case_name": "Hindustan Construction Co. Ltd. v. Union of India",
        "citation": "(2019) 17 SCC 382",
        "court": "Supreme Court of India",
        "year": 2019,
        "topic": "Arbitration — Section 36 enforcement & automatic stay",
    },
    {
        "case_name": "BCCI v. Kochi Cricket Pvt. Ltd.",
        "citation": "(2018) 6 SCC 287",
        "court": "Supreme Court of India",
        "year": 2018,
        "topic": "Arbitration — Prospective/retrospective effect of 2015 Amendment",
    },
    {
        "case_name": "Ssangyong Engineering & Construction Co. Ltd. v. NHAI",
        "citation": "(2019) 15 SCC 131",
        "court": "Supreme Court of India",
        "year": 2019,
        "topic": "Arbitration — Narrowed Section 34 public policy grounds",
    },
    {
        "case_name": "Swiss Ribbons Pvt. Ltd. v. Union of India",
        "citation": "(2019) 4 SCC 17",
        "court": "Supreme Court of India",
        "year": 2019,
        "topic": "IBC 2016 — Constitutional validity & operational vs financial creditors",
    },
    {
        "case_name": "Innoventive Industries Ltd. v. ICICI Bank",
        "citation": "(2018) 1 SCC 407",
        "court": "Supreme Court of India",
        "year": 2018,
        "topic": "IBC 2016 — Section 7 admission threshold",
    },
    {
        "case_name": "Mobilox Innovations Pvt. Ltd. v. Kirusa Software Pvt. Ltd.",
        "citation": "(2018) 1 SCC 353",
        "court": "Supreme Court of India",
        "year": 2018,
        "topic": "IBC 2016 — Section 8/9 pre-existing dispute test",
    },
    {
        "case_name": "Sri Krishna Agencies v. State of A.P.",
        "citation": "(2009) 1 SCC 69",
        "court": "Supreme Court of India",
        "year": 2009,
        "topic": "Arbitration & NI Act — Simultaneous Section 138 and arbitration proceedings",
    },
    {
        "case_name": "D. Purushotama Reddy v. K. Sateesh",
        "citation": "(2008) 8 SCC 505",
        "court": "Supreme Court of India",
        "year": 2008,
        "topic": "Civil Suit & Section 138 NI Act — Concurrent remedies",
    },
    {
        "case_name": "Bhandari Engineers & Builders Pvt. Ltd. v. Maharia Raj Joint Venture",
        "citation": "2020 SCC OnLine Del 1969",
        "court": "Delhi High Court",
        "year": 2020,
        "topic": "Execution — Asset affidavit disclosure under Order XXI CPC",
    },
]

# Regex patterns for common Indian legal citation formats
CITATION_PATTERNS = [
    re.compile(r"\(\d{4}\)\s+\d+\s+SCC\s+\d+"),
    re.compile(r"AIR\s+\d{4}\s+[A-Z]{2,5}\s+\d+"),
    re.compile(r"\d{4}\s+SCC\s+OnLine\s+[A-Za-z]+\s+\d+"),
    re.compile(r"\(\d{4}\)\s+\d+\s+SCR\s+\d+"),
    re.compile(r"\d{4}\s+\(\d+\)\s+DLT\s+\d+"),
]


def verify_citations_in_text(text: str) -> Dict[str, Any]:
    """
    Scan text for Indian legal citations and return a structured verification report.
    """
    if not text:
        return {
            "total_found": 0,
            "verified_count": 0,
            "needs_check_count": 0,
            "unverified_count": 0,
            "overall_status": "clean",
            "citations": [],
        }

    found_citations: List[str] = []
    for pattern in CITATION_PATTERNS:
        for match in pattern.findall(text):
            if match not in found_citations:
                found_citations.append(match)

    # Also detect case name mentions against known precedents even without formal reporter string
    lowered_text = text.lower()
    results: List[Dict[str, Any]] = []
    matched_known = set()

    for cite in found_citations:
        known = next((p for p in VERIFIED_PRECEDENTS if p["citation"].lower() == cite.lower()), None)
        if known:
            matched_known.add(known["citation"])
            results.append({
                "citation": cite,
                "case_name": known["case_name"],
                "court": known["court"],
                "status": "verified",
                "confidence": 0.98,
                "note": f"Matched in Verified Precedent Index ({known['topic']})",
            })
        else:
            # Check year sanity (between 1950 and 2030)
            year_match = re.search(r"(19\d{2}|20\d{2})", cite)
            year_val = int(year_match.group(1)) if year_match else 0
            if 1950 <= year_val <= 2027:
                results.append({
                    "citation": cite,
                    "case_name": "Reporter string valid — cross-check SCC/Kanoon",
                    "court": "Indian Judiciary",
                    "status": "needs_check",
                    "confidence": 0.65,
                    "note": "Valid reporter format, not in local cache — human advocate must verify volume & page.",
                })
            else:
                results.append({
                    "citation": cite,
                    "case_name": "Suspicious / Future Year Citation",
                    "court": "Unknown",
                    "status": "unverified_flag",
                    "confidence": 0.15,
                    "note": "Potential hallucination: anomalous reporter year or format.",
                })

    # Add partial name matches if case name is cited without exact reporter string
    for p in VERIFIED_PRECEDENTS:
        if p["citation"] not in matched_known:
            short_name = p["case_name"].split(" v. ")[0].lower()
            if len(short_name) > 5 and short_name in lowered_text:
                results.append({
                    "citation": p["citation"],
                    "case_name": p["case_name"],
                    "court": p["court"],
                    "status": "needs_check",
                    "confidence": 0.78,
                    "note": "Case name referenced without full reporter citation; suggested citation attached for verification.",
                })

    verified_count = sum(1 for r in results if r["status"] == "verified")
    needs_check_count = sum(1 for r in results if r["status"] == "needs_check")
    unverified_count = sum(1 for r in results if r["status"] == "unverified_flag")

    if unverified_count > 0:
        overall_status = "high_risk"
    elif needs_check_count > 0:
        overall_status = "verification_required"
    elif verified_count > 0:
        overall_status = "verified"
    else:
        overall_status = "clean"

    return {
        "total_found": len(results),
        "verified_count": verified_count,
        "needs_check_count": needs_check_count,
        "unverified_count": unverified_count,
        "overall_status": overall_status,
        "citations": results,
    }

