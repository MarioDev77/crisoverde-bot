const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const CREATE_VERB = /\b(gere|gerar|gera|crie|criar|cria|faca|fazer|faz|monte|montar|produza|produzir|elabore|elaborar|escreva|escrever|prepare|preparar|me de|quero|preciso|queria|gostaria)\b/;
// Pedido de continuação, sem tema novo ("gere o pdf", "transforma isso em pdf"): usa o assunto da conversa.
const FOLLOW_VERB = /\b(transforme|transforma|converta|converte|exporte|exporta|salve|salva|passe|passa|mande|manda|envie|envia|baixe|baixa)\b/;
const TOPIC_HINT = /\b(sobre|a respeito|acerca|tema|explicando|falando)\b|\bpdf (de|do|da|dos|das)\b/;
// Pedidos técnicos ("gerar pdf em python") ou de mexer num PDF que já existe seguem como conversa normal.
const TECHNICAL = /\b(python|codigo|script|biblioteca|javascript|typescript|node|react|reportlab|fpdf|api|programa|converter|abrir|editar|ler|extrair|juntar|dividir|comprimir|assinar|senha|erro|bug|html|css)\b/;

/**
 * Reconhece um pedido claro para criar um PDF ("gere um pdf sobre microeconomia").
 * Palavras técnicas só contam na parte do comando, antes do tema: "pdf sobre como funciona o piso" é tema, não pergunta de programação.
 */
export function looksLikePdfRequest(text: string): boolean {
  const t = plain(text).trim();
  if (t.length < 12 || !/\bpdf\b/.test(t)) return false;
  const topic = TOPIC_HINT.exec(t);
  if (!topic) return false;
  const command = t.slice(0, topic.index + topic[0].length);
  if (TECHNICAL.test(command) || /^\s*como\b/.test(t)) return false;
  return CREATE_VERB.test(command);
}

/** Pedido curto de PDF sem tema ("gere o pdf", "faz o pdf disso"): vale o assunto da conversa até aqui. */
export function looksLikePdfFollowUp(text: string): boolean {
  const t = plain(text).trim();
  if (t.length > 80 || !/\bpdf\b/.test(t)) return false;
  if (TOPIC_HINT.test(t) || TECHNICAL.test(t) || /^\s*como\b/.test(t) || t.includes("?")) return false;
  return CREATE_VERB.test(t) || FOLLOW_VERB.test(t);
}
