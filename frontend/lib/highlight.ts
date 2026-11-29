/**
 * highlight.ts — realce de sintaxe mínimo e SEM dependências para os blocos de código do chat.
 *
 * Função pura: devolve uma lista de trechos { k: tipo, v: texto }. Quem renderiza (MessageText) usa só nós
 * React — nunca HTML bruto. Invariante: concatenar todos os `v` devolve exatamente o código original.
 * Varredura linear de um caractere por vez (sem regex com backtracking), com teto de tamanho.
 */

export type TokenKind = "plain" | "kw" | "str" | "num" | "com" | "fn";
export interface Token {
  k: TokenKind;
  v: string;
}

const MAX_CHARS = 20_000;

interface Lang {
  keywords: Set<string>;
  lineComments: string[];
  blockComment: boolean;
  /** Aspas que abrem string. */
  quotes: string;
  tripleQuotes?: boolean;
  /** SQL ignora maiúsculas/minúsculas nas palavras-chave. */
  ci?: boolean;
  /** Identificador seguido de "(" vira função (desligado onde não faz sentido, como JSON). */
  calls: boolean;
}

const set = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

const JS = set(
  "abstract as async await break case catch class const continue debugger default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null of private protected public readonly return set static super switch this throw true try type typeof undefined var void while with yield"
);
const PY = set(
  "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield self"
);
const SQL = set(
  "select from where and or not insert into values update set delete create table alter drop index join left right inner outer full on group by order having limit offset as distinct union all null is in like between exists case when then else end primary key foreign references default unique constraint asc desc count sum avg min max"
);
const SH = set("if then else elif fi for while do done case esac in function return exit export local echo cd ls cat grep sudo npm npx git docker pip");
const CLIKE = set(
  "abstract auto bool boolean break case catch char class const continue default do double else enum extends false final finally float for func fn go if impl import include int interface let long match mod mut namespace new nil null package private protected pub public return short static string struct super switch this throw throws trait true try type unsigned use using var void while"
);
const JSON_KW = set("true false null");

const NONE = new Set<string>();

const LANGS: Record<string, Lang> = {
  js: { keywords: JS, lineComments: ["//"], blockComment: true, quotes: "\"'`", calls: true },
  py: { keywords: PY, lineComments: ["#"], blockComment: false, quotes: "\"'", tripleQuotes: true, calls: true },
  sql: { keywords: SQL, lineComments: ["--"], blockComment: true, quotes: "'\"", ci: true, calls: true },
  sh: { keywords: SH, lineComments: ["#"], blockComment: false, quotes: "\"'", calls: false },
  clike: { keywords: CLIKE, lineComments: ["//"], blockComment: true, quotes: "\"'", calls: true },
  json: { keywords: JSON_KW, lineComments: [], blockComment: false, quotes: "\"", calls: false },
  css: { keywords: NONE, lineComments: [], blockComment: true, quotes: "\"'", calls: false },
  generic: { keywords: NONE, lineComments: [], blockComment: false, quotes: "\"'", calls: false },
};

const ALIAS: Record<string, string> = {
  js: "js", javascript: "js", jsx: "js", mjs: "js", ts: "js", typescript: "js", tsx: "js",
  py: "py", python: "py",
  sql: "sql", postgres: "sql", postgresql: "sql", mysql: "sql",
  sh: "sh", bash: "sh", shell: "sh", zsh: "sh", console: "sh",
  java: "clike", c: "clike", cpp: "clike", "c++": "clike", cs: "clike", csharp: "clike", "c#": "clike",
  go: "clike", golang: "clike", rust: "clike", rs: "clike", php: "clike", kotlin: "clike", swift: "clike", dart: "clike",
  json: "json", jsonc: "json",
  css: "css", scss: "css",
};

const isIdStart = (c: string) => /[A-Za-z_$]/.test(c);
const isIdPart = (c: string) => /[A-Za-z0-9_$]/.test(c);
const isDigit = (c: string) => c >= "0" && c <= "9";

export function highlight(code: string, lang: string): Token[] {
  if (code.length > MAX_CHARS) return [{ k: "plain", v: code }];
  const L = LANGS[ALIAS[lang.trim().toLowerCase()] ?? "generic"];

  const out: Token[] = [];
  const push = (k: TokenKind, v: string) => {
    if (!v) return;
    const last = out[out.length - 1];
    if (last && last.k === k && k === "plain") last.v += v;
    else out.push({ k, v });
  };

  const n = code.length;
  let i = 0;
  while (i < n) {
    const c = code[i];

    // comentário de bloco
    if (L.blockComment && c === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      push("com", code.slice(i, stop));
      i = stop;
      continue;
    }

    // comentário de linha (em shell/python o "#" só vale no começo de uma palavra)
    const lc = L.lineComments.find((p) => code.startsWith(p, i));
    if (lc && (lc !== "#" || i === 0 || /\s/.test(code[i - 1]))) {
      let stop = code.indexOf("\n", i);
      if (stop === -1) stop = n;
      push("com", code.slice(i, stop));
      i = stop;
      continue;
    }

    // string
    if (L.quotes.includes(c)) {
      if (L.tripleQuotes && code.startsWith(c.repeat(3), i)) {
        const end = code.indexOf(c.repeat(3), i + 3);
        const stop = end === -1 ? n : end + 3;
        push("str", code.slice(i, stop));
        i = stop;
        continue;
      }
      let j = i + 1;
      while (j < n && code[j] !== c && (code[j] !== "\n" || c === "`")) {
        if (code[j] === "\\") j++; // pula o caractere escapado
        j++;
      }
      const stop = j < n && code[j] === c ? j + 1 : Math.min(j, n);
      push("str", code.slice(i, stop));
      i = stop;
      continue;
    }

    // número (não no meio de um identificador)
    if (isDigit(c) && (i === 0 || !isIdPart(code[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9A-Za-z._]/.test(code[j])) j++;
      push("num", code.slice(i, j));
      i = j;
      continue;
    }

    // identificador / palavra-chave / chamada de função
    if (isIdStart(c)) {
      let j = i + 1;
      while (j < n && isIdPart(code[j])) j++;
      const word = code.slice(i, j);
      if (L.keywords.has(L.ci ? word.toLowerCase() : word)) {
        push("kw", word);
      } else if (L.calls) {
        let k = j;
        while (k < n && (code[k] === " " || code[k] === "\t")) k++;
        push(code[k] === "(" ? "fn" : "plain", word);
      } else {
        push("plain", word);
      }
      i = j;
      continue;
    }

    push("plain", c);
    i++;
  }
  return out;
}
