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

async function streamRequest<T>(path: string, body: unknown, opts: { signal?: AbortSignal; onText: (text: string) => void }): Promise<T> {
  const res = await fetch(`${API_PREFIX}${path}`, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
    ...(opts.signal ? { signal: opts.signal } : {}),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(data?.error || `Erro ${res.status}`, res.status, data?.code,
      typeof data?.retryAfterSeconds === "number" ? data.retryAfterSeconds : undefined);
  }
  // Compatibilidade durante deploys em que o frontend novo chega antes do backend com SSE.
  if (!res.headers.get("content-type")?.includes("text/event-stream")) return await res.json() as T;
  if (!res.body) throw new Error("O serviço não iniciou o fluxo de resposta.");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: T | undefined;
  const processBlock = (block: string) => {
    const line = block.split("\n").find((item) => item.startsWith("data:"));
    if (!line) return;
    let event: any;
    try { event = JSON.parse(line.slice(5).trim()); } catch { return; }
    if (event.type === "delta" && typeof event.text === "string") opts.onText(event.text);
    if (event.type === "done") result = event.response as T;
    if (event.type === "error") {
      const data = event.body ?? {};
      throw new ApiError(data.error || "A resposta foi interrompida.", Number(event.status) || 500, data.code, data.retryAfterSeconds);
    }
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done }).replace(/\r\n/g, "\n");
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";
      for (const block of blocks) processBlock(block);
      if (done) break;
    }
    if (buffer.trim()) processBlock(buffer);
  } finally {
    reader.releaseLock();
  }
  if (result === undefined) throw new Error("O fluxo terminou antes da resposta final.");
  return result;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown, opts?: { signal?: AbortSignal }) =>
    request<T>(path, {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
      ...(opts?.signal ? { signal: opts.signal } : {}),
    }),
  stream: <T>(path: string, body: unknown, opts: { signal?: AbortSignal; onText: (text: string) => void }) =>
    streamRequest<T>(path, body, opts),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined }),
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
  download: async (path: string, body: unknown): Promise<string> => {
    const res = await fetch(`${API_PREFIX}${path}`, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new ApiError(data?.error || `Erro ${res.status}`, res.status, data?.code);
    }
    const blob = await res.blob();
    const disposition = res.headers.get("content-disposition") ?? "";
    const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const plain = disposition.match(/filename="([^"]+)"/i)?.[1];
    const filename = (encoded ? decodeURIComponent(encoded) : plain) || "download";
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
    return filename;
  },
  file: async (path: string, body: unknown): Promise<Blob> => {
    const res = await fetch(`${API_PREFIX}${path}`, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new ApiError(data?.error || `Erro ${res.status}`, res.status, data?.code);
    }
    return res.blob();
  },
};
