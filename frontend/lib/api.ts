/**
 * Cliente same-origin para o BFF do Next.js. O JWT fica exclusivamente no
 * cookie HttpOnly; nenhum token de sessão é acessível ao JavaScript da página.
 */
const API_PREFIX = "/api/backend";

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers as Record<string, string> || {}),
  };
  const res = await fetch(`${API_PREFIX}${path}`, {
    credentials: "same-origin",
    cache: "no-store",
    headers,
    ...options,
  });

  let data: any = null;
  try { data = await res.json(); } catch { /* resposta sem corpo */ }
  if (!res.ok) {
    throw new ApiError(
      data?.error || `Erro ${res.status}`,
      res.status,
      data?.code,
      typeof data?.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined
    );
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown, opts?: { signal?: AbortSignal }) =>
    request<T>(path, {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
      ...(opts?.signal ? { signal: opts.signal } : {}),
    }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: async <T>(path: string, form: FormData, opts?: { signal?: AbortSignal }) => {
    const res = await fetch(`${API_PREFIX}${path}`, {
      method: "POST",
      body: form,
      credentials: "same-origin",
      cache: "no-store",
      ...(opts?.signal ? { signal: opts.signal } : {}),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(data?.error || `Erro ${res.status}`, res.status, data?.code);
    return data as T;
  },
};
