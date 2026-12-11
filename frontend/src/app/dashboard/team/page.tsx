"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Users, Plus, Shield, Mail } from "lucide-react";
import toast from "react-hot-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { TeamMember } from "@/lib/types";

const ROLE_LABELS: Record<string, string> = {
  admin: "Firm Admin",
  founder: "Founder / Sr. Advocate",
  senior_associate: "Senior Associate",
  associate: "Associate",
  paralegal: "Paralegal / Clerk",
};

const ROLE_COLORS: Record<string, string> = {
  admin: "#EF4444",
  founder: "#D97706",
  senior_associate: "#6366F1",
  associate: "#06B6D4",
  paralegal: "#10B981",
};

export default function TeamPage() {
  const queryClient = useQueryClient();
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    role: "associate",
    bar_council_number: "",
  });

  const { data: team = [], isLoading } = useQuery({
    queryKey: ["teamMembers"],
    queryFn: () => api.getTeam(),
  });

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.email.trim()) {
      return toast.error("Name and email are required");
    }

    setSubmitting(true);
    try {
      await api.inviteTeamMember(form);
      toast.success(`Team member ${form.full_name} added!`);
      setForm({ full_name: "", email: "", role: "associate", bar_council_number: "" });
      setShowInviteModal(false);
      queryClient.invalidateQueries({ queryKey: ["teamMembers"] });
    } catch (err: any) {
      toast.error(err.message || "Failed to invite team member");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (memberId: string, newRole: string) => {
    try {
      await api.updateTeamMember(memberId, { role: newRole });
      toast.success("Role updated & logged to audit trail");
      queryClient.invalidateQueries({ queryKey: ["teamMembers"] });
    } catch (err: any) {
      toast.error(err.message || "Failed to update role");
    }
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 4, display: "flex", alignItems: "center", gap: 10 }}>
            <Users size={24} color="var(--accent-indigo)" /> Team & Permissions
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>
            Manage advocates, associates, paralegals, and role-based approval rights.
          </p>
        </div>
        <button
          onClick={() => setShowInviteModal(true)}
          className="btn-primary"
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px" }}
        >
          <Plus size={16} /> Invite Member
        </button>
      </div>

      {/* Team Table */}
      <div className="table-container" style={{ marginBottom: 32 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              <th>Bar Council Reg</th>
              <th>Assigned Matters</th>
              <th>Status</th>
              <th>Reassign Role</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: "30px 0" }}>Loading team...</td></tr>
            ) : (
              team.map((m: TeamMember) => (
                <tr key={m.id}>
                  <td>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{m.full_name}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
                        <Mail size={11} /> {m.email}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        background: `${ROLE_COLORS[m.role] || "#6366F1"}18`,
                        color: ROLE_COLORS[m.role] || "#6366F1",
                        border: `1px solid ${ROLE_COLORS[m.role] || "#6366F1"}30`,
                        fontSize: 11
                      }}
                    >
                      {ROLE_LABELS[m.role] || m.role}
                    </span>
                  </td>
                  <td className="font-mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {m.bar_council_number || "—"}
                  </td>
                  <td style={{ fontSize: 13, fontWeight: 600 }}>{m.assigned_matters} matters</td>
                  <td>
                    <span className={`badge badge-${m.status === "active" ? "approved" : "pending"}`} style={{ fontSize: 10 }}>
                      {m.status === "active" ? "Active" : "Invited"}
                    </span>
                  </td>
                  <td>
                    <select
                      className="form-input"
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      value={m.role}
                      onChange={(e) => handleRoleChange(m.id, e.target.value)}
                    >
                      <option value="founder">Founder / Partner</option>
                      <option value="senior_associate">Senior Associate</option>
                      <option value="associate">Associate</option>
                      <option value="paralegal">Paralegal</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Role Capabilities Matrix */}
      <div className="card" style={{ padding: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
          <Shield size={16} color="var(--accent-indigo)" /> Role Permission Matrix
        </h2>
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 18 }}>
          Enforces Bar Council compliance: Associates draft; only Senior Advocates & Founders approve.
        </p>

        <div className="table-container">
          <table className="table" style={{ fontSize: 13 }}>
            <thead>
              <tr>
                <th>Capability</th>
                <th>Admin</th>
                <th>Founder</th>
                <th>Sr. Associate</th>
                <th>Associate</th>
                <th>Paralegal</th>
              </tr>
            </thead>
            <tbody>
              {[
                { cap: "Access All Firm Matters", admin: true, founder: true, sr: false, assoc: false, para: false },
                { cap: "Generate AI Drafts", admin: true, founder: true, sr: true, assoc: true, para: false },
                { cap: "Approve AI Review Queue", admin: true, founder: true, sr: true, assoc: false, para: false },
                { cap: "Lock Strategy Notes", admin: true, founder: true, sr: false, assoc: false, para: false },
                { cap: "Approve Invoices & Billing", admin: true, founder: true, sr: false, assoc: false, para: false },
                { cap: "Upload Matter Documents", admin: true, founder: true, sr: true, assoc: true, para: true },
                { cap: "View Immutable Audit Trail", admin: true, founder: true, sr: false, assoc: false, para: false },
              ].map((row, i) => (
                <tr key={i}>
                  <td style={{ fontWeight: 600 }}>{row.cap}</td>
                  <td>{row.admin ? "✅" : "—"}</td>
                  <td>{row.founder ? "✅" : "—"}</td>
                  <td>{row.sr ? "✅" : "—"}</td>
                  <td>{row.assoc ? "✅" : "—"}</td>
                  <td>{row.para ? "✅" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invite Modal */}
      <AnimatePresence>
        {showInviteModal && (
          <div style={{
            position: "fixed", inset: 0, zIndex: 100,
            background: "rgba(0, 0, 0, 0.75)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="card"
              style={{ width: "100%", maxWidth: 480, padding: 28 }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16 }}>Invite Team Member</h2>
              <form onSubmit={handleInvite} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Full Name</label>
                  <input
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Email Address</label>
                  <input
                    type="email"
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Role</label>
                    <select
                      className="form-input"
                      style={{ width: "100%", marginTop: 4 }}
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                    >
                      <option value="associate">Associate</option>
                      <option value="senior_associate">Senior Associate</option>
                      <option value="founder">Founder / Partner</option>
                      <option value="paralegal">Paralegal</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Bar Council Reg No.</label>
                    <input
                      placeholder="e.g. D/1234/2020"
                      className="form-input"
                      style={{ width: "100%", marginTop: 4 }}
                      value={form.bar_council_number}
                      onChange={(e) => setForm({ ...form, bar_council_number: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button type="button" onClick={() => setShowInviteModal(false)} className="btn-secondary" style={{ padding: "8px 16px" }}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: "8px 20px" }}>
                    {submitting ? "Adding..." : "Send Invitation"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
