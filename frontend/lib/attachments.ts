/**
 * attachments.ts — regras de anexo do campo de mensagem (sem React, testável em Node).
 * Os limites espelham o backend (5 arquivos, 5 MiB cada); o servidor valida de novo.
 */

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const ALLOWED_MIME = new Set([
  "image/png", "image/jpeg", "image/webp", "application/pdf",
  "text/plain", "text/markdown", "text/csv", "application/json",
  "text/html", "text/css", "text/javascript", "application/xml",
]);
const TEXT_EXT = /\.(md|txt|csv|json|xml|js|jsx|ts|tsx|py|sql|log|yaml|yml)$/i;

/** Valor do atributo `accept` do <input type="file">. */
export const FILE_ACCEPT =
  "image/png,image/jpeg,image/webp,application/pdf,text/plain,text/markdown,text/csv,application/json,text/html,text/css,.js,.jsx,.ts,.tsx,.py,.sql,.md,.yaml,.yml,.log";

export function guessMime(name: string): string {
  if (/\.(md|txt|log|py)$/i.test(name)) return "text/plain";
  if (/\.csv$/i.test(name)) return "text/csv";
  if (/\.json$/i.test(name)) return "application/json";
  if (/\.(js|jsx|ts|tsx)$/i.test(name)) return "text/javascript";
  if (/\.html$/i.test(name)) return "text/html";
  if (/\.css$/i.test(name)) return "text/css";
  if (/\.pdf$/i.test(name)) return "application/pdf";
  return "application/octet-stream";
}

/** Mensagem de erro em português, ou null se o arquivo pode ser anexado. */
export function validateFile(file: { name: string; size: number; type: string }): string | null {
  if (file.size > MAX_FILE_BYTES) return `${file.name}: limite de 5 MB por arquivo.`;
  const mime = file.type || guessMime(file.name);
  if (!ALLOWED_MIME.has(mime) && !TEXT_EXT.test(file.name)) return `${file.name}: formato não suportado.`;
  return null;
}

export const isImageMime = (mime: string) => mime.startsWith("image/");
