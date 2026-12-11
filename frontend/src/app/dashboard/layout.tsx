"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Scale, LayoutDashboard, Briefcase, Calendar, FileText,
  Receipt, Users, Shield, Settings, LogOut, Bell,
  ChevronRight, Menu, X, Brain, Search, Activity, AlertTriangle, ArrowRight
} from "lucide-react";
import { api } from "@/lib/api";

interface User {
  email: string;
  role: string;
  name?: string;
  full_name?: string;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["admin","founder","senior_associate","associate","paralegal","client"] },
  { href: "/dashboard/matters", label: "Matters", icon: Briefcase, roles: ["admin","founder","senior_associate","associate","paralegal","client"] },
  { href: "/dashboard/hearings", label: "Hearings", icon: Calendar, roles: ["admin","founder","senior_associate","associate","paralegal"] },
  { href: "/dashboard/documents", label: "Documents", icon: FileText, roles: ["admin","founder","senior_associate","associate","paralegal"] },
  { href: "/dashboard/ai-queue", label: "AI Review Queue", icon: Brain, roles: ["admin","founder","senior_associate"] },
  { href: "/dashboard/invoices", label: "Invoices", icon: Receipt, roles: ["admin","founder","senior_associate"] },
  { href: "/dashboard/clients", label: "Clients", icon: Users, roles: ["admin","founder","senior_associate"] },
  { href: "/dashboard/audit", label: "Audit Trail", icon: Shield, roles: ["admin","founder"] },
  { href: "/dashboard/team", label: "Team", icon: Users, roles: ["admin"] },
  { href: "/dashboard/settings", label: "Settings", icon: Settings, roles: ["admin","founder"] },
];

const ROLE_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  admin:            { label: "Admin",            color: "#EF4444", bg: "rgba(239,68,68,0.1)"    },
  founder:          { label: "Founder",          color: "#D97706", bg: "rgba(217,119,6,0.1)"    },
  senior_associate: { label: "Sr. Associate",    color: "#6366F1", bg: "rgba(99,102,241,0.1)"  },
  associate:        { label: "Associate",        color: "#06B6D4", bg: "rgba(6,182,212,0.1)"    },
  paralegal:        { label: "Paralegal",        color: "#10B981", bg: "rgba(16,185,129,0.1)"   },
  client:           { label: "Client",           color: "#9CA3AF", bg: "rgba(156,163,175,0.1)"  },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Command Palette (Cmd+K) state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{ matters: any[]; documents: any[]; clients: any[]; hearings: any[] } | null>(null);

  // Notifications state
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ count: number; items: any[] }>({ count: 0, items: [] });

  useEffect(() => {
    const stored = sessionStorage.getItem("legalos_user");
    if (!stored) { router.push("/auth/login"); return; }
    setUser(JSON.parse(stored));
  }, [router]);

  // Fetch live notifications
  useEffect(() => {
    if (!user) return;
    api.getNotifications()
      .then((res) => setNotifications(res))
      .catch(() => {});
  }, [user, pathname]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Debounced search query
  useEffect(() => {
    if (!searchOpen) return;
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      api.globalSearch(searchQuery)
        .then((res) => setSearchResults(res))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  const handleLogout = () => {
    sessionStorage.removeItem("legalos_user");
    sessionStorage.removeItem("legalos_token");
    router.push("/auth/login");
  };

  if (!user) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-primary)" }}>
      <div className="ai-thinking">
        <div className="ai-thinking-dots">
          <div className="ai-thinking-dot" />
          <div className="ai-thinking-dot" />
          <div className="ai-thinking-dot" />
        </div>
        Loading LegalOS...
      </div>
    </div>
  );

  const roleConf = ROLE_CONFIG[user.role] || ROLE_CONFIG.associate;
  const visibleNav = NAV_ITEMS.filter((n) => n.roles.includes(user.role));
  const initials = (user.full_name || user.name || "User").split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  const flatResults = searchResults
    ? [
        ...searchResults.matters,
        ...searchResults.documents,
        ...searchResults.clients,
        ...searchResults.hearings,
      ]
    : [];

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "var(--bg-primary)" }}>
      {/* Mobile overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 39 }}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{ x: sidebarOpen ? 0 : undefined }}
        className={`sidebar ${sidebarOpen ? "open" : ""}`}
        style={{ zIndex: 40 }}
      >
        {/* Logo */}
        <div className="sidebar-logo">
          <Link href="/dashboard" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 8 }}>
            <Scale size={20} color="var(--accent-indigo)" strokeWidth={2.5} />
            <span style={{ fontWeight: 800, fontSize: 17, letterSpacing: "-0.02em" }}>
              Legal<span style={{ color: "var(--accent-indigo)" }}>OS</span>
            </span>
          </Link>
          <div style={{ marginTop: 12 }}>
            <span
              className="badge"
              style={{ background: roleConf.bg, color: roleConf.color, border: `1px solid ${roleConf.color}30`, fontSize: 10 }}
            >
              {roleConf.label}
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: "12px 0", overflowY: "auto" }}>
          <div className="sidebar-section-label">Navigation</div>
          {visibleNav.map((item) => {
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} style={{ textDecoration: "none" }} onClick={() => setSidebarOpen(false)}>
                <div className={`sidebar-nav-item ${active ? "active" : ""}`} id={`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`}>
                  <item.icon size={16} />
                  <span>{item.label}</span>
                  {active && <ChevronRight size={12} style={{ marginLeft: "auto" }} />}
                </div>
              </Link>
            );
          })}
        </nav>

        {/* User Profile */}
        <div style={{ padding: "16px 12px", borderTop: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10 }}>
            <div style={{
              width: 34, height: 34, borderRadius: "50%",
              background: `linear-gradient(135deg, ${roleConf.color}80, ${roleConf.color})`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 12, fontWeight: 700, color: "white", flexShrink: 0
            }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user.full_name || user.name || "User"}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user.email}
              </div>
            </div>
            <button
              id="logout-button"
              onClick={handleLogout}
              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4 }}
              title="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Main */}
      <div className="main-content" style={{ flex: 1 }}>
        {/* Topbar */}
        <div className="topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              className="btn-ghost"
              style={{ padding: 8, display: "none" }}
              onClick={() => setSidebarOpen(true)}
              id="menu-toggle"
            >
              <Menu size={18} />
            </button>

            {/* Breadcrumb */}
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, color: "var(--text-muted)" }}>
              <Scale size={14} color="var(--accent-indigo)" />
              <span>LegalOS</span>
              <ChevronRight size={12} />
              <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>
                {visibleNav.find(n => pathname === n.href || (n.href !== "/dashboard" && pathname.startsWith(n.href)))?.label || "Dashboard"}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, position: "relative" }}>
            {/* Search Button -> Opens Cmd+K Palette */}
            <button
              id="global-search-trigger"
              onClick={() => setSearchOpen(true)}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                borderRadius: 8, padding: "7px 14px",
                fontSize: 13, color: "var(--text-muted)", cursor: "pointer"
              }}
            >
              <Search size={14} />
              <span>Search matters, docs...</span>
              <span style={{ fontSize: 10, background: "var(--bg-elevated)", padding: "2px 6px", borderRadius: 4 }}>⌘K</span>
            </button>

            {/* Notifications */}
            <div style={{ position: "relative" }}>
              <button
                id="notifications-btn"
                onClick={() => setNotifOpen((p) => !p)}
                style={{
                  position: "relative", background: "var(--bg-card)",
                  border: "1px solid var(--border)", borderRadius: 8,
                  padding: "7px 10px", cursor: "pointer", color: "var(--text-secondary)"
                }}
              >
                <Bell size={16} />
                {notifications.count > 0 && (
                  <span style={{
                    position: "absolute", top: -4, right: -4,
                    minWidth: 16, height: 16, borderRadius: "999px",
                    background: "var(--accent-red)", color: "white",
                    fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center",
                    padding: "0 4px"
                  }}>
                    {notifications.count}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="card"
                    style={{
                      position: "absolute", right: 0, top: 44, width: 340,
                      padding: 16, zIndex: 80, boxShadow: "0 12px 32px rgba(0,0,0,0.45)"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>Actionable Alerts ({notifications.count})</span>
                      <button onClick={() => setNotifOpen(false)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                        <X size={14} />
                      </button>
                    </div>
                    {notifications.items.length === 0 ? (
                      <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "12px 0", textAlign: "center" }}>
                        All caught up — no pending alerts.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto" }}>
                        {notifications.items.map((n: any) => (
                          <Link
                            key={n.id}
                            href={n.href}
                            onClick={() => setNotifOpen(false)}
                            style={{ textDecoration: "none" }}
                          >
                            <div style={{
                              padding: "10px 12px", borderRadius: 8,
                              background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)",
                              display: "flex", alignItems: "flex-start", gap: 10
                            }}>
                              <AlertTriangle size={14} color={n.severity === "warning" ? "var(--accent-gold)" : "var(--accent-indigo)"} style={{ flexShrink: 0, marginTop: 2 }} />
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{n.title}</div>
                                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{n.detail}</div>
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Activity -> Audit Trail */}
            <Link href="/dashboard/audit" title="Audit Trail">
              <button style={{
                background: "var(--bg-card)", border: "1px solid var(--border)",
                borderRadius: 8, padding: "7px 10px", cursor: "pointer", color: "var(--text-secondary)"
              }}>
                <Activity size={16} />
              </button>
            </Link>
          </div>
        </div>

        {/* Page content */}
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="page-content"
        >
          {children}
        </motion.div>
      </div>

      {/* Global Search Command Palette Modal (Cmd+K) */}
      <AnimatePresence>
        {searchOpen && (
          <div
            onClick={() => setSearchOpen(false)}
            style={{
              position: "fixed", inset: 0, zIndex: 120,
              background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)",
              display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "12vh", paddingLeft: 16, paddingRight: 16
            }}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -10 }}
              className="card"
              style={{ width: "100%", maxWidth: 580, padding: 0, overflow: "hidden", border: "1px solid var(--accent-indigo)" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
                <Search size={16} color="var(--accent-indigo)" />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search matters, case numbers, documents, clients..."
                  style={{
                    flex: 1, background: "transparent", border: "none", outline: "none",
                    color: "var(--text-primary)", fontSize: 14
                  }}
                />
                <button onClick={() => setSearchOpen(false)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                  <X size={16} />
                </button>
              </div>

              <div style={{ maxHeight: 360, overflowY: "auto", padding: 12 }}>
                {!searchQuery.trim() ? (
                  <div style={{ padding: "16px 12px", fontSize: 12, color: "var(--text-muted)" }}>
                    Type to search across all matters, documents, clients, and hearings. Press <kbd>Esc</kbd> to close.
                  </div>
                ) : flatResults.length === 0 ? (
                  <div style={{ padding: "24px 12px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                    No matches found for &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {flatResults.map((item: any) => (
                      <button
                        key={`${item.type}-${item.id}`}
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery("");
                          router.push(item.href);
                        }}
                        style={{
                          width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: 8,
                          background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)",
                          cursor: "pointer", display: "flex", alignItems: "center", gap: 12
                        }}
                      >
                        <span className="badge badge-ai" style={{ fontSize: 10, textTransform: "uppercase" }}>
                          {item.type}
                        </span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{item.title}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{item.subtitle}</div>
                        </div>
                        <ArrowRight size={13} color="var(--text-muted)" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
