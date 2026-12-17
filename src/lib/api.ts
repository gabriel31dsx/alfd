const DEFAULT_API_URL = ["localhost", "127.0.0.1"].includes(window.location.hostname)
  ? "http://localhost:8787/api"
  : "https://api.rastreio-codex.tech/api";

export const API_URL = import.meta.env.VITE_API_URL || DEFAULT_API_URL;
const TOKEN_KEY = "rastrocode_token";

export type AuthResponse = {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    isAdmin?: boolean;
  };
};

export type RegisterResponse = AuthResponse | { pending: true; message: string; user: AuthResponse["user"] };

export type UserStatus = "pending" | "active" | "blocked";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  status: UserStatus;
  statusUpdatedAt?: string | null;
  createdAt: string;
  balance: number;
};

export type UserStatusCounts = Record<UserStatus, number>;

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string, remember = true) {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
  (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(body.message || body.error || "Falha na requisição", response.status, body.error);
  }

  return body as T;
}

function redirectToLogin() {
  clearToken();
  if (!/^\/$|^\/redefinir-senha|^\/cadastrar\//.test(window.location.pathname)) {
    window.location.assign("/");
  }
}

async function requestWithSession<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!getToken()) {
    redirectToLogin();
    throw new Error("Faça login para continuar.");
  }

  try {
    return await request<T>(path, options);
  } catch (error) {
    if ((error instanceof ApiError && error.status === 401) || (error instanceof Error && /login|unauthorized|continuar/i.test(error.message))) {
      redirectToLogin();
    }
    throw error;
  }
}

export type Company = Record<
  "cnpj" | "stateRegistration" | "legalName" | "zipCode" | "street" | "number" | "district" | "city" | "state" | "complement",
  string
>;

export type PostageSettings = {
  carrier: "Venice Logística" | "RodoIpa Transportes" | "Javlog";
  shippingType: "nacional" | "internacional";
  city: string;
  state: string;
  deliveryDays: number;
  processingHours: number;
  deliveryAttemptDays: number[];
  finalResult: "vizinho" | "destinatario" | "erro_operacional" | "retido_alfandega" | "entregue" | "devolvido" | "extraviado";
  statusTemplate?: "international_complete" | "prolonged" | "fast" | "intermediate";
  statusEvents?: string[];
  intervalMinutes?: number[];
  postingDelayHours: number;
};

export type ManualOrder = {
  id: string;
  customer: string;
  email: string;
  product: string;
  value: string;
  carrier?: string;
  shippingType?: string;
  city: string;
  state: string;
  deliveryDays?: number;
  date: string;
  tracking: string;
  invoiceName: string;
  nfeStatus: string;
  emailStatus: string;
  source?: "api" | "tela";
};

export type ApiTokenInfo = {
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export type NewManualOrder = Pick<ManualOrder, "customer" | "email" | "product" | "value"> & Partial<Pick<ManualOrder, "city" | "state">>;

export type WidgetSettings = {
  color: string;
  title: string;
  subtitle: string;
  buttonText: string;
  placeholder: string;
};

type WidgetConfig = {
  widget: { id: string | null; settings: WidgetSettings };
  trackingUrl: string;
};

export const api = {
  login(email: string, password: string) {
    return request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },
  register(name: string, email: string, password: string, referral?: string) {
    return request<RegisterResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, referral }),
    });
  },
  forgotPassword(email: string) {
    return request<{ message: string; devResetUrl?: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },
  resetPassword(token: string, password: string) {
    return request<AuthResponse>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    });
  },
  me() {
    return requestWithSession<{ user: AuthResponse["user"] }>("/me");
  },
  getDashboard() {
    return requestWithSession<any>("/dashboard");
  },
  getAffiliate() {
    return requestWithSession<any>("/affiliate");
  },
  getRechargePackages() {
    return requestWithSession<any>("/recharge/packages");
  },
  getExtract() {
    return requestWithSession<any>("/extract");
  },
  adminListUsers(search = "", status: UserStatus | "" = "") {
    const params = new URLSearchParams({ search, status });
    return requestWithSession<{ users: AdminUser[]; counts: UserStatusCounts }>(`/admin/users?${params}`);
  },
  adminSetUserStatus(userId: string, status: "active" | "blocked") {
    return requestWithSession<{ user: AdminUser; counts: UserStatusCounts }>(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    });
  },
  adminAddCredits(userId: string, credits: number, note: string) {
    return requestWithSession<{ balance: number }>(`/admin/users/${encodeURIComponent(userId)}/credits`, {
      method: "POST",
      body: JSON.stringify({ credits, note }),
    });
  },
  createPluggouPix(packageId: string) {
    return requestWithSession<any>("/payments/pluggou/pix", {
      method: "POST",
      body: JSON.stringify({ packageId }),
    });
  },
  getPluggouPixStatus(externalId: string) {
    return requestWithSession<any>(`/payments/pluggou/pix/${encodeURIComponent(externalId)}`);
  },
  getCompany() {
    return requestWithSession<{ company: Company | null }>("/company");
  },
  saveCompany(company: Company) {
    return requestWithSession<{ company: Company }>("/company", {
      method: "PUT",
      body: JSON.stringify(company),
    });
  },
  getCustomsTestUrl() {
    return requestWithSession<{ url: string | null }>("/taxacao");
  },
  saveCustomsTestUrl(url: string | null) {
    return requestWithSession<{ url: string | null }>("/taxacao", {
      method: "PUT", body: JSON.stringify({ url }),
    });
  },
  getPostage() {
    return requestWithSession<{ postage: PostageSettings }>("/postage");
  },
  previewPostage(postage: PostageSettings, view: string, index: number) {
    return requestWithSession<{ html: string; schedule: { label: string; date: string }[] }>("/postage/preview", {
      method: "POST", body: JSON.stringify({ postage, view, index }),
    });
  },
  savePostage(postage: PostageSettings) {
    return requestWithSession<{ postage: PostageSettings }>("/postage", {
      method: "PUT",
      body: JSON.stringify(postage),
    });
  },
  getWidget() {
    return requestWithSession<WidgetConfig>("/widget");
  },
  saveWidget(settings: WidgetSettings) {
    return requestWithSession<WidgetConfig>("/widget", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  },
  getManualOrders() {
    return requestWithSession<{ orders: ManualOrder[] }>("/manual-orders");
  },
  createManualOrder(order: NewManualOrder) {
    return requestWithSession<{ order: ManualOrder }>("/manual-orders", {
      method: "POST",
      body: JSON.stringify(order),
    });
  },
  getApiToken() {
    return requestWithSession<{ apiToken: ApiTokenInfo | null }>("/api-tokens");
  },
  createApiToken() {
    return requestWithSession<{ token: string; apiToken: ApiTokenInfo }>("/api-tokens", {
      method: "POST",
    });
  },
  revokeApiToken() {
    return requestWithSession<{ apiToken: null }>("/api-tokens", { method: "DELETE" });
  },
  async openManualOrderInvoice(id: string) {
    const response = await fetch(`${API_URL}/manual-orders/${id}/invoice`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!response.ok) throw new Error("Nota fiscal não encontrada");
    window.open(URL.createObjectURL(await response.blob()), "_blank");
  },
};
