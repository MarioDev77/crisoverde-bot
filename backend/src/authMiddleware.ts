import { Request, Response, NextFunction } from "express";
import { verifyToken, findUserById, AuthUser, isTokenVersionCurrent } from "./auth";
import { logger } from "./logger";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const COOKIE_NAME = "cv_token";

/** Cookie HttpOnly do frontend chega ao backend pelo proxy same-origin do Next.js. */
function getTokenFromRequest(req: Request): string | null {
  const cookies = (req as any).cookies as Record<string, string> | undefined;
  if (cookies?.[COOKIE_NAME]) return cookies[COOKIE_NAME];

  // Bearer continua aceito para integrações servidor-servidor; o frontend
  // nunca recebe nem persiste esse token no JavaScript.
  const authHeader = req.headers.authorization;
  return authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() || null : null;
}

/**
 * Middleware que exige um usuário autenticado (qualquer papel).
 * Popula `req.user` com os dados do usuário vindos do banco (não confia
 * cegamente no payload do JWT além do id/role, sempre confirma no banco
 * que o usuário ainda existe).
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = getTokenFromRequest(req);

  if (!token) {
    res.status(401).json({ error: "Não autenticado.", code: "UNAUTHENTICATED" });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: "Sessão inválida ou expirada.", code: "INVALID_SESSION" });
    return;
  }

  let user: AuthUser | null;
  try {
    user = await findUserById(payload.sub);
  } catch (error) {
    logger.error("Falha ao consultar usuário durante a autenticação", {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(503).json({ error: "Não foi possível validar sua sessão agora.", code: "AUTH_UNAVAILABLE" });
    return;
  }
  if (!user) {
    res.status(401).json({ error: "Usuário não encontrado.", code: "USER_NOT_FOUND" });
    return;
  }

  if (!isTokenVersionCurrent(payload.tv, user.tokenVersion)) {
    res.status(401).json({ error: "Sessão revogada. Entre novamente.", code: "SESSION_REVOKED" });
    return;
  }

  req.user = user;
  next();
}

/** Impede uso do chat antes da confirmação do endereço de e-mail. */
export function requireVerifiedEmail(req: Request, res: Response, next: NextFunction): void {
  if (!req.user?.emailVerified) {
    res.status(403).json({ error: "Confirme seu e-mail para usar o chat.", code: "EMAIL_NOT_VERIFIED" });
    return;
  }
  next();
}

/**
 * Middleware que exige um usuário autenticado E com papel "admin".
 * Deve ser usado DEPOIS de requireAuth na cadeia de middlewares.
 */
export function requireAdminRole(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: "Não autenticado.", code: "UNAUTHENTICATED" });
    return;
  }
  if (req.user.role !== "admin") {
    // Resposta genérica — não revela que a rota existe para não-admins.
    res.status(404).json({ error: "Não encontrado." });
    return;
  }
  next();
}

export { COOKIE_NAME };
