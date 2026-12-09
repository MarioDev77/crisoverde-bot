"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MemoryPanel } from "@/components/MemoryPanel";
import { LearnHub } from "@/components/learn/LearnHub";
import { QuizDialog } from "@/components/learn/QuizDialog";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useChat, type ChatAttachment, type ChatMode } from "@/hooks/useChat";
import { looksLikePdfFollowUp, looksLikePdfRequest } from "@/lib/pdfIntent";
import { PdfPanel } from "./PdfPanel";
import { useConversations } from "@/hooks/useConversations";
import { useFavorites } from "@/hooks/useFavorites";
import { useHealth } from "@/hooks/useHealth";
import { useQuiz } from "@/hooks/useQuiz";
import { useTheme } from "@/hooks/useTheme";
import { useViewportHeight } from "@/hooks/useViewportHeight";
import { buildLearningMessage, type LearningMode } from "@/lib/learning";
import { buildReviewMessage, type QuizLevel, type QuizRequest } from "@/lib/quiz";
import { Composer } from "./Composer";
import { HistoryView } from "./HistoryView";
import { MessageList } from "./MessageList";
import { Sidebar, type View } from "./Sidebar";
import { TopBar } from "./TopBar";
import { Welcome } from "./Welcome";

const MAX_MESSAGE_LENGTH = 2000;
const SIDEBAR_KEY = "criso-sidebar-collapsed";

export function ChatApp() {
  const { user, logout } = useAuth();
  const health = useHealth();
  const store = useConversations();
  const chat = useChat(store, health.searchEnabled);
  const { theme, toggle: toggleTheme } = useTheme();
  const { favorites, toggleFavorite } = useFavorites(user?.id);
  useViewportHeight();

  const [input, setInput] = useState("");
  const [view, setView] = useState<View>("chat");
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [learnOpen, setLearnOpen] = useState(false);
  const [pdfPanelId, setPdfPanelId] = useState<string | null>(null);
  // Modo de resposta do chat: fica aqui (e não no campo de mensagem) para as ferramentas de
  // aprendizagem poderem ativá-lo e as respostas seguintes manterem o jeito de tutora.
  const [mode, setMode] = useState<ChatMode>("auto");
  const quiz = useQuiz();

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { conversations, active, activeId } = store;
  const messages = active?.messages ?? [];
  const busy = chat.pendingId !== null && chat.pendingId === active?.id;
  const error = chat.error && chat.error.convId === active?.id ? chat.error : null;
  const pdfPanel = pdfPanelId ? messages.find((m) => m.id === pdfPanelId)?.pdf ?? null : null;

  const rename = useCallback(
    (id: string, title: string) => void store.rename(id, title).catch(() => alert("Não foi possível renomear a conversa.")),
    [store]
  );
  const remove = useCallback(
    (id: string) =>
      void store
        .remove(id)
        .then(() => {
          if (favorites.has(id)) toggleFavorite(id); // não deixa um favorito órfão
        })
        .catch(() => alert("Não foi possível excluir a conversa.")),
    [store, favorites, toggleFavorite]
  );

  const sorted = useMemo(() => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt), [conversations]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((v) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, v ? "0" : "1");
      } catch {
        // sem armazenamento: vale só nesta visita
      }
      return !v;
    });
  }, []);

  const focusInput = useCallback(() => {
    // espera o React terminar de trocar a tela antes de focar
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const newChat = useCallback(() => {
    // Não apaga nada: só volta para a tela inicial. A conversa anterior continua na lista.
    chat.finishTyping();
    store.startNew();
    setView("chat");
    setInput("");
    setDrawerOpen(false);
    focusInput();
  }, [chat, store, focusInput]);

  const openSearch = useCallback(() => {
    setView("history");
    setDrawerOpen(false);
    requestAnimationFrame(() => searchRef.current?.focus());
  }, []);

  const select = useCallback(
    (id: string) => {
      chat.finishTyping(); // trocar de conversa não reinicia a animação ao voltar
      store.select(id);
      setView("chat");
      setDrawerOpen(false);
    },
    [chat, store]
  );

  // Atalhos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && e.shiftKey && key === "o") {
        e.preventDefault();
        newChat();
      } else if (mod && !e.shiftKey && key === "k") {
        e.preventDefault();
        openSearch();
      } else if (mod && !e.shiftKey && key === "b") {
        e.preventDefault();
        toggleCollapsed();
      } else if (e.key === "/" && !mod && !e.altKey) {
        const t = e.target as HTMLElement | null;
        const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
        if (!typing) {
          e.preventDefault();
          setView("chat");
          focusInput();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newChat, openSearch, toggleCollapsed, focusInput]);

  function send(attachments: ChatAttachment[] = [], sendMode: ChatMode = "auto") {
    const text = input.trim();
    if ((!text && attachments.length === 0) || chat.locked) return;
    setInput("");
    if (sendMode === "pdf" && text) {
      setMode("auto"); // geração de PDF é de uma vez só: a próxima mensagem volta ao modo normal
      void chat.sendPdf(text, setPdfPanelId);
      return;
    }
    // Pedido claro de PDF ("gere um pdf sobre X"): gera o PDF na conversa, sem precisar abrir Ferramentas.
    if (sendMode === "auto" && attachments.length === 0 && looksLikePdfRequest(text)) {
      void chat.sendPdf(text, setPdfPanelId);
      return;
    }
    // "gere o pdf" sem tema: usa o assunto da última pergunta da pessoa nesta conversa.
    if (sendMode === "auto" && attachments.length === 0 && looksLikePdfFollowUp(text)) {
      const topic = [...messages].reverse().find((m) => m.role === "user" && !m.pdf && !looksLikePdfFollowUp(m.content))?.content;
      if (topic) {
        void chat.sendPdf(`${topic}\n\nPedido: ${text}`, setPdfPanelId, text);
        return;
      }
    }
    chat.send(text || "Analise os arquivos anexados.", attachments, sendMode);
  }

  // ── Aprendizagem (Etapa 3) ──
  const startQuiz = useCallback(
    (req: QuizRequest) => {
      setLearnOpen(false);
      void quiz.start(req);
    },
    [quiz]
  );

  const startLearningTool = useCallback(
    (toolMode: LearningMode, topic: string, level: QuizLevel) => {
      if (chat.locked) return;
      setLearnOpen(false);
      setView("chat");
      setMode(toolMode); // as respostas seguintes (ex.: em perguntas e respostas) mantêm o modo
      chat.send(buildLearningMessage(toolMode, topic, level), [], toolMode);
    },
    [chat]
  );

  const explainQuizErrors = useCallback(() => {
    if (!quiz.quiz || !quiz.run || chat.locked) return;
    const text = buildReviewMessage(quiz.quiz, quiz.run.answers);
    if (!text) return;
    quiz.close();
    setView("chat");
    setMode("teacher");
    chat.send(text, [], "teacher");
  }, [quiz, chat]);

  const quizAgain = useCallback(() => {
    if (quiz.request) void quiz.start(quiz.request);
  }, [quiz]);

  const quizNewTopic = useCallback(() => {
    quiz.close();
    setLearnOpen(true);
  }, [quiz]);

  const inChat = view === "chat";
  const opening = inChat && !!active && !active.loaded;
  const failedToOpen = inChat && !!active && active.loaded && !!active.loadError && messages.length === 0;
  const showWelcome = inChat && !opening && !failedToOpen && (!active || messages.length === 0);
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

  const title = view === "history" ? "Histórico" : view === "favorites" ? "Favoritos" : active?.title ?? "";

  return (
    <div className="criso-theme criso-chat-root flex overflow-hidden">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
        view={view}
        onView={(v) => {
          setView(v);
          if (v === "chat") focusInput();
        }}
        userName={user?.name ?? ""}
        userEmail={user?.email ?? ""}
        status={health.status}
        conversations={sorted}
        activeId={activeId}
        pendingId={chat.pendingId}
        favorites={favorites}
        onToggleFavorite={toggleFavorite}
        onNewChat={newChat}
        onSelect={select}
        onRename={rename}
        onRemove={remove}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenMemory={() => setMemoryOpen(true)}
        onOpenLearn={() => setLearnOpen(true)}
        onLogout={() => void logout()}
        mod={mod}
      />

      <div className="flex min-w-0 flex-1 flex-col bg-criso-bg pt-[env(safe-area-inset-top)]">
        <TopBar title={title} health={health} theme={theme} onToggleTheme={toggleTheme} onOpenDrawer={() => setDrawerOpen(true)} />

        <main className="flex min-h-0 flex-1 flex-col">
          {!inChat && (
            <HistoryView
              key={view}
              kind={view === "favorites" ? "favorites" : "history"}
              conversations={sorted}
              favorites={favorites}
              activeId={activeId}
              pendingId={chat.pendingId}
              searchRef={searchRef}
              onSelect={select}
              onRename={rename}
              onRemove={remove}
              onToggleFavorite={toggleFavorite}
              onNewChat={newChat}
            />
          )}

          {inChat && opening && <OpeningSkeleton />}

          {inChat && failedToOpen && (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-[15px] font-medium">Não foi possível abrir esta conversa.</p>
              <p className="text-sm text-criso-muted">Confira sua conexão e tente de novo.</p>
              <button
                onClick={() => active && store.reload(active.id)}
                className="rounded-full border border-criso-line px-4 py-2 text-sm transition-colors hover:border-criso-accent hover:text-criso-link"
              >
                Tentar de novo
              </button>
            </div>
          )}

          {inChat && !opening && !failedToOpen && !showWelcome && (
            <MessageList
              messages={messages}
              conversationId={activeId}
              busy={busy}
              searching={chat.searching}
              error={error}
              retryIn={chat.retryIn}
              locked={chat.locked}
              onRetry={chat.retry}
              onStop={chat.stop}
              typingId={chat.typingId}
              onFinishTyping={chat.finishTyping}
              onRate={async (sig, rating) => {
                if (!activeId) throw new Error("Conversa indisponível");
                await api.post(`/conversations/${activeId}/feedback`, { sig, rating });
              }}
              openPdfId={pdfPanel ? pdfPanelId : null}
              onOpenPdf={setPdfPanelId}
              onTransform={(action) => chat.send(action === "simplify"
                ? "Simplifique sua resposta anterior com linguagem mais simples e preserve os pontos principais."
                : "Resuma sua resposta anterior em poucos tópicos, preservando as informações essenciais.", [], "teacher")}
            />
          )}

          {/* Na tela inicial a saudação e o campo ficam juntos, um pouco acima do centro. */}
          {showWelcome && (
            <div className="flex min-h-0 flex-1 items-end justify-center">
              <Welcome onOpenLearn={() => setLearnOpen(true)} />
            </div>
          )}

          {/* O campo fica montado em todas as telas (só escondido) para não perder anexos nem o modo escolhido. */}
          <div className={`${inChat ? "" : "hidden"} ${showWelcome ? "[@media(min-height:640px)]:sm:pb-[16vh]" : ""}`}>
            <Composer
              value={input}
              onChange={setInput}
              onSend={(attachments, mode) => send(attachments, mode)}
              onStop={chat.stop}
              busy={busy}
              locked={chat.locked}
              max={MAX_MESSAGE_LENGTH}
              inputRef={inputRef}
              searchEnabled={health.searchEnabled}
              mode={mode}
              onModeChange={setMode}
            />
          </div>
        </main>
      </div>

      {pdfPanel && <PdfPanel pdf={pdfPanel} onClose={() => setPdfPanelId(null)} />}

      <MemoryPanel open={memoryOpen} onClose={() => setMemoryOpen(false)} />

      <LearnHub open={learnOpen} onClose={() => setLearnOpen(false)} onStartQuiz={startQuiz} onStartTool={startLearningTool} chatBusy={chat.locked} />
      <QuizDialog
        phase={quiz.phase}
        quiz={quiz.quiz}
        run={quiz.run}
        topic={quiz.quiz?.topic ?? (quiz.request?.source === "crisoverde" ? "Sobre a Crisoverde" : quiz.request?.topic ?? "")}
        error={quiz.error}
        onSelect={quiz.select}
        onNext={quiz.next}
        onRetry={quiz.retry}
        onClose={quiz.close}
        onAgain={quizAgain}
        onNewTopic={quizNewTopic}
        onExplainErrors={explainQuizErrors}
        chatBusy={chat.locked}
      />
    </div>
  );
}

function OpeningSkeleton() {
  return (
    <div className="min-h-0 flex-1 overflow-hidden" role="status" aria-label="Abrindo conversa">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 sm:px-6">
        <div className="criso-skeleton ml-auto h-10 w-2/5 rounded-3xl" />
        <div className="flex gap-3.5">
          <div className="criso-skeleton h-7 w-7 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2.5 pt-1">
            <div className="criso-skeleton h-3.5 w-full rounded" />
            <div className="criso-skeleton h-3.5 w-11/12 rounded" />
            <div className="criso-skeleton h-3.5 w-3/5 rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}
