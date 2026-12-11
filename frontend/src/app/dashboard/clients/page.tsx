"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users, Plus, Mail, Phone, Building,
  Search, ExternalLink
} from "lucide-react";
import Link from "next/link";
import toast from "react-hot-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { ClientRecord } from "@/lib/types";

const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default function ClientsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    primary_counsel: "Arjun Sharma (Founder)",
  });

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["clients", search],
    queryFn: () => api.getClients(search || undefined),
  });

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) {
      return toast.error("Client name and email are required");
    }

    setSubmitting(true);
    try {
      await api.createClient(form);
      toast.success("New client registered & logged to audit trail!");
      setForm({ name: "", company: "", email: "", phone: "", primary_counsel: "Arjun Sharma (Founder)" });
      setShowAddModal(false);
      queryClient.invalidateQueries({ queryKey: ["clients"] });
    } catch (err: any) {
      toast.error(err.message || "Failed to register client");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 4, display: "flex", alignItems: "center", gap: 10 }}>
            <Users size={24} color="var(--accent-indigo)" /> Clients
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>
            Client contacts, live matter associations, billing history, and portal credentials.
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="btn-primary"
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px" }}
        >
          <Plus size={16} /> Add Client
        </button>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        {[
          { label: "Total Clients", value: clients.length.toString(), color: "var(--accent-indigo)" },
          { label: "Active Matters", value: clients.reduce((s, c) => s + (c.active_matters_count || 0), 0).toString(), color: "var(--accent-emerald)" },
          { label: "Total Billed", value: fmt(clients.reduce((s, c) => s + (c.total_billed_amount || 0), 0)), color: "var(--accent-cyan)" },
        ].map((s) => (
          <div key={s.label} className="stat-card">
            <div className="stat-label">{s.label}</div>
            <div className="stat-value" style={{ color: s.color, fontSize: 22 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Search */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ position: "relative", maxWidth: 360 }}>
          <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input
            className="form-input"
            style={{ paddingLeft: 38, width: "100%" }}
            placeholder="Search by client name, organization, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Client Cards Grid */}
      {isLoading ? (
        <div style={{ padding: 40, textAlign: "center" }}>Loading clients...</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 18 }}>
          {clients.map((c: ClientRecord) => (
            <motion.div
              key={c.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="card"
              style={{ padding: 22, display: "flex", flexDirection: "column", justifyContent: "space-between" }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div>
                    <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 2 }}>{c.name}</h3>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                      <Building size={11} /> {c.company}
                    </div>
                  </div>
                  <span className="badge badge-approved" style={{ fontSize: 10 }}>
                    {c.portal_active ? "Portal Active" : "Inactive"}
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--text-secondary)", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Mail size={12} color="var(--text-muted)" /> {c.email}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Phone size={12} color="var(--text-muted)" /> {c.phone}
                  </div>
                </div>

                <div style={{
                  background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--border)",
                  borderRadius: 8, padding: "10px 14px", marginBottom: 16, display: "flex", justifyContent: "space-between"
                }}>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Active Matters</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "var(--accent-indigo)" }}>{c.active_matters_count}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Total Billed</div>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{fmt(c.total_billed_amount || 0)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Outstanding</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: (c.outstanding_amount || 0) === 0 ? "var(--accent-emerald)" : "var(--accent-gold)" }}>
                      {fmt(c.outstanding_amount || 0)}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  Lead: {c.primary_counsel.split(" ")[0]}
                </span>
                <Link href="/dashboard/matters" style={{ textDecoration: "none" }}>
                  <button className="btn-ghost" style={{ padding: "5px 10px", fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>
                    View Matters <ExternalLink size={11} />
                  </button>
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Add Client Modal */}
      <AnimatePresence>
        {showAddModal && (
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
              style={{ width: "100%", maxWidth: 500, padding: 28, position: "relative" }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16 }}>Register New Client</h2>
              <form onSubmit={handleAddClient} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Client / Contact Name</label>
                  <input
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Company / Entity Name</label>
                  <input
                    className="form-input"
                    style={{ width: "100%", marginTop: 4 }}
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                  />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Email</label>
                    <input
                      type="email"
                      className="form-input"
                      style={{ width: "100%", marginTop: 4 }}
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Phone</label>
                    <input
                      className="form-input"
                      style={{ width: "100%", marginTop: 4 }}
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary" style={{ padding: "8px 16px" }}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: "8px 20px" }}>
                    {submitting ? "Saving..." : "Register & Invite"}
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
