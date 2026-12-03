/**
 * routes.ts — gerenciamento da base de conhecimento (somente administradores).
 *
 *   GET    /api/admin/knowledge?status=&category=   lista (inclui rascunhos e arquivados)
 *   GET    /api/admin/knowledge/categories          categorias sugeridas e as já em uso
 *   POST   /api/admin/knowledge/preview             {message} → o que seria enviado ao modelo
 *   GET    /api/admin/knowledge/:id                 um item
 *   GET    /api/admin/knowledge/:id/revisions       histórico de edições/remoções do item
 *   POST   /api/admin/knowledge                     cria (nasce como rascunho se status não for enviado)
 *   PATCH  /api/admin/knowledge/:id                 edita (guarda a versão anterior no histórico)
 *   DELETE /api/admin/knowledge/:id                 remove (guarda a versão anterior no histórico)
 *
 * O middleware de autenticação/autorização é injetado (requireAuth + requireAdminRole), como em
 * memoryRoutes.ts, para o módulo poder ser testado sem subir o app inteiro.
 */
import { RequestHandler, Router, Request, Response } from "express";
import { logger } from "../logger";
import {
  KNOWLEDGE_STATUSES,
  KnowledgeStatus,
  SUGGESTED_CATEGORIES,
  knowledgeCharBudget,
  renderKnowledge,
  selectKnowledge,
  validateEntryInput,
} from "./core";
import {
  KnowledgeConflictError,
  createEntry,
  deleteEntry,
  getEntry,
  listEntries,
  listRevisions,
  updateEntry,
} from "./store";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(res: Response, status: number, error: string, code: string) {
  return res.status(status).json({ error, code, timestamp: new Date().toISOString() });
}

function handleError(res: Response, e: unknown, what: string) {
  if (e instanceof KnowledgeConflictError) return fail(res, 409, e.message, "KNOWLEDGE_CONFLICT");
  logger.error(`Base de conhecimento: erro ao ${what}`, { error: String(e) });
  return fail(res, 500, `Não foi possível ${what}.`, "KNOWLEDGE_ERROR");
}

export function createKnowledgeRouter(...guards: RequestHandler[]): Router {
  const router = Router();
  router.use("/admin/knowledge", ...guards);

  router.get("/admin/knowledge", async (req: Request, res: Response) => {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    if (status && !KNOWLEDGE_STATUSES.includes(status as KnowledgeStatus)) return fail(res, 400, "Status inválido.", "INVALID_STATUS");
    try {
      const entries = await listEntries({ status: status as KnowledgeStatus | undefined, category });
      return res.json({ entries, count: entries.length, promptBudgetChars: knowledgeCharBudget() });
    } catch (e) { return handleError(res, e, "listar a base de conhecimento"); }
  });

  router.get("/admin/knowledge/categories", async (_req: Request, res: Response) => {
    try {
      const inUse = Array.from(new Set((await listEntries()).map((e) => e.category))).sort();
      return res.json({ suggested: SUGGESTED_CATEGORIES, inUse });
    } catch (e) { return handleError(res, e, "listar as categorias"); }
  });

  router.post("/admin/knowledge/preview", async (req: Request, res: Response) => {
    const message = typeof req.body?.message === "string" ? req.body.message.slice(0, 2000) : "";
    try {
      const entries = await listEntries({ status: "ativo" });
      const { selected, omitted, chars } = selectKnowledge(entries, message);
      return res.json({
        included: selected.map((e) => ({ id: e.id, title: e.title, always: e.always })),
        omittedForSpace: omitted.map((e) => ({ id: e.id, title: e.title })),
        chars,
        budgetChars: knowledgeCharBudget(),
        text: renderKnowledge(selected),
      });
    } catch (e) { return handleError(res, e, "gerar a prévia"); }
  });

  router.get("/admin/knowledge/:id", async (req: Request, res: Response) => {
    if (!UUID_RE.test(req.params.id)) return fail(res, 400, "Identificador inválido.", "INVALID_ID");
    try {
      const entry = await getEntry(req.params.id);
      return entry ? res.json(entry) : fail(res, 404, "Item não encontrado.", "NOT_FOUND");
    } catch (e) { return handleError(res, e, "abrir o item"); }
  });

  router.get("/admin/knowledge/:id/revisions", async (req: Request, res: Response) => {
    if (!UUID_RE.test(req.params.id)) return fail(res, 400, "Identificador inválido.", "INVALID_ID");
    try {
      return res.json({ revisions: await listRevisions(req.params.id) });
    } catch (e) { return handleError(res, e, "ler o histórico do item"); }
  });

  router.post("/admin/knowledge", async (req: Request, res: Response) => {
    const v = validateEntryInput(req.body, false);
    if (!v.ok) return fail(res, 400, v.error, "INVALID_INPUT");
    try {
      const entry = await createEntry(v.value, req.user!.id);
      logger.info("Base de conhecimento: item criado", { adminId: req.user!.id, entryId: entry.id, slug: entry.slug, status: entry.status });
      return res.status(201).json(entry);
    } catch (e) { return handleError(res, e, "criar o item"); }
  });

  router.patch("/admin/knowledge/:id", async (req: Request, res: Response) => {
    if (!UUID_RE.test(req.params.id)) return fail(res, 400, "Identificador inválido.", "INVALID_ID");
    const v = validateEntryInput(req.body, true);
    if (!v.ok) return fail(res, 400, v.error, "INVALID_INPUT");
    try {
      const entry = await updateEntry(req.params.id, v.value, req.user!.id);
      if (!entry) return fail(res, 404, "Item não encontrado.", "NOT_FOUND");
      logger.info("Base de conhecimento: item atualizado", { adminId: req.user!.id, entryId: entry.id, fields: Object.keys(v.value) });
      return res.json(entry);
    } catch (e) { return handleError(res, e, "atualizar o item"); }
  });

  router.delete("/admin/knowledge/:id", async (req: Request, res: Response) => {
    if (!UUID_RE.test(req.params.id)) return fail(res, 400, "Identificador inválido.", "INVALID_ID");
    try {
      const ok = await deleteEntry(req.params.id, req.user!.id);
      if (!ok) return fail(res, 404, "Item não encontrado.", "NOT_FOUND");
      logger.info("Base de conhecimento: item removido", { adminId: req.user!.id, entryId: req.params.id });
      return res.json({ ok: true });
    } catch (e) { return handleError(res, e, "remover o item"); }
  });

  return router;
}
