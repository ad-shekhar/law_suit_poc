"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Scale, Calendar, FileText, Brain, Receipt,
  Lock, CheckCircle, Clock, Users, Sparkles, AlertTriangle,
  ChevronRight, Shield, Activity, Edit3, Send, Download,
  Plus, ArrowRight, Eye
} from "lucide-react";
import toast from "react-hot-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { Matter, Hearing, AiOutput, Invoice } from "@/lib/types";
import LogHearingModal from "@/components/LogHearingModal";
import CreateInvoiceModal from "@/components/CreateInvoiceModal";
import ViewInvoiceModal from "@/components/ViewInvoiceModal";

const TABS = ["Overview", "Strategy Note", "Hearings", "Documents", "Invoices", "AI Trail", "Audit"];

const STATUS_COLORS: Record<string, string> = {
  approved: "var(--accent-emerald)", pending: "var(--accent-gold)", rejected: "var(--accent-red)"
};

const SKILL_MAP: Record<string, string> = {
  "Strategy Note": "skill_03_strategy_note",
  "Engagement Letter": "skill_04_engagement_letter",
  "Preliminary Research": "skill_02_preliminary_research",
  "Client Update Email": "skill_12_client_update",
  "Invoice Draft": "skill_11_invoice_generation",
  "Hearing Summary": "skill_09_hearing_summary",
  "Deviation Flagging": "skill_06_deviation_flagging",
  "Arguments Brief": "skill_07_arguments_brief",
  "Legal Memo": "skill_08_legal_memo",
  "Order Analysis": "skill_10_order_analysis",
  "Matter Close Summary": "skill_13_matter_close",
};

export default function MatterDetailPage() {
  const params = useParams();
  const router = useRouter();
  const matterId = params.id as string;
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState("Overview");
  const [generatingAI, setGeneratingAI] = useState(false);
  const [showGenerateMenu, setShowGenerateMenu] = useState(false);

  const { data: matter, isLoading: matterLoading } = useQuery({
    queryKey: ["matter", matterId],
    queryFn: () => api.getMatter(matterId),
  });

  const { data: strategyNote } = useQuery({
    queryKey: ["strategy", matterId],
    queryFn: () => api.getStrategy(matterId),
  });

  const { data: hearings = [] } = useQuery({
    queryKey: ["hearings", matterId],
    queryFn: () => api.getHearings(matterId),
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["invoices", matterId],
    queryFn: () => api.getInvoices(matterId),
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["auditLogs", matterId],
    queryFn: () => api.getAuditLogs(matterId),
  });

  const { data: documents = [] } = useQuery({
    queryKey: ["matterDocuments", matterId],
    queryFn: () => api.getDocuments({ matter_id: matterId }),
  });

  const [showLogHearingModal, setShowLogHearingModal] = useState(false);
  const [showCreateInvoiceModal, setShowCreateInvoiceModal] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocCategory, setNewDocCategory] = useState("Pleadings");
  const [newDocFile, setNewDocFile] = useState<File | null>(null);
  const [showUploadDoc, setShowUploadDoc] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editStatus, setEditStatus] = useState("");
  const [editCourtName, setEditCourtName] = useState("");
  const [editCaseNo, setEditCaseNo] = useState("");
  const [editOpposingCounsel, setEditOpposingCounsel] = useState("");
  const [vakalatnamaData, setVakalatnamaData] = useState<any>(null);
  const [esignComplete, setEsignComplete] = useState(false);

  // Filter ai outputs from the audit logs
  const aiOutputs = auditLogs.filter((log: any) => log.action.startsWith("ai_"));

  const runAiMutation = useMutation({
    mutationFn: (skillName: string) => api.runAiSkill(skillName, matterId, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
      toast.success("AI skill completed — check AI Trail tab");
      setGeneratingAI(false);
    },
    onError: () => {
      toast.error("AI generation failed");
      setGeneratingAI(false);
    }
  });

  const lockMutation = useMutation({
    mutationFn: () => api.lockStrategy(matterId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["strategy", matterId] });
      toast.success("Strategy note locked!");
    },
  });

  const triggerAI = (skill: string) => {
    setShowGenerateMenu(false);
    setGeneratingAI(true);
    const backendSkillName = SKILL_MAP[skill] || "skill_01_matter_intake";
    runAiMutation.mutate(backendSkillName);
  };

  if (matterLoading || !matter) {
    return <div style={{ padding: 40, textAlign: "center" }}>Loading matter...</div>;
  }

  // Map variables to the new dynamic data
  const M_NUMBER = matter.matter_number || "—";
  const M_CASE_NUMBER = matter.case_number || "—";
  const M_STATUS = matter.status || "—";
  const M_CLIENT = matter.client_name || "—";
  const M_COURT = matter.court_name || "—";
  const M_CASE_TYPE = (matter.case_type || "").replace(/_/g, " ");
  const M_ASSOCIATE = "Associate";
  const M_TAGS = matter.tags || [];
  const M_OPPOSING_PARTY = matter.opposing_party || "—";
  const M_OPPOSING_COUNSEL = matter.opposing_counsel || "—";
  const M_RELIEF_SOUGHT = matter.relief_sought || "—";

  const S_EXISTS = !!strategyNote?.legal_position;
  const S_LOCKED = strategyNote?.is_locked;
  const S_LOCKED_BY = strategyNote?.locked_by || "Founder"; 
  const S_LOCKED_AT = strategyNote?.locked_at ? format(new Date(strategyNote.locked_at), "yyyy-MM-dd HH:mm") : "—";
  const S_LEGAL_POS = strategyNote?.legal_position;
  const S_KEY_ARGS = strategyNote?.key_arguments || [];
  const S_RISKS = strategyNote?.risks || [];
  const S_REC_STRAT = strategyNote?.recommended_strategy;
  const S_NEXT_ACTS = strategyNote?.next_actions || [];

  return (
    <div>
      {/* Back */}
      <button onClick={() => router.back()} className="btn-ghost"
        style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 20, padding: "6px 0" }}>
        <ArrowLeft size={15} /> All Matters
      </button>

      {/* Matter Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
        className="card"
        style={{ padding: "24px 28px", marginBottom: 24 }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <span className="font-mono" style={{ fontSize: 13, color: "var(--accent-indigo)", fontWeight: 700 }}>
                {M_NUMBER}
              </span>
              <span style={{ color: "var(--border)" }}>·</span>
              <span className="font-mono" style={{ fontSize: 13, color: "var(--text-muted)" }}>{M_CASE_NUMBER}</span>
              <span className="badge badge-active" style={{ fontSize: 10 }}>{M_STATUS}</span>
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 6 }}>
              {M_CLIENT}
            </h1>
            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", fontSize: 13, color: "var(--text-muted)" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Scale size={13} color="var(--accent-indigo)" /> {M_COURT}
              </span>
              <span>·</span>
              <span>{M_CASE_TYPE}</span>
              <span>·</span>
              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Users size={13} /> {M_ASSOCIATE}
              </span>
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              {M_TAGS.map((tag: string) => (
                <span key={tag} style={{
                  background: "var(--bg-elevated)", color: "var(--text-muted)",
                  borderRadius: 6, padding: "2px 10px", fontSize: 11
                }}>{tag}</span>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", position: "relative" }}>
            <div style={{ position: "relative" }}>
              <motion.button
                id="generate-ai-btn"
                className="btn-primary"
                style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 16px", fontSize: 13 }}
                onClick={() => setShowGenerateMenu(!showGenerateMenu)}
                disabled={generatingAI}
                whileHover={{ scale: 1.02 }}
              >
                {generatingAI ? (
                  <><span className="ai-thinking-dots">
                    <span className="ai-thinking-dot" style={{ width: 5, height: 5, background: "white" }} />
                    <span className="ai-thinking-dot" style={{ width: 5, height: 5, background: "white" }} />
                    <span className="ai-thinking-dot" style={{ width: 5, height: 5, background: "white" }} />
                  </span> Generating...</>
                ) : (
                  <><Sparkles size={14} /> Generate AI <ChevronRight size={12} /></>
                )}
              </motion.button>
              <AnimatePresence>
                {showGenerateMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                    style={{
                      position: "absolute", top: "calc(100% + 6px)", right: 0, zIndex: 50,
                      background: "var(--bg-card)", border: "1px solid var(--border)",
                      borderRadius: 12, padding: 8, minWidth: 220, boxShadow: "0 16px 40px rgba(0,0,0,0.4)"
                    }}
                  >
                    {[
                      "Strategy Note", "Engagement Letter", "Preliminary Research",
                      "Client Update Email", "Invoice Draft", "Hearing Summary",
                      "Arguments Brief", "Legal Memo"
                    ].map((skill) => (
                      <button key={skill} onClick={() => triggerAI(skill)}
                        className="btn-ghost"
                        style={{ width: "100%", textAlign: "left", padding: "9px 12px", fontSize: 13,
                          display: "flex", alignItems: "center", gap: 8 }}
                      >
                        <Sparkles size={12} color="var(--accent-indigo)" /> {skill}
                      </button>
                    ))}
                    <div className="divider" style={{ margin: "6px 0" }} />
                    <button
                      onClick={async () => {
                        setShowGenerateMenu(false);
                        setGeneratingAI(true);
                        try {
                          await api.draftPleadingBundle(matterId, "Execution & Interim Relief Application");
                          queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
                          toast.success("4-Stage Pleading Bundle drafted & verified — check AI Queue!");
                        } catch (err: any) {
                          toast.error(err.message || "Workflow failed");
                        } finally {
                          setGeneratingAI(false);
                        }
                      }}
                      className="btn-ghost"
                      style={{ width: "100%", textAlign: "left", padding: "9px 12px", fontSize: 13, display: "flex", alignItems: "center", gap: 8, color: "var(--accent-indigo)", fontWeight: 600 }}
                    >
                      <Brain size={12} /> 4-Agent Pleading Bundle
                    </button>
                    <button
                      onClick={async () => {
                        setShowGenerateMenu(false);
                        try {
                          const res = await api.generateVakalatnama(matterId);
                          setEsignComplete(false);
                          setVakalatnamaData(res);
                        } catch (err: any) {
                          toast.error(err.message || "Failed to generate Vakalatnama");
                        }
                      }}
                      className="btn-ghost"
                      style={{ width: "100%", textAlign: "left", padding: "9px 12px", fontSize: 13, display: "flex", alignItems: "center", gap: 8, color: "var(--accent-gold)", fontWeight: 600 }}
                    >
                      <FileText size={12} /> Vakalatnama + eSign
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button
              onClick={() => {
                setEditStatus(matter.status || "active");
                setEditCourtName(matter.court_name || "");
                setEditCaseNo(matter.case_number || "");
                setEditOpposingCounsel(matter.opposing_counsel || "");
                setShowEditModal(true);
              }}
              className="btn-secondary"
              style={{ padding: "9px 14px", fontSize: 13 }}
            >
              <Edit3 size={14} style={{ display: "inline", marginRight: 5 }} /> Edit
            </button>
          </div>
        </div>
      </motion.div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, marginBottom: 24, borderBottom: "1px solid var(--border)", paddingBottom: 0, overflowX: "auto" }}>
        {TABS.map((tab) => (
          <button
            key={tab}
            id={`tab-${tab.toLowerCase().replace(/\s+/g, "-")}`}
            onClick={() => setActiveTab(tab)}
            style={{
              background: "none", border: "none",
              padding: "10px 18px", fontSize: 13, fontWeight: 600,
              color: activeTab === tab ? "var(--accent-indigo)" : "var(--text-muted)",
              borderBottom: activeTab === tab ? "2px solid var(--accent-indigo)" : "2px solid transparent",
              cursor: "pointer", transition: "all 0.15s", whiteSpace: "nowrap",
              marginBottom: -1
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {/* OVERVIEW */}
          {activeTab === "Overview" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 20 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div className="card" style={{ padding: 24 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 16, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Case Details
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    {[
                      ["Client", M_CLIENT],
                      ["Case Type", M_CASE_TYPE],
                      ["Court", M_COURT],
                      ["Case Number", M_CASE_NUMBER],
                      ["Opposing Party", M_OPPOSING_PARTY],
                      ["Opposing Counsel", M_OPPOSING_COUNSEL],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 3 }}>{k}</div>
                        <div style={{ fontSize: 14 }}>{v}</div>
                      </div>
                    ))}
                    <div style={{ gridColumn: "1/-1" }}>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 3 }}>Relief Sought</div>
                      <div style={{ fontSize: 14, lineHeight: 1.5 }}>{M_RELIEF_SOUGHT}</div>
                    </div>
                  </div>
                </div>
                {/* Strategy Note Preview */}
                {S_EXISTS && (
                  <div className="ai-output-box" style={{ padding: "28px 24px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 10, marginBottom: 16 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 7 }}>
                        <Brain size={15} color="var(--accent-indigo)" /> Strategy Note
                        {S_LOCKED && (
                          <span className="badge badge-locked" style={{ fontSize: 10 }}>
                            <Lock size={9} /> Locked
                          </span>
                        )}
                      </h3>
                      <button className="btn-ghost" onClick={() => setActiveTab("Strategy Note")} style={{ fontSize: 12 }}>
                        Full view <ArrowRight size={12} />
                      </button>
                    </div>
                    <div style={{ fontSize: 14, lineHeight: 1.6, color: "var(--text-secondary)", marginBottom: 14 }}>
                      {S_LEGAL_POS}
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {S_NEXT_ACTS.map((a: string, i: number) => (
                        <span key={i} style={{
                          background: "rgba(79,70,229,0.1)", color: "#818CF8",
                          borderRadius: 6, padding: "3px 10px", fontSize: 12,
                          display: "flex", alignItems: "center", gap: 5
                        }}>
                          <CheckCircle size={10} /> {a}
                        </span>
                      ))}
                    </div>
                    <div style={{ marginTop: 14, fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
                      <Shield size={12} color="var(--accent-gold)" />
                      Locked by {S_LOCKED_BY} on {S_LOCKED_AT} · Immutable record
                    </div>
                  </div>
                )}
              </div>

              {/* Right sidebar */}
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div className="card" style={{ padding: 20 }}>
                  <h3 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 14 }}>
                    Next Hearing
                  </h3>
                  {(() => {
                    const upcoming = hearings.find((h: Hearing) => new Date(h.hearing_date) >= new Date()) || hearings[0];
                    if (!upcoming) {
                      return (
                        <div style={{ textAlign: "center", padding: "16px", background: "rgba(79,70,229,0.08)", borderRadius: 10, border: "1px solid rgba(79,70,229,0.2)", marginBottom: 12 }}>
                          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No hearings scheduled yet</div>
                        </div>
                      );
                    }
                    const hd = new Date(upcoming.hearing_date);
                    return (
                      <div style={{ textAlign: "center", padding: "16px", background: "rgba(79,70,229,0.08)", borderRadius: 10, border: "1px solid rgba(79,70,229,0.2)", marginBottom: 12 }}>
                        <div style={{ fontSize: 28, fontWeight: 800, color: "var(--accent-indigo)", lineHeight: 1 }}>
                          {String(hd.getDate()).padStart(2, "0")}
                        </div>
                        <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>
                          {hd.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{M_COURT}</div>
                      </div>
                    );
                  })()}
                  <button
                    onClick={() => setShowLogHearingModal(true)}
                    className="btn-secondary"
                    style={{ width: "100%", fontSize: 13, padding: "9px" }}
                  >
                    <Plus size={13} style={{ display: "inline", marginRight: 5 }} />
                    Log Hearing
                  </button>
                </div>

                <div className="card" style={{ padding: 20 }}>
                  <h3 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 14 }}>
                    AI Review Status
                  </h3>
                  {aiOutputs.map((o: any) => (
                    <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: STATUS_COLORS[o.action === "ai_output.approved" ? "approved" : "pending"], flexShrink: 0 }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 500 }}>{o.resource_type || "Skill Output"}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{format(new Date(o.created_at), "yyyy-MM-dd")}</div>
                      </div>
                      <span className={`badge badge-${o.action === "ai_output.approved" ? "approved" : "pending"}`} style={{ fontSize: 10 }}>
                        {o.action === "ai_output.approved" ? "approved" : "pending"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STRATEGY NOTE TAB */}
          {activeTab === "Strategy Note" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: 20 }}>
              <div className="ai-output-box" style={{ padding: "36px 32px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, marginBottom: 24 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 800 }}>Strategy Note v1</h2>
                  <div style={{ display: "flex", gap: 8 }}>
                    {S_LOCKED
                      ? <span className="badge badge-locked pulse-gold"><Lock size={11} /> Locked — Immutable</span>
                      : <button className="btn-gold" style={{ padding: "8px 16px", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }} onClick={() => lockMutation.mutate()} disabled={lockMutation.isPending}>
                          <Lock size={13} /> {lockMutation.isPending ? "Locking..." : "Lock Note"}
                        </button>
                    }
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
                  <section>
                    <h3 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                      Legal Position
                    </h3>
                    <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--text-secondary)" }}>{S_LEGAL_POS}</p>
                  </section>
                  <div className="divider" />
                  <section>
                    <h3 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                      Key Arguments
                    </h3>
                    {S_KEY_ARGS.map((a: string, i: number) => (
                      <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                        <div style={{ width: 22, height: 22, borderRadius: "50%", background: "rgba(79,70,229,0.15)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>
                          <span style={{ fontSize: 10, fontWeight: 800, color: "var(--accent-indigo)" }}>{i + 1}</span>
                        </div>
                        <span style={{ fontSize: 14, lineHeight: 1.6 }}>{a}</span>
                      </div>
                    ))}
                  </section>
                  <div className="divider" />
                  <section>
                    <h3 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                      Risk Assessment
                    </h3>
                    {S_RISKS.map((r: any, i: number) => (
                      <div key={i} style={{
                        marginBottom: 10, padding: "12px 14px", borderRadius: 10,
                        background: r.severity === "high" ? "rgba(239,68,68,0.07)" : "rgba(217,119,6,0.07)",
                        border: `1px solid ${r.severity === "high" ? "rgba(239,68,68,0.2)" : "rgba(217,119,6,0.2)"}`
                      }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                          <AlertTriangle size={13} color={r.severity === "high" ? "var(--accent-red)" : "var(--accent-gold)"} />
                          <span style={{ fontSize: 13, fontWeight: 600 }}>{r.risk}</span>
                          <span className={`badge badge-${r.severity === "high" ? "rejected" : "pending"}`} style={{ fontSize: 9 }}>{r.severity}</span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", paddingLeft: 21 }}>↳ {r.mitigation}</div>
                      </div>
                    ))}
                  </section>
                  <div className="divider" />
                  <section>
                    <h3 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                      Recommended Strategy
                    </h3>
                    <p style={{ fontSize: 14, lineHeight: 1.7 }}>{S_REC_STRAT}</p>
                  </section>
                  <div className="divider" />
                  <section>
                    <h3 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                      Next Actions
                    </h3>
                    {S_NEXT_ACTS.map((a: string, i: number) => (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                        <CheckCircle size={14} color="var(--accent-emerald)" />
                        <span style={{ fontSize: 14 }}>{a}</span>
                      </div>
                    ))}
                  </section>
                </div>
                <div style={{ marginTop: 24, padding: "12px 16px", background: "rgba(217,119,6,0.07)", borderRadius: 10, border: "1px solid rgba(217,119,6,0.2)", display: "flex", alignItems: "center", gap: 10 }}>
                  <Shield size={14} color="var(--accent-gold)" />
                  <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    Locked by <strong>{S_LOCKED_BY}</strong> on {S_LOCKED_AT} · This note is immutable and archived to PDF
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="card" style={{ padding: 18 }}>
                  <h3 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 12 }}>Actions</h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <a
                      href={api.getStrategyExportUrl(matterId)}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      <button className="btn-secondary" style={{ width: "100%", fontSize: 12, padding: "8px 12px", display: "flex", alignItems: "center", gap: 6 }}>
                        <Download size={13} /> Download / Print PDF
                      </button>
                    </a>
                    <button
                      onClick={async () => {
                        try {
                          toast.loading("Regenerating strategy note...", { id: "regen-strat" });
                          await api.generateStrategy(matterId, matter.brief_facts || "Generate updated litigation strategy note.");
                          queryClient.invalidateQueries({ queryKey: ["strategy", matterId] });
                          toast.success("New strategy note version drafted!", { id: "regen-strat" });
                        } catch (err: any) {
                          toast.error(err.message || "Failed to regenerate strategy", { id: "regen-strat" });
                        }
                      }}
                      className="btn-secondary"
                      style={{ fontSize: 12, padding: "8px 12px", display: "flex", alignItems: "center", gap: 6 }}
                    >
                      <Brain size={13} /> Regenerate (new version)
                    </button>
                  </div>
                </div>
                <div className="card" style={{ padding: 18 }}>
                  <h3 style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>Versions</h3>
                  <div style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: "rgba(79,70,229,0.1)", borderRadius: 8 }}>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent-indigo)" }} />
                    v1 · {S_LOCKED_AT} · Current
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* HEARINGS TAB */}
          {activeTab === "Hearings" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <h2 style={{ fontSize: 16, fontWeight: 700 }}>Hearing Timeline</h2>
                <button
                  onClick={() => setShowLogHearingModal(true)}
                  className="btn-primary"
                  style={{ padding: "9px 16px", fontSize: 13, display: "flex", alignItems: "center", gap: 7 }}
                >
                  <Plus size={14} /> Log Hearing
                </button>
              </div>
              <div className="timeline">
                {hearings.map((h: Hearing, i: number) => (
                  <motion.div
                    key={h.id}
                    initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }}
                    className="timeline-item"
                  >
                    <div className={`timeline-dot ${i === 0 ? "gold" : "emerald"}`} />
                    <div className="card" style={{ padding: "18px 20px", marginBottom: 4 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
                            <Calendar size={13} color="var(--accent-indigo)" />
                            {new Date(h.hearing_date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                          </div>
                          <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 10 }}>
                            {h.judge_name || "—"} · {h.court_room || "—"}
                          </div>
                          <div style={{ fontSize: 14, lineHeight: 1.6 }}>{h.outcome || "—"}</div>
                          {h.adjourned_to && (
                            <div style={{ fontSize: 13, color: "var(--accent-indigo)", marginTop: 8, display: "flex", alignItems: "center", gap: 5 }}>
                              <ArrowRight size={12} /> Next: {new Date(h.adjourned_to).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}
                            </div>
                          )}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                          {h.client_update_approved
                            ? <span className="badge badge-approved" style={{ fontSize: 10 }}><Send size={9} /> Client notified</span>
                            : <button
                                onClick={async () => {
                                  try {
                                    toast.loading("Generating client update email...", { id: "gen-update" });
                                    await api.runAiSkill("skill_12_client_update", matterId, {
                                      hearing_details: `Court: ${matter?.court_name}, Judge: ${h.judge_name || "Hon'ble Judge"}, Order: ${h.order_summary || h.outcome || "Hearing completed"}`,
                                      client_name: matter?.client_name,
                                      advocate_name: "Arjun Sharma, Senior Advocate"
                                    });
                                    toast.success("Client update email draft generated! Review in AI Queue or AI Trail tab.", { id: "gen-update" });
                                    queryClient.invalidateQueries({ queryKey: ["hearings", matterId] });
                                    queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
                                  } catch (err: any) {
                                    toast.error(err.message || "Failed to generate update", { id: "gen-update" });
                                  }
                                }}
                                className="btn-gold"
                                style={{ fontSize: 11, padding: "5px 10px", display: "flex", alignItems: "center", gap: 5 }}
                              >
                                <Brain size={11} /> Generate Update
                              </button>
                          }
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {/* AI TRAIL TAB */}
          {activeTab === "AI Trail" && (
            <div>
              <div style={{ marginBottom: 20 }}>
                <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>AI Output Trail</h2>
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  Every AI output is logged here. Nothing proceeds without human review.
                </p>
              </div>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Skill</th>
                      <th>Status</th>
                      <th>Generated</th>
                      <th>Reviewed By</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aiOutputs.map((o: any) => {
                      const status = o.action.includes("approved") ? "approved" : "pending";
                      return (
                        <tr key={o.id}>
                          <td>
                            <span className="badge badge-ai" style={{ fontSize: 11 }}>
                              <Brain size={10} /> {o.resource_type || "Skill"}
                            </span>
                          </td>
                          <td>
                            <span className={`badge badge-${status}`} style={{ fontSize: 11 }}>
                              {status === "approved" && <CheckCircle size={10} />}
                              {status === "pending" && <Clock size={10} />}
                              {status}
                            </span>
                          </td>
                          <td style={{ fontSize: 13, color: "var(--text-secondary)" }}>{format(new Date(o.created_at), "yyyy-MM-dd HH:mm")}</td>
                          <td style={{ fontSize: 13 }}>{o.user_name || <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                          <td>
                            <Link href="/dashboard/ai-queue" style={{ textDecoration: "none" }}>
                              {status === "pending"
                                ? <button className="btn-primary" style={{ padding: "5px 12px", fontSize: 12 }}>Review</button>
                                : <button className="btn-ghost" style={{ padding: "5px 10px", fontSize: 12 }}>View</button>
                              }
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* AUDIT TAB */}
          {activeTab === "Audit" && (
            <div className="card" style={{ padding: 24 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Audit Trail</h2>
              <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20 }}>Complete log of all actions on this matter</p>
              <div className="timeline">
                {auditLogs.map((e: any, i: number) => {
                  let color = "#D97706";
                  let Icon = Activity;
                  if (e.action.includes("approved")) { color = "#10B981"; Icon = CheckCircle; }
                  else if (e.action.includes("ai")) { color = "#6366F1"; Icon = Brain; }
                  else if (e.action.includes("locked")) { color = "#D97706"; Icon = Lock; }
                  else if (e.action.includes("created")) { color = "#06B6D4"; Icon = Plus; }
                  
                  return (
                    <div key={i} className="timeline-item">
                      <div className="timeline-dot" style={{ background: color, boxShadow: `0 0 6px ${color}60` }} />
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{e.action}</div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                            {e.user_name || "User"} · <span className={`role-${e.user_role}`}>{e.user_role?.replace(/_/g, " ")}</span>
                          </div>
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", flexShrink: 0 }}>
                          {format(new Date(e.created_at), "yyyy-MM-dd HH:mm")}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* INVOICES TAB */}
          {activeTab === "Invoices" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <div>
                  <h2 style={{ fontSize: 16, fontWeight: 700 }}>Matter Invoices</h2>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                    {invoices.length} invoices · Total Billed: ₹{invoices.reduce((s: number, inv: Invoice) => s + (inv.total_amount || 0), 0).toLocaleString("en-IN")}
                  </div>
                </div>
                <button
                  onClick={() => setShowCreateInvoiceModal(true)}
                  className="btn-primary"
                  style={{ padding: "9px 16px", fontSize: 13, display: "flex", alignItems: "center", gap: 7 }}
                >
                  <Plus size={14} /> Generate Invoice
                </button>
              </div>

              {invoices.length === 0 ? (
                <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--text-muted)" }}>
                  <Receipt size={36} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
                  <p style={{ fontWeight: 600, marginBottom: 8 }}>No invoices generated for this matter yet</p>
                  <button
                    onClick={() => setShowCreateInvoiceModal(true)}
                    className="btn-primary"
                    style={{ margin: "0 auto", display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 18px", fontSize: 13 }}
                  >
                    <Plus size={14} /> Create First Invoice
                  </button>
                </div>
              ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Invoice #</th><th>Milestone</th><th>Base Fee</th><th>GST (18%)</th><th>Total</th><th>Status</th><th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv: Invoice) => (
                        <tr key={inv.id}>
                          <td className="font-mono" style={{ fontSize: 12, color: "var(--accent-indigo)" }}>{inv.invoice_number}</td>
                          <td style={{ fontSize: 13, fontWeight: 600 }}>{inv.milestone_name}</td>
                          <td className="font-mono" style={{ fontSize: 13 }}>₹{inv.amount?.toLocaleString("en-IN")}</td>
                          <td className="font-mono" style={{ fontSize: 13, color: "var(--text-muted)" }}>₹{inv.gst_amount?.toLocaleString("en-IN")}</td>
                          <td className="font-mono" style={{ fontSize: 13, fontWeight: 700 }}>₹{inv.total_amount?.toLocaleString("en-IN")}</td>
                          <td>
                            <span className={`badge badge-${inv.status === "paid" || inv.status === "approved" || inv.status === "sent" ? "approved" : "pending"}`} style={{ fontSize: 11 }}>
                              {inv.status}
                            </span>
                          </td>
                          <td>
                            <button
                              onClick={() => setViewingInvoice(inv)}
                              className="btn-ghost"
                              style={{ padding: "5px 10px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}
                            >
                              <Eye size={12} /> View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* DOCUMENTS TAB */}
          {activeTab === "Documents" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <div>
                  <h2 style={{ fontSize: 16, fontWeight: 700 }}>Matter Documents</h2>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Privileged repository with AI analysis readiness</div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => triggerAI("Deviation Flagging")}
                    className="btn-secondary"
                    style={{ padding: "9px 14px", fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}
                  >
                    <Sparkles size={13} color="var(--accent-indigo)" /> AI Clause Check
                  </button>
                  <button
                    onClick={() => setShowUploadDoc(!showUploadDoc)}
                    className="btn-primary"
                    style={{ padding: "9px 16px", fontSize: 13, display: "flex", alignItems: "center", gap: 7 }}
                  >
                    <Plus size={14} /> Add Document
                  </button>
                </div>
              </div>

              {showUploadDoc && (
                <div className="card" style={{ padding: 20, marginBottom: 20, border: "1px solid var(--accent-indigo)" }}>
                  <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Upload New Document (PDF / TXT)</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 160px 200px auto", gap: 12, alignItems: "center" }}>
                    <input
                      className="form-input"
                      placeholder="Document Title (e.g. Counter Affidavit, Arbitral Award)"
                      value={newDocTitle}
                      onChange={(e) => setNewDocTitle(e.target.value)}
                    />
                    <select
                      className="form-input"
                      value={newDocCategory}
                      onChange={(e) => setNewDocCategory(e.target.value)}
                    >
                      <option value="Contract">Contract</option>
                      <option value="Pleadings">Pleadings</option>
                      <option value="Court Order">Court Order</option>
                      <option value="Legal Notice">Legal Notice</option>
                      <option value="Evidence">Evidence</option>
                    </select>
                    <input
                      type="file"
                      accept=".pdf,.txt,.md"
                      onChange={(e) => setNewDocFile(e.target.files?.[0] || null)}
                      style={{ fontSize: 12, color: "var(--text-secondary)" }}
                    />
                    <button
                      disabled={uploadingDoc}
                      onClick={async () => {
                        if (!newDocTitle.trim()) return toast.error("Enter document title");
                        setUploadingDoc(true);
                        try {
                          const fd = new FormData();
                          fd.append("matter_id", matterId);
                          fd.append("display_name", newDocTitle);
                          fd.append("document_type", newDocCategory);
                          if (newDocFile) fd.append("file", newDocFile);
                          await api.uploadDocument(fd);
                          setNewDocTitle("");
                          setNewDocFile(null);
                          setShowUploadDoc(false);
                          queryClient.invalidateQueries({ queryKey: ["matterDocuments", matterId] });
                          queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
                          toast.success("Document uploaded & indexed for AI search!");
                        } catch (err: any) {
                          toast.error(err.message || "Upload failed");
                        } finally {
                          setUploadingDoc(false);
                        }
                      }}
                      className="btn-primary"
                      style={{ padding: "10px 18px", fontSize: 13 }}
                    >
                      {uploadingDoc ? "Uploading..." : "Save Document"}
                    </button>
                  </div>
                </div>
              )}

              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Document Name</th><th>Category</th><th>Chunks</th><th>Uploaded</th><th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: "center", padding: "24px 0", color: "var(--text-muted)" }}>
                          No documents uploaded for this matter yet.
                        </td>
                      </tr>
                    ) : (
                      documents.map((d: any) => (
                        <tr key={d.id}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <FileText size={16} color="var(--accent-indigo)" />
                              <span style={{ fontWeight: 600, fontSize: 13 }}>{d.display_name}</span>
                            </div>
                          </td>
                          <td><span className="badge badge-draft" style={{ fontSize: 11 }}>{d.document_type}</span></td>
                          <td className="font-mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>{d.chunk_count || 0}</td>
                          <td style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString() : "—"}
                          </td>
                          <td>
                            <button
                              onClick={async () => {
                                try {
                                  await api.analyzeDocumentDeviations(d.id);
                                  queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
                                  toast.success(`Clause deviation check queued for ${d.display_name}!`);
                                } catch (err: any) {
                                  toast.error(err.message || "Check failed");
                                }
                              }}
                              className="btn-ghost"
                              style={{ padding: "5px 10px", fontSize: 12 }}
                            >
                              Flag Deviations
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <LogHearingModal
        isOpen={showLogHearingModal}
        onClose={() => setShowLogHearingModal(false)}
        defaultMatterId={matterId}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["hearings", matterId] })}
      />

      <CreateInvoiceModal
        isOpen={showCreateInvoiceModal}
        onClose={() => setShowCreateInvoiceModal(false)}
        defaultMatterId={matterId}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["invoices", matterId] })}
      />

      <ViewInvoiceModal
        invoice={viewingInvoice}
        onClose={() => setViewingInvoice(null)}
        onUpdated={() => queryClient.invalidateQueries({ queryKey: ["invoices", matterId] })}
      />

      {/* Edit Matter & Close Matter Modal */}
      <AnimatePresence>
        {showEditModal && (
          <div style={{
            position: "fixed", inset: 0, zIndex: 110,
            background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="card"
              style={{ width: "100%", maxWidth: 500, padding: 28, position: "relative" }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16 }}>Edit Matter Details & Status</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Matter Status</label>
                  <select className="form-input" style={{ width: "100%", marginTop: 4 }} value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                    <option value="intake">Intake</option>
                    <option value="active">Active</option>
                    <option value="pending_docs">Pending Docs</option>
                    <option value="hearing_scheduled">Hearing Scheduled</option>
                    <option value="arguments_pending">Arguments Pending</option>
                    <option value="reserved_for_orders">Reserved for Orders</option>
                    <option value="order_received">Order Received</option>
                    <option value="closed_won">Closed (Won)</option>
                    <option value="closed_settled">Closed (Settled)</option>
                    <option value="closed_lost">Closed (Lost)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Court Name</label>
                  <input className="form-input" style={{ width: "100%", marginTop: 4 }} value={editCourtName} onChange={(e) => setEditCourtName(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Case Number</label>
                  <input className="form-input" style={{ width: "100%", marginTop: 4 }} value={editCaseNo} onChange={(e) => setEditCaseNo(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Opposing Counsel</label>
                  <input className="form-input" style={{ width: "100%", marginTop: 4 }} value={editOpposingCounsel} onChange={(e) => setEditOpposingCounsel(e.target.value)} />
                </div>

                <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.runAiSkill("skill_13_matter_close", matterId, {});
                      queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
                      toast.success("Matter Close Summary (Skill 13) queued for review!");
                    }}
                    className="btn-secondary"
                    style={{ padding: "8px 12px", fontSize: 12 }}
                  >
                    Run Close Summary
                  </button>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => setShowEditModal(false)} className="btn-secondary" style={{ padding: "8px 14px" }}>Cancel</button>
                    <button
                      onClick={async () => {
                        try {
                          await api.updateMatter(matterId, {
                            status: editStatus,
                            court_name: editCourtName,
                            case_number: editCaseNo,
                            opposing_counsel: editOpposingCounsel,
                          });
                          queryClient.invalidateQueries({ queryKey: ["matter", matterId] });
                          queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
                          setShowEditModal(false);
                          toast.success("Matter updated!");
                        } catch (err: any) {
                          toast.error(err.message || "Update failed");
                        }
                      }}
                      className="btn-primary"
                      style={{ padding: "8px 18px" }}
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Vakalatnama & Aadhaar eSign Modal */}
      <AnimatePresence>
        {vakalatnamaData && (
          <div style={{
            position: "fixed", inset: 0, zIndex: 110,
            background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="card"
              style={{ width: "100%", maxWidth: 740, maxHeight: "90vh", overflowY: "auto", padding: 28 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div>
                  <h2 style={{ fontSize: 19, fontWeight: 800 }}>Vakalatnama & Digital Execution</h2>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{vakalatnamaData.provider}</div>
                </div>
                <span className={`badge ${esignComplete ? "badge-approved" : "badge-pending"}`}>
                  {esignComplete ? "Signed via Aadhaar eSign" : "Ready for eSign"}
                </span>
              </div>

              <div
                style={{ borderRadius: 8, overflow: "hidden", marginBottom: 18, border: "1px solid var(--border)" }}
                dangerouslySetInnerHTML={{ __html: vakalatnamaData.vakalatnama_html }}
              />

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button onClick={() => setVakalatnamaData(null)} className="btn-secondary" style={{ padding: "9px 16px" }}>
                  Close
                </button>
                {!esignComplete && (
                  <button
                    onClick={async () => {
                      await api.completeEsign(vakalatnamaData.esign_id, M_CLIENT);
                      setEsignComplete(true);
                      queryClient.invalidateQueries({ queryKey: ["auditLogs", matterId] });
                      toast.success("Aadhaar eSign completed & audit-logged!");
                    }}
                    className="btn-primary"
                    style={{ padding: "9px 18px" }}
                  >
                    Execute Aadhaar eSign
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
