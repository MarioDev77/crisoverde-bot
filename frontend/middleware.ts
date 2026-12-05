import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Middleware de borda — só uma dica de roteamento pra melhorar a UX
 * (evita renderizar a página antes de redirecionar). NÃO é a camada de
 * segurança: `cv_role` é um cookie legível por JS de propósito (não é o
 * JWT), então ele nunca deve ser tratado como prova de identidade. A
 * autorização de verdade acontece no backend, validando o cookie HttpOnly
 * assinado em toda chamada de API — o <AuthGuard> e este middleware
 * apenas evitam telas piscando antes do redirecionamento real.
 */
export function middleware(req: NextRequest) {
  const role = req.cookies.get("cv_role")?.value;
  const { pathname } = req.nextUrl;

  // Nonce por resposta: restringe scripts inline às tags emitidas pelo Next.
  // O valor também é encaminhado ao layout para o pequeno script de tema.
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const isHiddenAdminPath = pathname.startsWith("/painel-x7k9");

  if (isHiddenAdminPath && role !== "admin") {
    // 404 em vez de redirect pro login — não confirma que a rota existe.
    const notFound = NextResponse.rewrite(new URL("/404", req.url), {
      request: { headers: requestHeaders },
    });
    notFound.headers.set("Content-Security-Policy", csp);
    notFound.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return notFound;
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  if (isHiddenAdminPath) response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
