import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ path: string[] }> };

// Backend público deste projeto. BACKEND_API_URL continua permitindo trocar
// o destino em staging/preview sem expor a URL ao navegador.
const PRODUCTION_BACKEND_URL = "https://crisoverde-bot-production.up.railway.app";
const ALLOWED_ROUTE_PREFIXES = new Set([
  "auth", "chat", "transcribe", "conversations", "memory", "me", "projects",
  "actions", "admin", "health", "education", "knowledge", "security",
]);

async function readBodyWithinLimit(request: NextRequest, limit: number): Promise<ArrayBuffer | null> {
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result.buffer;
}

async function proxy(request: NextRequest, { params }: RouteContext): Promise<Response> {
  const { path } = await params;
  const method = request.method.toUpperCase();
  if (!path.length || path.some((segment) => segment === "." || segment === "..") || !ALLOWED_ROUTE_PREFIXES.has(path[0])) {
    return NextResponse.json({ error: "Rota não encontrada." }, { status: 404 });
  }
  const isMutation = ["POST", "PATCH", "PUT", "DELETE"].includes(method);
  const origin = request.headers.get("origin");
  if (isMutation && (!origin || origin !== request.nextUrl.origin)) {
    return NextResponse.json({ error: "Origem não permitida.", code: "ORIGIN_NOT_ALLOWED" }, { status: 403 });
  }

  const configuredBase = process.env.BACKEND_API_URL?.trim();
  const backendBase = configuredBase || (process.env.NODE_ENV === "development"
    ? "http://localhost:3001"
    : PRODUCTION_BACKEND_URL);

  const encodedPath = path.map((part) => encodeURIComponent(part)).join("/");
  const target = `${backendBase.replace(/\/+$/, "")}/api/${encodedPath}${request.nextUrl.search}`;
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  const accept = request.headers.get("accept");
  const token = request.cookies.get("cv_token")?.value;
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const bffSecret = process.env.BFF_SHARED_SECRET?.trim();
  if (contentType) headers.set("content-type", contentType);
  if (accept) headers.set("accept", accept);
  if (token) headers.set("cookie", `cv_token=${token}`);
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);
  if (bffSecret) headers.set("x-bff-secret", bffSecret);

  let body: ArrayBuffer | undefined;
  if (!(["GET", "HEAD"].includes(method))) {
    const isLargeBodyRoute = method === "POST" && (
      path[0] === "chat" || path[0] === "transcribe" || (path[0] === "projects" && path[2] === "import")
    );
    const isActionExport = method === "POST" && path[0] === "actions" && ["export", "preview"].includes(path[1]);
    const bodyLimit = isLargeBodyRoute ? 12 * 1024 * 1024 : isActionExport ? 200 * 1024 : 20 * 1024;
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > bodyLimit) {
      return NextResponse.json({ error: "A requisição é muito grande.", code: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    }
    body = await readBodyWithinLimit(request, bodyLimit) ?? undefined;
    if (!body) return NextResponse.json({ error: "A requisição é muito grande.", code: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }

  try {
    const upstream = await fetch(target, {
      method,
      headers,
      ...(body ? { body } : {}),
      cache: "no-store",
      redirect: "manual",
      signal: request.signal,
    });
    const responseHeaders = new Headers();
    for (const name of ["content-type", "content-disposition", "retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "x-security-warning"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set("Cache-Control", "no-store");
    const upstreamCookies = upstream.headers.getSetCookie?.() ?? [];
    for (const cookie of upstreamCookies) responseHeaders.append("Set-Cookie", cookie);

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return NextResponse.json({ error: "Não foi possível conectar ao serviço.", code: "BACKEND_UNAVAILABLE" }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
