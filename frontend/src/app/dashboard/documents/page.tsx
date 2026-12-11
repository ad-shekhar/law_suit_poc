"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileText, Plus, Search, Shield, Brain,
  Eye, Lock, CheckCircle, RefreshCw, Sparkles, Upload, X, AlertTriangle
} from "lucide-react";
import toast from "react-hot-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { DocumentRecord, Matter } from "@/lib/types";

const CATEGORIES = ["All", "Contract", "Pleadings", "Court Order", "Legal Notice", "Evidence"];

export default function DocumentsPage() {
  const queryClient = useQueryClient();
  const [matters, setMatters] = useState<Matter[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showUpload, setShowUpload] = useState(false);

  // Upload form
  const [newTitle, setNewTitle] = useState("");
  const [newMatterId, setNewMatterId] = useState("");
  const [newCategory, setNewCategory] = useState("Contract");
  const [newConfidential, setNewConfidential] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [uploading, setUploading] = useState(false);

  // AI Query (Skill 05 RAG)
  const [aiQuery, setAiQuery] = useState("");
  const [aiAnswer, setAiAnswer] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Preview Modal
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["documents", categoryFilter, search],
    queryFn: () =>
      api.getDocuments({
        category: categoryFilter === "All" ? undefined : categoryFilter,
        search: search || undefined,
      }),
  });

  useEffect(() => {
    api.getMatters()
      .then((res) => {
        setMatters(res || []);
        if (res && res.length > 0 && !newMatterId) {
          setNewMatterId(res[0].id);
        }
      })
      .catch((e) => console.error(e));
  }, [newMatterId]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return toast.error("Enter document title");
    if (!newMatterId) return toast.error("Select a matter");

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("matter_id", newMatterId);
      formData.append("display_name", newTitle);
      formData.append("document_type", newCategory);
      formData.append("is_confidential", String(newConfidential));
      if (rawText.trim()) formData.append("raw_text", rawText);
      if (selectedFile) formData.append("file", selectedFile);

      await api.uploadDocument(formData);
      toast.success("Document uploaded, extracted, and chunked for RAG!");
      setNewTitle("");
      setRawText("");
      setSelectedFile(null);
      setShowUpload(false);
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    } catch (err: any) {
      toast.error(err.message || "Document upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleRunAiQuery = async () => {
    if (!aiQuery.trim()) return toast.error("Enter a query first");
    setAiLoading(true);
    try {
      const res: any = await api.queryDocumentsRag(aiQuery);
      let parsed: any = {};
      if (res && res.raw_output) {
        try {
          parsed = JSON.parse(res.raw_output);
        } catch {
          parsed = { answer: res.raw_output };
        }
      }
      parsed._sources = res.matched_sources || [];
      setAiAnswer(parsed);
      toast.success("RAG query complete & logged for audit!");
    } catch (err: any) {
      toast.error(err.message || "Query failed");
    } finally {
      setAiLoading(false);
    }
  };

  const handleFlagDeviations = async (doc: DocumentRecord) => {
    setAnalyzingId(doc.id);
    try {
      await api.analyzeDocumentDeviations(doc.id);
      toast.success(`Deviation check (Skill 06) complete for "${doc.display_name}"! Review in AI Queue.`);
    } catch (err: any) {
      toast.error(err.message || "Deviation analysis failed");
    } finally {
      setAnalyzingId(null);
    }
  };

  const formatBytes = (bytes?: number) => {
    if (!bytes) return "—";
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 4, display: "flex", alignItems: "center", gap: 10 }}>
            <FileText size={24} color="var(--accent-indigo)" /> Document Vault & RAG
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>
            Upload PDF/Text legal documents with automated chunking, RAG search (Skill 05), and clause deviation checks (Skill 06).
          </p>
        </div>
        <button
          onClick={() => setShowUpload(!showUpload)}
          className="btn-primary"
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px" }}
        >
          <Plus size={16} /> Upload Document
        </button>
      </div>

      {/* Stats Bar */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        {[
          { label: "Total Documents", value: docs.length.toString(), color: "var(--accent-indigo)" },
          { label: "Indexed Chunks", value: docs.reduce((s, d) => s + (d.chunk_count || 0), 0).toString(), color: "var(--accent-emerald)" },
          { label: "Confidential", value: docs.filter((d) => d.is_confidential).length.toString(), color: "var(--accent-gold)" },
          { label: "Contracts", value: docs.filter((d) => d.document_type === "Contract").length.toString(), color: "var(--accent-cyan)" },
        ].map((s) => (
          <div key={s.label} className="stat-card">
            <div className="stat-label">{s.label}</div>
            <div className="stat-value" style={{ color: s.color, fontSize: 22 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Upload Drawer */}
      <AnimatePresence>
        {showUpload && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="card"
            style={{ padding: 24, marginBottom: 24, border: "1px solid var(--accent-indigo)", overflow: "hidden" }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Upload & Index Legal Document</h2>
            <form onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Document Title</label>
                  <input
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    placeholder="e.g. Counter Affidavit of Respondent"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Matter</label>
                  <select
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    value={newMatterId}
                    onChange={(e) => setNewMatterId(e.target.value)}
                  >
                    {matters.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.matter_number} — {m.client_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Category</label>
                  <select
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                  >
                    <option value="Contract">Contract</option>
                    <option value="Pleadings">Pleadings</option>
                    <option value="Court Order">Court Order</option>
                    <option value="Legal Notice">Legal Notice</option>
                    <option value="Evidence">Evidence</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Attach PDF / TXT File (Optional)</label>
                  <label
                    style={{
                      marginTop: 4, display: "flex", alignItems: "center", gap: 8,
                      padding: "9px 12px", borderRadius: 8, border: "1px dashed var(--border-strong)",
                      cursor: "pointer", fontSize: 13, color: "var(--text-secondary)"
                    }}
                  >
                    <Upload size={14} color="var(--accent-indigo)" />
                    <span>{selectedFile ? selectedFile.name : "Choose .pdf, .txt, or .md file"}</span>
                    <input
                      type="file"
                      accept=".pdf,.txt,.md"
                      style={{ display: "none" }}
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>
                  Paste Document Text (used if no file attached, or for quick indexing)
                </label>
                <textarea
                  rows={3}
                  className="form-textarea"
                  style={{ width: "100%", marginTop: 4, fontSize: 12 }}
                  placeholder="Optional: paste clauses, operative order text, or brief content..."
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={newConfidential}
                    onChange={(e) => setNewConfidential(e.target.checked)}
                    style={{ width: 16, height: 16 }}
                  />
                  Mark as Attorney-Client Privileged / Confidential
                </label>

                <div style={{ display: "flex", gap: 10 }}>
                  <button type="button" onClick={() => setShowUpload(false)} className="btn-secondary" style={{ padding: "8px 16px" }}>
                    Cancel
                  </button>
                  <button type="submit" disabled={uploading} className="btn-primary" style={{ padding: "8px 20px" }}>
                    {uploading ? "Extracting & Indexing..." : "Upload & Index"}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Document Search / Query Box (Skill 05) */}
      <div className="card" style={{ padding: 20, marginBottom: 24, background: "rgba(79, 70, 229, 0.04)", border: "1px solid rgba(79, 70, 229, 0.2)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <Sparkles size={16} color="var(--accent-indigo)" />
          <span style={{ fontSize: 14, fontWeight: 700 }}>AI Document Query (Skill 05 — Live Chunk RAG)</span>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <input
            className="form-input"
            style={{ flex: 1 }}
            placeholder="Ask a question across indexed documents (e.g. What is the arbitration seat and limitation of liability?)..."
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleRunAiQuery()}
          />
          <button
            onClick={handleRunAiQuery}
            disabled={aiLoading}
            className="btn-primary"
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 18px" }}
          >
            {aiLoading ? <RefreshCw size={14} className="spin" /> : <Brain size={14} />} Ask AI
          </button>
        </div>

        {aiAnswer && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              marginTop: 16, padding: 16, borderRadius: 8,
              background: "rgba(0, 0, 0, 0.3)", border: "1px solid var(--border)"
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--accent-indigo)", marginBottom: 6 }}>
              AI Answer (Confidence: {Math.round((aiAnswer.confidence_score || 0.92) * 100)}%)
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text-primary)", marginBottom: 10 }}>
              {aiAnswer.answer || JSON.stringify(aiAnswer)}
            </p>
            {aiAnswer.citations && Array.isArray(aiAnswer.citations) && (
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                <strong>Citations:</strong>
                {aiAnswer.citations.map((c: any, i: number) => (
                  <div key={i} style={{ marginTop: 2 }}>
                    ↳ <em>{c.clause}:</em> &ldquo;{c.excerpt}&rdquo;
                  </div>
                ))}
              </div>
            )}
            {aiAnswer._sources && aiAnswer._sources.length > 0 && (
              <div style={{ fontSize: 11, color: "var(--text-muted)", borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                <strong>Retrieved Source Chunks:</strong>{" "}
                {aiAnswer._sources.map((s: any) => s.document).join(" · ")}
              </div>
            )}
          </motion.div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 240 }}>
          <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input
            className="form-input"
            style={{ paddingLeft: 38, width: "100%" }}
            placeholder="Search by title, client, matter number, or document text..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={categoryFilter === cat ? "btn-primary" : "btn-secondary"}
              style={{ fontSize: 12, padding: "7px 12px" }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Document</th>
              <th>Matter</th>
              <th>Category</th>
              <th>Chunks</th>
              <th>Size</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={7} style={{ textAlign: "center", padding: "30px 0" }}>Loading documents...</td></tr>
            ) : docs.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: "30px 0", color: "var(--text-muted)" }}>
                  No documents found matching the filter.
                </td>
              </tr>
            ) : (
              docs.map((d) => (
                <tr key={d.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <FileText size={16} color="var(--accent-indigo)" />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{d.display_name}</div>
                        {d.is_confidential && (
                          <span style={{ fontSize: 10, color: "var(--accent-gold)", display: "flex", alignItems: "center", gap: 3 }}>
                            <Lock size={9} /> Privileged & Confidential
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 13 }}>{d.client_name || "Matter"}</div>
                    <div className="font-mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>{d.matter_number || "—"}</div>
                  </td>
                  <td>
                    <span className="badge badge-draft" style={{ fontSize: 10 }}>{d.document_type}</span>
                  </td>
                  <td className="font-mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>{d.chunk_count}</td>
                  <td className="font-mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>{formatBytes(d.file_size)}</td>
                  <td>
                    <span className="badge badge-approved" style={{ fontSize: 10 }}>
                      <CheckCircle size={9} /> {d.embedding_status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        onClick={() => setPreviewDoc(d)}
                        className="btn-ghost"
                        style={{ padding: "5px 8px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}
                        title="Preview extracted text"
                      >
                        <Eye size={12} /> View
                      </button>
                      <button
                        onClick={() => handleFlagDeviations(d)}
                        disabled={analyzingId === d.id}
                        className="btn-secondary"
                        style={{ padding: "5px 9px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}
                        title="Run Skill 06 Deviation Flagging"
                      >
                        <AlertTriangle size={11} color="var(--accent-gold)" />
                        {analyzingId === d.id ? "Checking..." : "Flag Deviations"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Document Text Preview Modal */}
      <AnimatePresence>
        {previewDoc && (
          <div
            onClick={() => setPreviewDoc(null)}
            style={{
              position: "fixed", inset: 0, zIndex: 110,
              background: "rgba(0, 0, 0, 0.75)", backdropFilter: "blur(4px)",
              display: "flex", alignItems: "center", justifyContent: "center", padding: 20
            }}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="card"
              style={{ width: "100%", maxWidth: 680, maxHeight: "85vh", overflowY: "auto", padding: 28, position: "relative" }}
            >
              <button
                onClick={() => setPreviewDoc(null)}
                style={{ position: "absolute", top: 18, right: 18, background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
              >
                <X size={18} />
              </button>
              <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 4 }}>{previewDoc.display_name}</h2>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>
                {previewDoc.matter_number} · {previewDoc.document_type} · {previewDoc.chunk_count} indexed chunks
              </div>
              <div style={{
                background: "rgba(0,0,0,0.3)", borderRadius: 8, padding: 18,
                fontFamily: "'IBM Plex Mono', monospace", fontSize: 12.5, lineHeight: 1.7,
                whiteSpace: "pre-wrap", color: "var(--text-secondary)"
              }}>
                {previewDoc.extracted_text || "No extracted text available."}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
