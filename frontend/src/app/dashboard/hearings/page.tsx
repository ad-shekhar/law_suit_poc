"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar, Plus, Clock, Scale, Send, Sparkles,
  RefreshCw, FileText, X, CheckCircle, Upload
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Hearing, Matter } from "@/lib/types";
import { format } from "date-fns";
import toast from "react-hot-toast";
import LogHearingModal from "@/components/LogHearingModal";

export default function HearingsPage() {
  const queryClient = useQueryClient();
  const [showLogModal, setShowLogModal] = useState(false);

  // Path A: Cause List Sync state
  const [showCauseListModal, setShowCauseListModal] = useState(false);
  const [causeList, setCauseList] = useState<any>(null);
  const [syncingCauseList, setSyncingCauseList] = useState(false);

  // Path B: Order Analysis (Skill 10) state
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderMatterId, setOrderMatterId] = useState("m1-rajesh-kumar");
  const [orderText, setOrderText] = useState("");
  const [orderFile, setOrderFile] = useState<File | null>(null);
  const [orderAnalysis, setOrderAnalysis] = useState<any>(null);
  const [analyzingOrder, setAnalyzingOrder] = useState(false);

  const { data: hearings = [], isLoading } = useQuery({
    queryKey: ["allHearings"],
    queryFn: () => api.getHearings(),
  });

  const { data: matters = [] } = useQuery({
    queryKey: ["matters"],
    queryFn: () => api.getMatters(),
  });

  const now = new Date();
  const upcoming = hearings.filter((h: Hearing) => new Date(h.hearing_date) >= now);
  const past = hearings.filter((h: Hearing) => new Date(h.hearing_date) < now);

  const handleApproveUpdate = async (hearingId: string) => {
    try {
      await api.approveClientUpdate(hearingId);
      toast.success("Client update email approved and marked as dispatched!");
      queryClient.invalidateQueries({ queryKey: ["allHearings"] });
    } catch (err: any) {
      toast.error(err.message || "Failed to approve client update");
    }
  };

  const handleOpenCauseList = async () => {
    setShowCauseListModal(true);
    setSyncingCauseList(true);
    try {
      const data = await api.getCauseList();
      setCauseList(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to sync cause list");
    } finally {
      setSyncingCauseList(false);
    }
  };

  const handleImportCauseItem = async (entry: any) => {
    try {
      await api.importCauseListItem(entry);
      toast.success(`Imported ${entry.case_number} (Item ${entry.item_number}) into Hearings!`);
      queryClient.invalidateQueries({ queryKey: ["allHearings"] });
    } catch (err: any) {
      toast.error(err.message || "Failed to import cause list entry");
    }
  };

  const handleAnalyzeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderText.trim() && !orderFile) {
      return toast.error("Paste order text or attach a court order PDF.");
    }
    setAnalyzingOrder(true);
    setOrderAnalysis(null);
    try {
      const formData = new FormData();
      formData.append("matter_id", orderMatterId);
      if (orderText.trim()) formData.append("order_text", orderText);
      if (orderFile) formData.append("file", orderFile);

      const res = await api.analyzeCourtOrder(formData);
      setOrderAnalysis(res.analysis);
      toast.success("Court order analyzed (Skill 10) & queued for review!");
    } catch (err: any) {
      toast.error(err.message || "Order analysis failed");
    } finally {
      setAnalyzingOrder(false);
    }
  };

  if (isLoading) {
    return <div style={{ padding: 40, textAlign: "center" }}>Loading hearings...</div>;
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 4 }}>Hearings & Cause List</h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>
            {upcoming.length} upcoming · {past.length} completed · Paths A (eCourts), B (Order OCR), & C (Manual)
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            onClick={handleOpenCauseList}
            className="btn-secondary"
            style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 16px" }}
          >
            <RefreshCw size={14} color="var(--accent-cyan)" /> Sync Cause List (Path A)
          </button>
          <button
            onClick={() => setShowOrderModal(true)}
            className="btn-secondary"
            style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 16px" }}
          >
            <FileText size={14} color="var(--accent-gold)" /> Analyze Order (Path B)
          </button>
          <button
            onClick={() => setShowLogModal(true)}
            className="btn-primary"
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px" }}
          >
            <Plus size={16} /> Log Hearing
          </button>
        </div>
      </div>

      <h2 style={{ fontSize: 14, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 16 }}>
        Upcoming
      </h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 32 }}>
        {upcoming.length === 0 ? (
          <div style={{ color: "var(--text-muted)", fontSize: 14, padding: "20px 0" }}>No upcoming hearings.</div>
        ) : (
          upcoming.map((h: Hearing, i: number) => (
            <motion.div
              key={h.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              className="card"
              style={{ padding: "18px 24px", display: "flex", alignItems: "center", gap: 20 }}
            >
              <div style={{
                textAlign: "center", minWidth: 56, padding: "10px",
                background: "rgba(79,70,229,0.1)", border: "1px solid rgba(79,70,229,0.2)", borderRadius: 10
              }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: "var(--accent-indigo)", lineHeight: 1 }}>
                  {new Date(h.hearing_date).getDate()}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {new Date(h.hearing_date).toLocaleDateString("en-IN", { month: "short" })}
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{h.matter?.client_name || "Matter"}</span>
                  <span className="badge badge-ai" style={{ fontSize: 10 }}>Path {h.path_type || "C"}</span>
                </div>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13, color: "var(--text-muted)" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}><Scale size={12} />{h.matter?.court_name || h.court_room || "Court"}</span>
                  <span>·</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}><Clock size={12} />{format(new Date(h.hearing_date), "hh:mm a")}</span>
                  <span>·</span>
                  <span>{h.judge_name || "—"}</span>
                </div>
              </div>
              <span className="font-mono" style={{ fontSize: 12, color: "var(--accent-indigo)" }}>{h.matter?.matter_number || "—"}</span>
            </motion.div>
          ))
        )}
      </div>

      <h2 style={{ fontSize: 14, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 16 }}>
        Past Hearings
      </h2>
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Date</th><th>Matter</th><th>Court</th><th>Outcome</th><th>Client Update</th>
            </tr>
          </thead>
          <tbody>
            {past.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: "20px 0", color: "var(--text-muted)" }}>No past hearings found.</td>
              </tr>
            ) : (
              past.map((h: Hearing, i: number) => (
                <motion.tr key={h.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }}>
                  <td className="font-mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {new Date(h.hearing_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{h.matter?.client_name || "Matter"}</div>
                    <div className="font-mono" style={{ fontSize: 11, color: "var(--accent-indigo)" }}>{h.matter?.matter_number || "—"}</div>
                  </td>
                  <td style={{ fontSize: 13, color: "var(--text-secondary)" }}>{h.matter?.court_name || h.court_room || "Court"}</td>
                  <td style={{ fontSize: 13 }}>{h.outcome || "—"}</td>
                  <td>
                    {h.client_update_approved ? (
                      <span className="badge badge-approved" style={{ fontSize: 10, display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Send size={10} /> Dispatched
                      </span>
                    ) : (
                      <button
                        onClick={() => handleApproveUpdate(h.id)}
                        className="btn-gold"
                        style={{ padding: "4px 8px", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 4 }}
                      >
                        <Sparkles size={10} /> Approve Draft
                      </button>
                    )}
                  </td>
                </motion.tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Path A: Cause List Sync Modal */}
      <AnimatePresence>
        {showCauseListModal && (
          <div style={{
            position: "fixed", inset: 0, zIndex: 105,
            background: "rgba(0, 0, 0, 0.75)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="card"
              style={{ width: "100%", maxWidth: 680, maxHeight: "85vh", overflowY: "auto", padding: 28, position: "relative" }}
            >
              <button
                onClick={() => setShowCauseListModal(false)}
                style={{ position: "absolute", top: 18, right: 18, background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
              <h2 style={{ fontSize: 19, fontWeight: 800, marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
                <RefreshCw size={18} color="var(--accent-cyan)" /> eCourts Daily Cause List Sync (Path A)
              </h2>
              <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 18 }}>
                {causeList?.source || "Matched active matters across Delhi High Court, Supreme Court, and NCLT."}
              </p>

              {syncingCauseList ? (
                <div style={{ padding: 30, textAlign: "center", color: "var(--text-muted)" }}>Syncing daily cause list...</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {(causeList?.entries || []).map((entry: any) => (
                    <div
                      key={entry.cause_list_id}
                      style={{
                        padding: 16, borderRadius: 10, border: "1px solid var(--border)",
                        background: "rgba(255,255,255,0.02)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                          <span className="font-mono badge badge-ai" style={{ fontSize: 10 }}>Item #{entry.item_number}</span>
                          <span style={{ fontWeight: 700, fontSize: 14 }}>{entry.case_number}</span>
                          <span className="font-mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>{entry.matter_number}</span>
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{entry.client_name} vs {entry.opposing_party}</div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                          {entry.court_name} · {entry.court_room} · {entry.judge_name}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--accent-cyan)", marginTop: 4 }}>{entry.purpose}</div>
                      </div>
                      <button
                        onClick={() => handleImportCauseItem(entry)}
                        className="btn-primary"
                        style={{ padding: "8px 14px", fontSize: 12, flexShrink: 0, display: "flex", alignItems: "center", gap: 5 }}
                      >
                        <CheckCircle size={13} /> Import
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Path B: Court Order Analyzer Modal (Skill 10) */}
      <AnimatePresence>
        {showOrderModal && (
          <div style={{
            position: "fixed", inset: 0, zIndex: 105,
            background: "rgba(0, 0, 0, 0.75)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="card"
              style={{ width: "100%", maxWidth: 680, maxHeight: "88vh", overflowY: "auto", padding: 28, position: "relative" }}
            >
              <button
                onClick={() => setShowOrderModal(false)}
                style={{ position: "absolute", top: 18, right: 18, background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
              <h2 style={{ fontSize: 19, fontWeight: 800, marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
                <FileText size={18} color="var(--accent-gold)" /> Court Order OCR & Analyzer (Path B · Skill 10)
              </h2>
              <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
                Upload a certified order PDF or paste order text to extract operative directions and compliance deadlines.
              </p>

              <form onSubmit={handleAnalyzeOrder} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Matter</label>
                  <select
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    value={orderMatterId}
                    onChange={(e) => setOrderMatterId(e.target.value)}
                  >
                    {matters.map((m: Matter) => (
                      <option key={m.id} value={m.id}>{m.matter_number} — {m.client_name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Upload Order PDF (Optional)</label>
                  <label style={{
                    marginTop: 4, display: "flex", alignItems: "center", gap: 8,
                    padding: "9px 12px", borderRadius: 8, border: "1px dashed var(--border-strong)",
                    cursor: "pointer", fontSize: 13, color: "var(--text-secondary)"
                  }}>
                    <Upload size={14} color="var(--accent-gold)" />
                    <span>{orderFile ? orderFile.name : "Choose Court Order .pdf or .txt"}</span>
                    <input
                      type="file"
                      accept=".pdf,.txt"
                      style={{ display: "none" }}
                      onChange={(e) => setOrderFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Or Paste Court Order Text</label>
                  <textarea
                    rows={4}
                    className="form-textarea"
                    style={{ width: "100%", marginTop: 4, fontSize: 12.5 }}
                    placeholder="e.g. Respondent is directed to file affidavit of assets in Form 16A Appendix E CPC within 2 weeks..."
                    value={orderText}
                    onChange={(e) => setOrderText(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button type="button" onClick={() => setShowOrderModal(false)} className="btn-secondary" style={{ padding: "9px 16px" }}>
                    Close
                  </button>
                  <button type="submit" disabled={analyzingOrder} className="btn-primary" style={{ padding: "9px 20px", display: "flex", alignItems: "center", gap: 7 }}>
                    <Sparkles size={14} /> {analyzingOrder ? "Analyzing Order..." : "Analyze Court Order"}
                  </button>
                </div>
              </form>

              {orderAnalysis && (
                <div style={{ marginTop: 20, padding: 16, borderRadius: 10, background: "rgba(0,0,0,0.28)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--accent-gold)", marginBottom: 8 }}>
                    Extracted Operative Directions & Deadlines
                  </div>
                  {Array.isArray(orderAnalysis.operative_directions) && (
                    <ul style={{ fontSize: 13, paddingLeft: 18, marginBottom: 10, color: "var(--text-primary)" }}>
                      {orderAnalysis.operative_directions.map((d: string, i: number) => (
                        <li key={i} style={{ marginBottom: 4 }}>{d}</li>
                      ))}
                    </ul>
                  )}
                  {Array.isArray(orderAnalysis.compliance_deadlines) && (
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 8 }}>
                      <strong>Compliance Deadlines:</strong>
                      {orderAnalysis.compliance_deadlines.map((c: any, i: number) => (
                        <div key={i} style={{ marginTop: 2 }}>• {c.task} — <span style={{ color: "var(--accent-indigo)" }}>{c.deadline}</span></div>
                      ))}
                    </div>
                  )}
                  {orderAnalysis.appeal_recommendation && (
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      <strong>Recommendation:</strong> {orderAnalysis.appeal_recommendation}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <LogHearingModal
        isOpen={showLogModal}
        onClose={() => setShowLogModal(false)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["allHearings"] })}
      />
    </div>
  );
}
