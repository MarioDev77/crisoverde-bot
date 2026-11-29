/**
 * markdown.ts — parser de markdown MÍNIMO e SEGURO para as respostas da IA.
 *
 * Função pura (sem React): transforma texto em blocos/trechos de dados. Quem renderiza
 * (components/MessageText.tsx) usa só nós React, nunca HTML bruto. Links só aceitam http(s).
 *
 * Suporta: blocos de código (```lang), títulos (#), listas (-, *, 1.), citações (>),
 * parágrafos, e inline: `código`, **negrito**, *itálico*, [texto](https://link), URL solta.
 * Também: tabelas simples (| a | b |) e linha horizontal (---).
 * Não suporta (de propósito): HTML, imagens, listas aninhadas.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "bold"; v: string }
  | { t: "italic"; v: string }
  | { t: "code"; v: string }
  | { t: "link"; v: string; href: string }
  | { t: "badge"; v: string };

export type Block =
  | { t: "code"; lang: string; code: string }
  | { t: "heading"; level: number; inline: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; items: Inline[][] }
  | { t: "quote"; lines: Inline[][] }
  | { t: "hr" }
  | { t: "table"; head: Inline[][]; align: ("left" | "center" | "right")[]; rows: Inline[][][] }
  | { t: "p"; lines: Inline[][] };

// Ordem das alternativas = prioridade. Tudo limitado a uma linha e com tamanhos máximos.
const INLINE_RE = new RegExp(
  [
    "`([^`\\n]{1,300})`", //                                   1: código
    "\\*\\*(?=\\S)([^*\\n]{1,300}?)(?<=\\S)\\*\\*", //         2: negrito
    "\\*(?=\\S)([^*\\n]{1,300}?)(?<=\\S)\\*", //               3: itálico
    "\\[([^\\]\\n]{1,200})\\]\\((https?:\\/\\/[^\\s)]{1,500})\\)", // 4,5: [texto](url)
    "(https?:\\/\\/[^\\s<>()]{1,500}[^\\s<>().,;:!?])", //     6: URL solta
    "(Crisomoedas?)", //                                       7: destaque da moeda social
  ].join("|"),
  "g"
);

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  INLINE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_RE.exec(line)) !== null) {
    if (m.index > last) out.push({ t: "text", v: line.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: "code", v: m[1] });
    else if (m[2] !== undefined) out.push({ t: "bold", v: m[2] });
    else if (m[3] !== undefined) out.push({ t: "italic", v: m[3] });
    else if (m[4] !== undefined) out.push({ t: "link", v: m[4], href: m[5] });
    else if (m[6] !== undefined) out.push({ t: "link", v: m[6], href: m[6] });
    else if (m[7] !== undefined) out.push({ t: "badge", v: m[7] });
    last = INLINE_RE.lastIndex;
    if (m[0].length === 0) INLINE_RE.lastIndex++; // segurança contra laço infinito
  }
  if (last < line.length) out.push({ t: "text", v: line.slice(last) });
  return out;
}

const FENCE_OPEN = /^\s*```\s*([\w+#.-]{0,20})\s*$/;
const FENCE_CLOSE = /^\s*```\s*$/;
const HEADING = /^\s{0,3}(#{1,4})\s+(.+?)\s*#*\s*$/;
const UL = /^\s*[-*•]\s+(.+)$/;
const OL = /^\s*\d{1,3}[.)]\s+(.+)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,40}:?\s*(?:\|\s*:?-{1,40}:?\s*)*\|?\s*$/;

// Limites contra tabelas gigantes (cada célula passa por parseInline).
const MAX_TABLE_COLS = 12;
const MAX_TABLE_ROWS = 200;

/** Divide uma linha de tabela em células, ignorando as barras das pontas e `\|` escapado. */
function splitRow(line: string): string[] {
  let t = line.trim();
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

function alignOf(cell: string): "left" | "center" | "right" {
  const l = cell.startsWith(":");
  const r = cell.endsWith(":");
  return l && r ? "center" : r ? "right" : "left";
}

export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: Inline[][] = [];

  const flushPara = () => {
    if (para.length) blocks.push({ t: "p", lines: para });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fence = line.match(FENCE_OPEN);
    if (fence) {
      flushPara();
      const code: string[] = [];
      i++;
      while (i < lines.length && !FENCE_CLOSE.test(lines[i])) code.push(lines[i++]);
      // sem fence de fechamento (resposta cortada): trata o resto como código
      blocks.push({ t: "code", lang: fence[1] || "", code: code.join("\n") });
      continue;
    }

    if (!line.trim()) { flushPara(); continue; }

    // tabela: linha de cabeçalho com "|" seguida da linha separadora (|---|---|)
    if (line.includes("|") && i + 1 < lines.length && lines[i + 1].includes("-") && TABLE_SEP.test(lines[i + 1])) {
      const head = splitRow(line).slice(0, MAX_TABLE_COLS);
      const sep = splitRow(lines[i + 1]).slice(0, MAX_TABLE_COLS);
      if (head.length === sep.length && head.length >= 1) {
        flushPara();
        const rows: Inline[][][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim() && lines[j].includes("|") && rows.length < MAX_TABLE_ROWS) {
          const cells = splitRow(lines[j]);
          rows.push(head.map((_, c) => parseInline(cells[c] ?? "")));
          j++;
        }
        blocks.push({ t: "table", head: head.map((c) => parseInline(c)), align: sep.map(alignOf), rows });
        i = j - 1;
        continue;
      }
    }

    if (HR.test(line)) { flushPara(); blocks.push({ t: "hr" }); continue; }

    const h = line.match(HEADING);
    if (h) { flushPara(); blocks.push({ t: "heading", level: h[1].length, inline: parseInline(h[2]) }); continue; }

    const ul = line.match(UL);
    if (ul) {
      flushPara();
      const prev = blocks[blocks.length - 1];
      const item = parseInline(ul[1]);
      if (prev && prev.t === "ul") prev.items.push(item); else blocks.push({ t: "ul", items: [item] });
      continue;
    }

    const ol = line.match(OL);
    if (ol) {
      flushPara();
      const prev = blocks[blocks.length - 1];
      const item = parseInline(ol[1]);
      if (prev && prev.t === "ol") prev.items.push(item); else blocks.push({ t: "ol", items: [item] });
      continue;
    }

    const q = line.match(QUOTE);
    if (q) {
      flushPara();
      const prev = blocks[blocks.length - 1];
      const inl = parseInline(q[1]);
      if (prev && prev.t === "quote") prev.lines.push(inl); else blocks.push({ t: "quote", lines: [inl] });
      continue;
    }

    para.push(parseInline(line));
  }
  flushPara();
  return blocks;
}
