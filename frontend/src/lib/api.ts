const API_URL = "http://localhost:8005/api";
const AUTH_URL = "http://localhost:8005/auth";

const fetchWithAuth = async (url: string, options: RequestInit = {}) => {
    let token = null;
    if (typeof window !== "undefined") {
        token = localStorage.getItem("token");
    }
    
    const headers = new Headers(options.headers || {});
    if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
    }
    
    const res = await fetch(url, { ...options, headers });
    
    // Auth redirect on 401
    if (res.status === 401 && typeof window !== "undefined") {
        // Prevent redirect loops if already on login
        if (window.location.pathname !== "/login") {
            localStorage.removeItem("token");
            window.location.href = "/login";
        }
    }
    
    return res;
};

// ─── AUTHENTICATION ─────────────────────────────────────────────────────────
export const loginAPI = async (username: string, password: string): Promise<{access_token: string, token_type: string}> => {
    const formData = new URLSearchParams();
    formData.append("username", username);
    formData.append("password", password);
    
    const res = await fetch(`${AUTH_URL}/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: formData
    });
    if (!res.ok) {
        const error = await res.json();
        throw new Error(error.detail || "Invalid username or password");
    }
    return res.json();
};

export const getMeAPI = async (): Promise<any> => {
    const res = await fetchWithAuth(`${AUTH_URL}/me`);
    if (!res.ok) throw new Error("Failed to fetch user");
    return res.json();
};

// ─── DOMAIN MODELS ──────────────────────────────────────────────────────────

export interface EurekaNode {
    id: number;
    name: string;
    url: string;
    location?: string | null;  // PDC or DR
    is_enabled: boolean;
}

export interface EurekaInstance {
    id: number;
    instanceId: string;
    ipAddr: string;
    port: number;
    status: string;
    swaggerUrl?: string | null;
    lastUpdatedTimestamp?: number;
    registrationTimestamp?: number;
    lastRenewalTimestamp?: number;
}

export interface EurekaApp {
    name: string;
    instances: EurekaInstance[];
}

export interface EurekaServiceResponse {
    node_id: number;
    node_name: string;
    node_location?: string | null;
    url: string;
    status: string;
    error: string | null;
    uptime?: string;
    apps: EurekaApp[];
}

export const getNodes = async (): Promise<EurekaNode[]> => {
    const res = await fetchWithAuth(`${API_URL}/nodes/`);
    if (!res.ok) throw new Error("Failed to fetch nodes");
    return res.json();
};

export const createNode = async (node: Partial<EurekaNode>): Promise<EurekaNode> => {
    const res = await fetchWithAuth(`${API_URL}/nodes/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: node.name,
            url: node.url,
            location: node.location ?? null,
            is_enabled: node.is_enabled ?? true
        }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to create node");
    }
    return res.json();
};

export const updateNode = async (id: number, node: Partial<EurekaNode>): Promise<EurekaNode> => {
    const res = await fetchWithAuth(`${API_URL}/nodes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(node),
    });
    if (!res.ok) throw new Error("Failed to update node");
    return res.json();
};

export const deleteNode = async (id: number): Promise<void> => {
    const res = await fetchWithAuth(`${API_URL}/nodes/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete node");
};

export const getServices = async (includeInactive: boolean = false): Promise<EurekaServiceResponse[]> => {
    const res = await fetchWithAuth(`${API_URL}/services/?include_inactive=${includeInactive}`);
    if (!res.ok) throw new Error("Failed to fetch services");
    return res.json();
};

export interface SwaggerProbeResult {
    swagger_url: string | null;
    reachable: boolean;
    title: string | null;
    version: string | null;
    description: string | null;
    endpoint_count: number | null;
    tags: string[];
}

export const probeSwagger = async (instanceId: number): Promise<SwaggerProbeResult> => {
    const res = await fetchWithAuth(`${API_URL}/services/instance/${instanceId}/swagger-probe`);
    if (!res.ok) throw new Error("Failed to probe Swagger");
    return res.json();
};

export const getInstanceDetails = async (ip: string, port: number): Promise<{ health: any, info: any }> => {
    const res = await fetchWithAuth(`${API_URL}/services/instance-details?ip=${ip}&port=${port}`);
    if (!res.ok) throw new Error("Failed to fetch instance details");
    return res.json();
};

export const getInstanceHistory = async (id: number): Promise<any[]> => {
    const res = await fetchWithAuth(`${API_URL}/services/instance/${id}/history`);
    if (!res.ok) throw new Error("Failed to fetch instance history");
    return res.json();
};

export interface OutageRecord {
    id: number;
    status: string;
    timestamp: string;
    appName: string;
    instanceId: string;
    nodeName: string;
    ipAddr: string;
    port: number;
}

export interface OutageHistoryResponse {
    items: OutageRecord[];
    total: number;
    page: number;
    limit: number;
}

// ─── SMTP / Notifications ────────────────────────────────────────────────────

export interface SmtpConfig {
    id: number;
    host: string;
    port: number;
    username?: string | null;
    from_email: string;
    from_name?: string | null;
    to_emails: string;
    use_tls: boolean;
    use_ssl: boolean;
}

export interface SmtpConfigInput {
    host: string;
    port: number;
    username?: string | null;
    password?: string | null;
    from_email: string;
    from_name?: string | null;
    to_emails: string;
    use_tls: boolean;
    use_ssl: boolean;
}

export const getSmtpConfig = async (): Promise<SmtpConfig | null> => {
    const res = await fetchWithAuth(`${API_URL}/settings/smtp`);
    if (!res.ok) throw new Error("Failed to fetch SMTP config");
    const data = await res.json();
    return data;
};

export const updateSmtpConfig = async (config: SmtpConfigInput): Promise<SmtpConfig> => {
    const res = await fetchWithAuth(`${API_URL}/settings/smtp`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to save SMTP config");
    }
    return res.json();
};

export const testSmtpConfig = async (config: SmtpConfigInput): Promise<{ success: boolean; message: string }> => {
    const res = await fetchWithAuth(`${API_URL}/settings/smtp/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Test failed");
    return data;
};

export const getOutageHistory = async (params: {
    page?: number;
    limit?: number;
    search?: string;
} = {}): Promise<OutageHistoryResponse> => {
    const { page = 1, limit = 500, search = '' } = params;
    const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        ...(search ? { search } : {}),
    });
    const res = await fetchWithAuth(`${API_URL}/services/history?${qs}`);
    if (!res.ok) throw new Error("Failed to fetch outage history");
    return res.json();
};

// ─── USER MANAGEMENT ────────────────────────────────────────────────────────

export interface UserResponse {
    id: number;
    username: string;
    fullname: string;
    email: string | null;
    role: string;
    is_active: boolean;
}

export interface UserCreate {
    username: string;
    fullname: string;
    email?: string | null;
    role: string;
}

export interface UserUpdate {
    fullname?: string;
    email?: string | null;
    role?: string;
    is_active?: boolean;
}

export const getUsers = async (): Promise<UserResponse[]> => {
    const res = await fetchWithAuth(`${API_URL}/v1/users/`);
    if (!res.ok) throw new Error("Failed to fetch users");
    return res.json();
};

export const createUser = async (user: UserCreate): Promise<UserResponse> => {
    const res = await fetchWithAuth(`${API_URL}/v1/users/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user),
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to create user");
    }
    return res.json();
};

export const updateUser = async (id: number, user: UserUpdate): Promise<UserResponse> => {
    const res = await fetchWithAuth(`${API_URL}/v1/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user),
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to update user");
    }
    return res.json();
};

export const deactivateUser = async (id: number): Promise<UserResponse> => {
    const res = await fetchWithAuth(`${API_URL}/v1/users/${id}/deactivate`, {
        method: "PATCH",
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to deactivate user");
    }
    return res.json();
};

export const fetchLdapUser = async (username: string): Promise<{ fullname: string; email: string | null }> => {
    const res = await fetchWithAuth(`${API_URL}/v1/users/ldap/${username}`);
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to fetch LDAP user info");
    }
    return res.json();
};

// ─── SETTINGS / BACKUP & RESTORE ─────────────────────────────────────────────

export const downloadBackupAPI = async (): Promise<void> => {
    const res = await fetchWithAuth(`${API_URL}/settings/backup`);
    if (!res.ok) {
        throw new Error("Failed to download backup");
    }
    
    // Attempt to extract filename from Content-Disposition header
    let filename = "backup.db";
    const disposition = res.headers.get("Content-Disposition");
    if (disposition && disposition.indexOf("attachment") !== -1) {
        const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
        if (matches != null && matches[1]) {
            filename = matches[1].replace(/['"]/g, '');
        }
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
};

export const restoreBackupAPI = async (file: File): Promise<{ message: string }> => {
    const formData = new FormData();
    formData.append("file", file);
    
    // Do not set Content-Type header; fetch will automatically set it to 
    // multipart/form-data with the proper boundary.
    const res = await fetchWithAuth(`${API_URL}/settings/restore`, {
        method: "POST",
        body: formData,
    });
    
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.detail || "Failed to restore backup");
    }
    
    return data;
};

// ─── REPORTS ─────────────────────────────────────────────────────────────────

export type ReportSortBy = 'service_name' | 'uptime_pct' | 'total_tracked_hours';
export type ReportSortOrder = 'asc' | 'desc';

export interface ReportParams {
    days?: number;
    service_name?: string;
    sort_by?: ReportSortBy;
    sort_order?: ReportSortOrder;
}

export interface WeeklyReportData {
    start_date: string;
    end_date: string;
    data: {
        nodes: {
            id: number;
            name: string;
            url: string;
            uptime_pct: number;
            total_tracked_hours: number;
        }[];
        services: {
            id: number;
            service_name: string;
            instance_id: string;
            ip_addr: string;
            port: number;
            uptime_pct: number;
            total_tracked_hours: number;
        }[];
    };
    meta: {
        all_service_names: string[];
    };
}

export const getWeeklyReport = async (params: ReportParams = {}): Promise<WeeklyReportData> => {
    const { days = 7, service_name, sort_by = 'service_name', sort_order = 'asc' } = params;
    const qs = new URLSearchParams({ days: String(days), sort_by, sort_order });
    if (service_name) qs.set('service_name', service_name);
    const res = await fetchWithAuth(`${API_URL}/reports/weekly?${qs}`);
    if (!res.ok) throw new Error("Failed to fetch weekly report");
    return res.json();
};

export const downloadWeeklyReport = async (params: ReportParams = {}): Promise<void> => {
    const { days = 7, service_name, sort_by = 'service_name', sort_order = 'asc' } = params;
    const qs = new URLSearchParams({ days: String(days), sort_by, sort_order });
    if (service_name) qs.set('service_name', service_name);
    const res = await fetchWithAuth(`${API_URL}/reports/weekly/download?${qs}`);
    if (!res.ok) {
        throw new Error("Failed to download weekly report");
    }
    
    let filename = `weekly_status_report_${days}days.xlsx`;
    const disposition = res.headers.get("Content-Disposition");
    if (disposition && disposition.indexOf("attachment") !== -1) {
        const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
        if (matches != null && matches[1]) {
            filename = matches[1].replace(/['"]/g, '');
        }
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
};

