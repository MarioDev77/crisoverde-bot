import express, { Request, Response, NextFunction } from "express";

export function jsonBodyLimitFor(method: string, path: string): number {
  if (method.toUpperCase() === "POST" && (
    path === "/api/chat" || path === "/api/transcribe" || /^\/api\/projects\/[^/]+\/import\/?$/.test(path)
  )) return 12 * 1024 * 1024;
  if (method.toUpperCase() === "POST" && /^\/api\/actions\/(export|preview)\/?$/.test(path)) return 200 * 1024;
  return 20 * 1024;
}

const standardParser = express.json({ limit: "20kb" });
const actionParser = express.json({ limit: "200kb" });
const largeParser = express.json({ limit: "12mb" });

/** Aplica o parser compatível com a rota antes de montar os handlers Express. */
export function requestBodyParser(req: Request, res: Response, next: NextFunction): void {
  const limit = jsonBodyLimitFor(req.method, req.path);
  const parser = limit > 200 * 1024 ? largeParser : limit > 20 * 1024 ? actionParser : standardParser;
  parser(req, res, next);
}
