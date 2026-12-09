const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const CREATE_VERB = /\b(gere|gerar|gera|crie|criar|cria|faca|fazer|faz|monte|montar|produza|produzir|elabore|elaborar|escreva|escrever|prepare|preparar|me de|quero|preciso|queria|gostaria)\b/;
const TOPIC_HINT = /\b(sobre|a respeito|acerca|tema|explicando|falando)\b|\bpdf (de|do|da|dos|das)\b/;
// Pedidos técnicos ("como gerar pdf em python") ou de edição de PDF existente seguem como conversa normal.
const TECHNICAL = /\b(como|python|codigo|script|biblioteca|javascript|typescript|node|react|reportlab|fpdf|api|programa|converter|abrir|editar|ler|extrair|juntar|dividir|comprimir|assinar|senha|erro|bug|html|css)\b/;

/** Reconhece um pedido claro para criar um PDF ("gere um pdf sobre microeconomia"). */
export function looksLikePdfRequest(text: string): boolean {
  const t = plain(text).trim();
  if (t.length < 12 || !/\bpdf\b/.test(t)) return false;
  if (TECHNICAL.test(t)) return false;
  return CREATE_VERB.test(t) && TOPIC_HINT.test(t);
}
