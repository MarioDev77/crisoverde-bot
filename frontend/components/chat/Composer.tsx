"use client";

import { useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from "react";
import { FuturisticLoader } from "@/components/FuturisticLoader";
import { mascotSignal } from "@/lib/mascotInteraction";
import { FileText, Image as ImageIcon, Mic, Paperclip, Send, Square, X } from "lucide-react";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import type { ChatAttachment, ChatMode } from "@/hooks/useChat";
import { FILE_ACCEPT, MAX_FILES, guessMime, isImageMime, validateFile } from "@/lib/attachments";
import { ToolsMenu } from "./ToolsMenu";

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSend: (attachments?: ChatAttachment[], mode?: ChatMode) => void;
  onStop: () => void;
  busy: boolean;
  locked: boolean;
  max: number;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  searchEnabled: boolean;
  /** Modo de resposta (controlado pelo ChatApp, que também o muda ao iniciar uma ferramenta de aprendizagem). */
  mode: ChatMode;
  onModeChange: (m: ChatMode) => void;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function Composer({ value, onChange, onSend, onStop, busy, locked, max, inputRef, searchEnabled, mode, onModeChange }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<ChatAttachment[]>([]);
  const [fileError, setFileError] = useState("");

  const valueRef = useRef(value);
  valueRef.current = value;
  const voice = useVoiceInput({ getValue: () => valueRef.current, setValue: onChange, max, onError: setFileError });
  const recording = voice.recording;

  // Campo expansível: cresce com o texto até ~10 linhas, depois rola por dentro.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(el.scrollHeight, 220);
    if (el.offsetHeight !== nextHeight) el.style.height = `${nextHeight}px`;
  }, [value, inputRef]);

  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  }

  async function pickFiles(e: ChangeEvent<HTMLInputElement>) {
    setFileError("");
    const selected = Array.from(e.target.files || []) as File[];
    e.target.value = "";
    if (files.length + selected.length > MAX_FILES) {
      setFileError(`Envie até ${MAX_FILES} arquivos por mensagem.`);
      return;
    }
    const next = [...files];
    for (const file of selected) {
      const problem = validateFile(file);
      if (problem) {
        setFileError(problem);
        continue;
      }
      try {
        next.push({ name: file.name, mimeType: file.type || guessMime(file.name), data: await readAsBase64(file) });
      } catch {
        setFileError(`${file.name}: não foi possível ler o arquivo.`);
      }
    }
    setFiles(next);
  }

  function send() {
    if ((value.trim() || files.length) && !locked) {
      voice.abort();
      mascotSignal("send");
      onSend(files, mode);
      setFiles([]);
      setFileError("");
    }
  }

  const canSend = !!value.trim() || files.length > 0;
  const ghost =
    "inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[13px] text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text sm:px-3";

  return (
    <div className="criso-safe-bottom px-3 sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <div className="rounded-3xl border border-criso-line bg-criso-surface shadow-[0_1px_2px_rgb(0_0_0/0.04),0_6px_24px_-12px_rgb(0_0_0/0.12)] transition-[border-color,box-shadow] focus-within:border-criso-accent/50 focus-within:ring-4 focus-within:ring-criso-accent/10">
          {files.length > 0 && (
            <ul className="flex flex-wrap gap-2 px-4 pt-3.5" aria-label="Arquivos anexados">
              {files.map((f, i) => (
                <li
                  key={`${f.name}-${i}`}
                  className="inline-flex max-w-[14rem] items-center gap-2 rounded-lg border border-criso-line bg-criso-panel py-1.5 pl-2.5 pr-1.5 text-xs"
                >
                  {isImageMime(f.mimeType) ? <ImageIcon size={14} className="shrink-0 text-criso-muted" /> : <FileText size={14} className="shrink-0 text-criso-muted" />}
                  <span className="truncate">{f.name}</span>
                  <button
                    onClick={() => setFiles((v) => v.filter((_, n) => n !== i))}
                    className="rounded p-0.5 text-criso-muted hover:bg-criso-raised hover:text-criso-text"
                    aria-label={`Remover ${f.name}`}
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <textarea
            ref={inputRef}
            value={value}
            onChange={(e) => {
              if (recording) voice.abort();
              mascotSignal("typing");
              onChange(e.target.value.slice(0, max));
            }}
            onKeyDown={keyDown}
            rows={1}
            placeholder={mode === "pdf" ? "Descreva o PDF que você quer gerar…" : "Digite sua mensagem..."}
            aria-label="Mensagem para a CRISO.AI"
            enterKeyHint="send"
            className="block max-h-[220px] min-h-[52px] w-full resize-none bg-transparent px-5 pb-1 pt-4 text-base leading-6 text-criso-text placeholder:text-criso-faint focus:outline-none"
          />

          <div className="flex items-center gap-0.5 px-2.5 pb-2.5 pt-1 sm:px-3 sm:pb-3">
            <input ref={fileRef} type="file" multiple accept={FILE_ACCEPT} className="hidden" onChange={pickFiles} />
            <button type="button" onClick={() => fileRef.current?.click()} className={ghost} title="Anexar arquivos" aria-label="Anexar arquivos">
              <Paperclip size={16} strokeWidth={1.75} />
              <span className="hidden sm:inline">Anexar arquivo</span>
            </button>

            <button
              type="button"
              onClick={() => void voice.toggle()}
              disabled={voice.transcribing}
              aria-pressed={recording}
              title={recording ? "Parar de gravar" : "Falar para escrever"}
              className={`${ghost} ${recording ? "!bg-criso-danger/10 !text-criso-danger" : ""} disabled:cursor-wait`}
            >
              {voice.transcribing ? (
                <FuturisticLoader variant="think" size={18} />
              ) : (
                <Mic size={16} strokeWidth={1.75} className={recording ? "animate-pulse" : ""} />
              )}
              <span className={recording || voice.transcribing ? "" : "hidden sm:inline"}>
                {voice.transcribing ? "Transcrevendo…" : recording ? "Ouvindo… toque para parar" : "Áudio"}
              </span>
            </button>

            <span className="mx-1 h-5 w-px bg-criso-line" aria-hidden="true" />
            <ToolsMenu mode={mode} onChange={onModeChange} searchEnabled={searchEnabled} />

            <span className="ml-auto flex items-center gap-2 pl-2">
              {value.length > max * 0.7 && (
                <span className={`text-xs tabular-nums ${value.length > max * 0.9 ? "text-criso-danger" : "text-criso-faint"}`}>
                  {value.length}/{max}
                </span>
              )}
              {busy ? (
                <button
                  onClick={onStop}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-criso-line text-criso-text transition-colors hover:border-criso-danger/50 hover:text-criso-danger"
                  aria-label="Interromper resposta"
                  title="Interromper resposta"
                >
                  <Square size={13} fill="currentColor" />
                </button>
              ) : (
                <button
                  onClick={send}
                  disabled={!canSend || locked}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-criso-primary text-criso-primary-fg transition-all hover:bg-criso-primary-hover active:scale-95 disabled:bg-criso-raised disabled:text-criso-faint"
                  aria-label="Enviar mensagem"
                  title="Enviar (Enter)"
                >
                  <Send size={16} className="-ml-px mt-px" />
                </button>
              )}
            </span>
          </div>
        </div>

        {fileError && (
          <p role="alert" className="mt-2 px-3 text-xs text-criso-danger">
            {fileError}
          </p>
        )}
        <p className="mt-2 px-2 text-center text-[11.5px] text-criso-faint">
          A CRISO.AI pode cometer erros. Confira as informações importantes.
          <span className="hidden sm:inline"> Shift + Enter para nova linha.</span>
        </p>
      </div>
    </div>
  );
}
