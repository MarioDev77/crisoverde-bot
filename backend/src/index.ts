import "dotenv/config";
import { setGlobalDispatcher, Agent } from "undici";

// ─── Fix para "FetchError: Premature close" ao chamar APIs externas (Gemini, busca) ────────────
// O fetch nativo do Node (undici) mantém conexões keep-alive abertas para
// reuso. Em ambientes como Railway, o servidor remoto (ou um proxy no meio
// do caminho) às vezes fecha essa conexão um pouco antes do timeout que o
// Node espera. Quando o Node tenta reaproveitar essa conexão "morta" na
// próxima requisição, o resultado é exatamente esse erro — de forma
// intermitente, o que bate com o padrão observado nos logs.
//
// A correção é forçar o Node a reciclar conexões ociosas ANTES desse
// timeout acontecer, configurando um keepAliveTimeout mais curto e
// conservador que o do servidor remoto.
setGlobalDispatcher(
  new Agent({
    keepAliveTimeout: 4_000, // fecha conexões ociosas após 4s (mais curto que o timeout remoto)
    keepAliveMaxTimeout: 10_000,
    connections: 50,
  })
);

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import routes from "./routes";
import { initConversationsDB } from "./conversations";
import { logger } from "./logger";
import { initDB } from "./memory";
import { initSecurityDB } from "./security";
import { initAuthDB } from "./auth";
import { initKnowledgeDB } from "./knowledge/store";
import { initWorkspaceDB } from "./workspace";
import { requestBodyParser } from "./bodyParsers";
import { cleanOldSecurityData } from "./security";
import { checkModelAvailable, getGeminiConfig } from "./ai/gemini";
import {
  ipExtractor,
  advancedRateLimit,
  securityLogger,
} from "./securityMiddleware";

const app = express();
const PORT = parseInt(process.env.PORT || "3001", 10);

process.on("unhandledRejection", (reason) => {
  logger.error("Promise rejeitada sem tratamento", {
    error: reason instanceof Error ? reason.message : String(reason),
  });
});

process.on("uncaughtException", (error) => {
  logger.error("Exceção não capturada; encerrando o processo para reinício seguro", {
    name: error.name,
    error: error.message,
  });
  process.exit(1);
});

// IP encaminhado só é confiável após validar o segredo compartilhado do BFF.
app.set("trust proxy", false);

if (!process.env.GEMINI_API_KEY) {
  logger.error("GEMINI_API_KEY não definida. Crie o arquivo .env com base no .env.example");
  process.exit(1);
}

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  logger.error(
    "JWT_SECRET não definida (ou curta demais). Defina uma string aleatória com pelo menos 32 caracteres, ex: openssl rand -hex 32"
  );
  process.exit(1);
}

const localOrigins = process.env.NODE_ENV === "development"
  ? ["http://localhost:5500", "http://127.0.0.1:5500", "http://localhost:3000"]
  : [];
const configuredOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean);
const allowedOrigins = [...new Set([...localOrigins, ...configuredOrigins])];

let allowedOriginRegex: RegExp | null = null;
if (process.env.ALLOWED_ORIGIN_REGEX?.trim()) {
  try {
    allowedOriginRegex = new RegExp(process.env.ALLOWED_ORIGIN_REGEX.trim());
  } catch (error) {
    logger.error("ALLOWED_ORIGIN_REGEX inválido; origens fora da lista serão recusadas", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function isOriginAllowed(origin: string): boolean {
  return allowedOrigins.includes(origin) || !!allowedOriginRegex?.test(origin);
}

// ─── Segurança HTTP (Helmet) ──────────────────────────────────────────────────

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

// ─── CORS ─────────────────────────────────────────────────────────────────────

// Requisições mutáveis iniciadas por navegador precisam vir de uma origem
// autorizada. Chamadas sem Origin continuam válidas para integrações servidor-servidor.
app.use((req, res, next) => {
  const origin = req.get("Origin");
  if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method) && origin && !isOriginAllowed(origin)) {
    return res.status(403).json({ error: "Origem não permitida.", code: "ORIGIN_NOT_ALLOWED" });
  }
  next();
});

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origem não permitida: ${origin}`));
    }
  },
  credentials: true, // necessário para o navegador enviar/receber o cookie de sessão
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  maxAge: 86400, // o navegador guarda a resposta do preflight (OPTIONS) e não pergunta de novo a cada mensagem
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use(cookieParser());
app.use(requestBodyParser);
app.use(morgan("dev"));

// ─── Middlewares de Segurança (ordem importa!) ────────────────────────────────

// 1. Extrai o IP real do cliente (antes de qualquer verificação)
app.use(ipExtractor);

// 2. Logger de segurança — registra requisições suspeitas e status codes de erro
app.use("/api", securityLogger);

// 3. Rate limiting geral da API (por IP). É só uma rede de proteção contra abuso:
//    o IP é compartilhado por muita gente (escola, 4G/CGNAT), então o padrão é folgado (120/min)
//    e /health (consulta automática do front) não conta. O controle fino do chat é
//    por USUÁRIO, em routes.ts (CHAT_RATE_PER_MIN).
app.use("/api", advancedRateLimit({
  max: parseInt(process.env.RATE_LIMIT_MAX || "120", 10),
  windowMinutes: 1,
  skipPaths: ["/health"],
}));

// ─── Rotas da API ─────────────────────────────────────────────────────────────
// O injectionGuard é aplicado diretamente na rota /chat (ver routes.ts),
// não globalmente, para não interferir em rotas de health/admin.

app.use("/api", routes);

// ─── 404 padrão ───────────────────────────────────────────────────────────────
// Este backend agora é uma API pura — o frontend (Next.js) mora em ../frontend
// e é servido separadamente (ex: Vercel). Não há mais HTML estático aqui.

app.use((_req, res) => {
  res.status(404).json({ error: "Rota não encontrada." });
});

// Última barreira para erros encaminhados por handlers async e middlewares.
app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(error);
  const rawStatus = typeof error === "object" && error !== null && "status" in error
    ? Number((error as { status?: unknown }).status)
    : 500;
  const status = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500;
  const message = status === 413 ? "Requisição muito grande." : status === 400 ? "Requisição inválida." : "Erro interno.";
  logger.error("Erro não tratado ao processar requisição", {
    method: req.method,
    path: req.path,
    status,
    error: error instanceof Error ? error.message : String(error),
  });
  return res.status(status).json({
    error: message,
    code: status === 500 ? "INTERNAL_ERROR" : status === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
  });
});


// ─── Inicialização do banco de dados ─────────────────────────────────────────

async function bootstrap() {
  if (process.env.NODE_ENV === "production" && !process.env.CHAT_DAILY_LIMIT_GLOBAL?.trim()) {
    logger.warn("CHAT_DAILY_LIMIT_GLOBAL não está definido; o limite global de custo fica desativado");
  }

  try {
    await initDB();
    logger.info("PostgreSQL: tabela memories pronta ✅");
  } catch (err) {
    logger.error("Erro ao inicializar memories: " + err);
  }

  try {
    await initSecurityDB();
    const cleanupSecurityLogs = () => {
      void cleanOldSecurityData(30).catch((error) => logger.error("Falha na retenção diária dos logs de segurança", { error: String(error) }));
    };
    cleanupSecurityLogs();
    setInterval(cleanupSecurityLogs, 24 * 60 * 60 * 1000).unref();
  } catch (err) {
    logger.error("Erro ao inicializar security tables: " + err);
    // Não mata o servidor — o injectionGuard tem fail-open
  }

  try {
    await initAuthDB();
    await initConversationsDB();
    await initWorkspaceDB();
    logger.info("PostgreSQL: tabelas users, chat_events e conversas prontas ✅");
  } catch (err) {
    logger.error("Erro ao inicializar auth tables: " + err);
    process.exit(1); // sem tabela de usuários, login/cadastro não funcionam — melhor falhar cedo
  }

  try {
    await initKnowledgeDB();
    logger.info("PostgreSQL: base de conhecimento pronta ✅");
  } catch (err) {
    // Não mata o servidor: sem o banco, a assistente usa os itens iniciais embutidos (reserva).
    logger.error("Erro ao inicializar a base de conhecimento (usando reserva embutida): " + err);
  }

  // Verificação não fatal: só avisa nos logs se o modelo/chave não forem reconhecidos.
  void checkModelAvailable();

  app.listen(PORT, () => {
    logger.info(`🌿 Crisoverde Bot (Gemini) rodando em http://localhost:${PORT}`);
    logger.info(`Engine: Gemini — ${getGeminiConfig().model}`);
    logger.info(`Ambiente: ${process.env.NODE_ENV || "development"}`);
    logger.info(`CORS liberado para: ${allowedOrigins.join(", ")}`);
    logger.info(`Sistema de segurança: ATIVO 🛡️`);
  });
}

bootstrap();

export default app;
