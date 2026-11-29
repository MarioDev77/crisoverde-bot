"use client";

import { memo, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { highlight } from "@/lib/highlight";
import { parseMarkdown, type Block, type Inline } from "@/lib/markdown";

/**
 * Renderiza uma mensagem do chat.
 *  - Resposta da IA (`plain` = false): markdown seguro (código com realce e botão copiar, listas, tabelas, links http(s)).
 *  - Mensagem do usuário (`plain` = true): texto puro, preservando quebras de linha.
 *
 * Tudo vira nós React — nunca `dangerouslySetInnerHTML`. Mesmo que a resposta contenha
 * `<script>` ou `<img onerror=...>`, o React trata como texto.
 */
export const MessageText = memo(function MessageText({ text, plain = false }: { text: string; plain?: boolean }) {
  const blocks = useMemo(() => (plain ? [] : parseMarkdown(text)), [text, plain]);
  if (plain) return <span className="whitespace-pre-wrap break-words">{text}</span>;

  return (
    <div className="space-y-3.5 break-words">
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} />
      ))}
    </div>
  );
});

const HEADING_CLASS = [
  "",
  "mt-6 text-xl font-semibold tracking-tight",
  "mt-5 text-lg font-semibold tracking-tight",
  "mt-4 text-base font-semibold",
  "mt-3 text-[15px] font-semibold",
];

function BlockView({ block }: { block: Block }) {
  switch (block.t) {
    case "code":
      return <CodeBlock lang={block.lang} code={block.code} />;
    case "heading":
      return (
        <p role="heading" aria-level={Math.min(block.level + 1, 6)} className={`${HEADING_CLASS[block.level] ?? HEADING_CLASS[4]} first:mt-0`}>
          <Inlines items={block.inline} />
        </p>
      );
    case "ul":
      return (
        <ul className="list-disc space-y-1.5 pl-6 marker:text-criso-faint">
          {block.items.map((it, i) => (
            <li key={i} className="pl-1">
              <Inlines items={it} />
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol className="list-decimal space-y-1.5 pl-6 marker:text-criso-muted">
          {block.items.map((it, i) => (
            <li key={i} className="pl-1">
              <Inlines items={it} />
            </li>
          ))}
        </ol>
      );
    case "quote":
      return (
        <blockquote className="border-l-2 border-criso-accent/50 pl-4 text-criso-muted">
          {block.lines.map((l, i) => (
            <div key={i}>
              <Inlines items={l} />
            </div>
          ))}
        </blockquote>
      );
    case "hr":
      return <hr className="border-criso-line" />;
    case "table":
      return (
        <div className="criso-scroll overflow-x-auto rounded-xl border border-criso-line">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-criso-panel">
              <tr>
                {block.head.map((h, c) => (
                  <th key={c} scope="col" style={{ textAlign: block.align[c] }} className="whitespace-nowrap px-3.5 py-2.5 font-medium">
                    <Inlines items={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r} className="border-t border-criso-line">
                  {row.map((cell, c) => (
                    <td key={c} style={{ textAlign: block.align[c] }} className="px-3.5 py-2.5 align-top">
                      <Inlines items={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return (
        <p>
          {block.lines.map((l, i) => (
            <span key={i}>
              <Inlines items={l} />
              {i < block.lines.length - 1 && <br />}
            </span>
          ))}
        </p>
      );
  }
}

function Inlines({ items }: { items: Inline[] }) {
  return (
    <>
      {items.map((it, i) => {
        switch (it.t) {
          case "bold":
            return <strong key={i} className="font-semibold">{it.v}</strong>;
          case "italic":
            return <em key={i}>{it.v}</em>;
          case "code":
            return (
              <code key={i} className="rounded-md bg-criso-raised px-1.5 py-0.5 font-mono text-[0.86em] text-criso-text">
                {it.v}
              </code>
            );
          case "link":
            return (
              <a
                key={i}
                href={it.href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="break-all text-criso-link underline decoration-criso-link/40 underline-offset-2 transition-colors hover:decoration-criso-link"
              >
                {it.v}
              </a>
            );
          case "badge":
            return (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[0.85em] font-medium text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"
              >
                🪙 {it.v}
              </span>
            );
          default:
            return <span key={i}>{it.v}</span>;
        }
      })}
    </>
  );
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const tokens = useMemo(() => highlight(code, lang), [code, lang]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard pode estar bloqueado (HTTP, WebView). Sem fallback: o texto continua selecionável.
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-criso-line bg-criso-panel text-criso-text">
      <div className="flex items-center justify-between gap-2 border-b border-criso-line px-3.5 py-1.5 text-xs text-criso-muted">
        <span className="font-mono">{lang || "código"}</span>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-criso-raised hover:text-criso-text"
          aria-label={copied ? "Código copiado" : "Copiar código"}
        >
          {copied ? <Check size={13} className="text-criso-accent" /> : <Copy size={13} />}
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      <pre className="criso-scroll overflow-x-auto p-3.5 text-[13px] leading-relaxed">
        <code className="font-mono">
          {tokens.map((t, i) => (t.k === "plain" ? t.v : <span key={i} className={`tok-${t.k}`}>{t.v}</span>))}
        </code>
      </pre>
    </div>
  );
}
