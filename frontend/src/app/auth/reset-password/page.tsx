"use client";
import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Scale, Mail, ArrowLeft, CheckCircle, ArrowRight } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/lib/api";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return toast.error("Enter your email address");
    setLoading(true);
    try {
      await api.requestPasswordReset(email);
      setSent(true);
      toast.success("Password reset instructions sent!");
    } catch (err: any) {
      toast.error(err.message || "Failed to send reset link");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "var(--bg-primary)", padding: 24
    }}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="card"
        style={{ width: "100%", maxWidth: 440, padding: 36 }}
      >
        <Link href="/auth/login" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text-muted)", fontSize: 13, marginBottom: 24 }}>
          <ArrowLeft size={14} /> Back to Sign In
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <Scale size={22} color="var(--accent-indigo)" />
          <span style={{ fontWeight: 800, fontSize: 18 }}>Legal<span style={{ color: "var(--accent-indigo)" }}>OS</span></span>
        </div>

        {sent ? (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--accent-emerald)", marginBottom: 10 }}>
              <CheckCircle size={22} />
              <h1 style={{ fontSize: 20, fontWeight: 800 }}>Check your email</h1>
            </div>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, lineHeight: 1.6, marginBottom: 24 }}>
              If an account exists for <strong>{email}</strong>, we have dispatched password reset instructions.
            </p>
            <Link href="/auth/login" style={{ textDecoration: "none" }}>
              <button className="btn-primary" style={{ width: "100%", padding: "11px" }}>Return to Sign In</button>
            </Link>
          </div>
        ) : (
          <>
            <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>Reset your password</h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 13.5, marginBottom: 24 }}>
              Enter your firm email address to receive password recovery instructions.
            </p>

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label className="form-label">Email address</label>
                <div style={{ position: "relative" }}>
                  <Mail size={15} style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input
                    type="email"
                    className="form-input"
                    style={{ paddingLeft: 40, width: "100%" }}
                    placeholder="you@legalos.dev"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary" style={{ padding: "12px", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                {loading ? "Sending..." : <>Send Reset Link <ArrowRight size={14} /></>}
              </button>
            </form>
          </>
        )}
      </motion.div>
    </div>
  );
}
