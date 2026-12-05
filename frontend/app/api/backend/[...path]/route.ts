import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ path: string[] }> };

// Backend público deste projeto. BACKEND_API_URL continua permitindo trocar
// o destino em staging/preview sem expor a URL ao navegador.
const PRODUCTION_BACKEND_URL = "https://crisoverde-bot-production.up.railway.app";

async function proxy(request: NextRequest, { params }: RouteContext): Promise<Response> {
  const { path } = await params;
  const method = request.method.toUpperCase();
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
  if (contentType) headers.set("content-type", contentType);
  if (accept) headers.set("accept", accept);
  if (token) headers.set("cookie", `cv_token=${token}`);

  let body: ArrayBuffer | undefined;
  if (!(["GET", "HEAD"].includes(method))) {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 12 * 1024 * 1024) {
      return NextResponse.json({ error: "A requisição é muito grande.", code: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    }
    body = await request.arrayBuffer();
    if (body.byteLength > 12 * 1024 * 1024) {
      return NextResponse.json({ error: "A requisição é muito grande.", code: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    }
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
export const DELETE = proxy;
