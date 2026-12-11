/**
 * LegalOS Frontend API Client
 */
import {
  User,
  Matter,
  Hearing,
  Invoice,
  AiOutput,
  DashboardSummary,
  DocumentRecord,
  ClientRecord,
  TeamMember,
} from "./types";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";

function getHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  
  if (typeof window !== "undefined") {
    const token = sessionStorage.getItem("legalos_token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const storedUser = sessionStorage.getItem("legalos_user");
    if (storedUser) {
      try {
        const user = JSON.parse(storedUser);
        if (user && user.id) {
          headers["X-User-Id"] = user.id;
        }
      } catch (e) {
        console.error("Error parsing stored user for API headers", e);
      }
    }
  }
  
  return headers;
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${BACKEND_URL}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...getHeaders(),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    let errorJson;
    try {
      errorJson = JSON.parse(errorText);
    } catch {
      // Not JSON
    }
    throw new Error(errorJson?.detail || errorText || `API Error: ${response.status}`);
  }

  // Handle file downloads or empty responses
  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("text/csv")) {
    return response as any;
  }

  const text = await response.text();
  return text ? JSON.parse(text) : ({} as any);
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    apiRequest<{ token: string; user: User }>("/api/v1/users/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  requestPasswordReset: (email: string) =>
    apiRequest<{ status: string; message: string }>("/api/v1/users/request-password-reset", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
    
  getUsers: () => apiRequest<User[]>("/api/v1/users"),
  
  // Matters
  getMatters: (filters?: { status?: string; case_type?: string; court?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, val]) => {
        if (val) params.append(key, val);
      });
    }
    const query = params.toString();
    return apiRequest<Matter[]>(`/api/v1/matters${query ? `?${query}` : ""}`);
  },
  
  getMatter: (id: string) => apiRequest<Matter>(`/api/v1/matters/${id}`),
  
  createMatter: (data: Partial<Matter>) =>
    apiRequest("/api/v1/matters", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    
  updateMatterStatus: (id: string, status: string) =>
    apiRequest<Matter>(`/api/v1/matters/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  updateMatter: (id: string, data: Partial<Matter>) =>
    apiRequest<Matter>(`/api/v1/matters/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  // Dashboard
  getDashboardSummary: () => apiRequest<DashboardSummary>("/api/v1/dashboard/summary"),
  getTodayHearings: () => apiRequest<Hearing[]>("/api/v1/dashboard/hearings/today"),
  getAiQueue: () => apiRequest<AiOutput[]>("/api/v1/dashboard/ai-queue"),

  // Strategy Note
  getStrategy: (matterId: string) => apiRequest(`/api/v1/matters/${matterId}/strategy`),
  generateStrategy: (matterId: string, transcript: string) =>
    apiRequest(`/api/v1/matters/${matterId}/strategy/generate`, {
      method: "POST",
      body: JSON.stringify({ discussion_transcript: transcript }),
    }),
  lockStrategy: (matterId: string) =>
    apiRequest(`/api/v1/matters/${matterId}/strategy/lock`, {
      method: "POST",
    }),
  getStrategyExportUrl: (matterId: string) =>
    `${BACKEND_URL}/api/v1/matters/${matterId}/strategy/export`,

  // Multi-Agent Workflows & Vakalatnama eSign
  draftPleadingBundle: (matterId: string, petitionType?: string) =>
    apiRequest("/api/v1/workflows/draft-pleading", {
      method: "POST",
      body: JSON.stringify({ matter_id: matterId, petition_type: petitionType || "Execution & Interim Relief Application" }),
    }),
  generateVakalatnama: (matterId: string) =>
    apiRequest<{ esign_id: string; matter_id: string; esign_status: string; provider: string; vakalatnama_html: string }>(
      "/api/v1/workflows/vakalatnama",
      {
        method: "POST",
        body: JSON.stringify({ matter_id: matterId }),
      }
    ),
  completeEsign: (esignId: string, signerName?: string) =>
    apiRequest(`/api/v1/workflows/esign/${esignId}/complete`, {
      method: "POST",
      body: JSON.stringify({ signer_name: signerName }),
    }),

  // Hearings
  getHearings: (matterId?: string) =>
    matterId ? apiRequest<Hearing[]>(`/api/v1/matters/${matterId}/hearings`) : apiRequest<Hearing[]>("/api/v1/hearings"),
  logHearing: (matterId: string, data: Partial<Hearing>) =>
    apiRequest(`/api/v1/matters/${matterId}/hearings`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  approveClientUpdate: (hearingId: string) =>
    apiRequest(`/api/v1/hearings/${hearingId}/client-update/approve`, {
      method: "POST",
    }),

  // Invoices
  getInvoices: (matterId?: string) =>
    matterId ? apiRequest<Invoice[]>(`/api/v1/matters/${matterId}/invoices`) : apiRequest<Invoice[]>("/api/v1/invoices"),
  createInvoice: (matterId: string, data: Partial<Invoice>) =>
    apiRequest(`/api/v1/matters/${matterId}/invoices`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  approveInvoice: (invoiceId: string) =>
    apiRequest(`/api/v1/invoices/${invoiceId}/approve`, {
      method: "POST",
    }),
  markInvoicePaid: (invoiceId: string, paymentReference?: string) =>
    apiRequest(`/api/v1/invoices/${invoiceId}/mark-paid`, {
      method: "POST",
      body: JSON.stringify({ payment_reference: paymentReference }),
    }),

  // Documents & RAG
  getDocuments: (filters?: { matter_id?: string; category?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.append(k, v);
      });
    }
    const qs = params.toString();
    return apiRequest<DocumentRecord[]>(`/api/v1/documents${qs ? `?${qs}` : ""}`);
  },
  uploadDocument: async (formData: FormData): Promise<DocumentRecord> => {
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = sessionStorage.getItem("legalos_token");
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const storedUser = sessionStorage.getItem("legalos_user");
      if (storedUser) {
        try {
          const u = JSON.parse(storedUser);
          if (u?.id) headers["X-User-Id"] = u.id;
        } catch {
          // ignore
        }
      }
    }
    const res = await fetch(`${BACKEND_URL}/api/v1/documents/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || `Upload failed: ${res.status}`);
    }
    return res.json();
  },
  queryDocumentsRag: (query: string, matterId?: string) =>
    apiRequest("/api/v1/documents/query", {
      method: "POST",
      body: JSON.stringify({ query, matter_id: matterId }),
    }),
  analyzeDocumentDeviations: (docId: string) =>
    apiRequest(`/api/v1/documents/${docId}/analyze-deviations`, {
      method: "POST",
    }),

  // Clients
  getClients: (search?: string) =>
    apiRequest<ClientRecord[]>(`/api/v1/clients${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  createClient: (data: Partial<ClientRecord>) =>
    apiRequest<ClientRecord>("/api/v1/clients", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Team & Settings
  getTeam: () => apiRequest<TeamMember[]>("/api/v1/team"),
  inviteTeamMember: (data: { full_name: string; email: string; role: string; bar_council_number?: string }) =>
    apiRequest<TeamMember>("/api/v1/team/invite", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateTeamMember: (memberId: string, data: { role?: string; is_active?: boolean }) =>
    apiRequest(`/api/v1/team/${memberId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  getSettings: () => apiRequest<Record<string, any>>("/api/v1/settings"),
  updateSettings: (data: Record<string, any>) =>
    apiRequest<Record<string, any>>("/api/v1/settings", {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  // Global Search & Notifications
  globalSearch: (q: string) =>
    apiRequest<{ matters: any[]; documents: any[]; clients: any[]; hearings: any[] }>(
      `/api/v1/search?q=${encodeURIComponent(q)}`
    ),
  getNotifications: () => apiRequest<{ count: number; items: any[] }>("/api/v1/notifications"),

  // Judicial & Citation Verification
  getCauseList: (court?: string) =>
    apiRequest<{ synced_at: string; source: string; matched_count: number; entries: any[] }>(
      `/api/v1/judicial/cause-list${court ? `?court=${encodeURIComponent(court)}` : ""}`
    ),
  importCauseListItem: (entry: any) =>
    apiRequest("/api/v1/judicial/cause-list/import", {
      method: "POST",
      body: JSON.stringify(entry),
    }),
  analyzeCourtOrder: async (formData: FormData) => {
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = sessionStorage.getItem("legalos_token");
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const storedUser = sessionStorage.getItem("legalos_user");
      if (storedUser) {
        try {
          const u = JSON.parse(storedUser);
          if (u?.id) headers["X-User-Id"] = u.id;
        } catch {
          // ignore
        }
      }
    }
    const res = await fetch(`${BACKEND_URL}/api/v1/judicial/analyze-order`, {
      method: "POST",
      headers,
      body: formData,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || `Order analysis failed: ${res.status}`);
    }
    return res.json();
  },
  verifyAiOutputCitations: (outputId: string) =>
    apiRequest(`/api/v1/ai-skills/${outputId}/verify-citations`),
  verifyCitationsText: (text: string, outputId?: string) =>
    apiRequest("/api/v1/citations/verify", {
      method: "POST",
      body: JSON.stringify({ text, output_id: outputId, log_audit: true }),
    }),

  // AI Skills generic
  getAiSkillsQueue: () => apiRequest<AiOutput[]>("/api/v1/ai-skills/queue"),
  runAiSkill: (skillName: string, matterId: string, inputData: Record<string, unknown>) =>
    apiRequest("/api/v1/ai-skills/run", {
      method: "POST",
      body: JSON.stringify({ skill_name: skillName, matter_id: matterId, input_data: inputData }),
    }),
  reviewAiOutput: (outputId: string, status: string, finalOutput?: string, notes?: string) =>
    apiRequest(`/api/v1/ai-skills/${outputId}/review`, {
      method: "POST",
      body: JSON.stringify({ review_status: status, final_output: finalOutput, review_notes: notes }),
    }),

  // Audit Logs
  getAuditLogs: (matterId?: string) =>
    apiRequest(`/api/v1/audit${matterId ? `?matter_id=${matterId}` : ""}`),
  exportAuditLogsUrl: (matterId?: string) =>
    `${BACKEND_URL}/api/v1/audit/export${matterId ? `?matter_id=${matterId}` : ""}`
};
