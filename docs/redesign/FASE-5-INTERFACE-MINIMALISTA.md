# CRISO.AI — Fase 5: interface minimalista (claro/escuro)

Substitui o visual escuro com painel direito e cartões da Fase 3. O backend, a autenticação, o histórico, os anexos, a voz
e a memória **não foram alterados**; só o frontend (`frontend/`) e testes novos.

## O que mudou

- **Tema:** variáveis CSS (`globals.css`) com a paleta da marca no claro (#16A34A, #087A35, #EAF7EE, #FFFFFF/#F8FAF9,
  #171717/#737373, #E5E7EB) e um escuro equivalente. Alternância na barra superior e em Configurações; preferência salva,
  aplicada antes da primeira pintura (sem piscar). `MemoryPanel` herdou o tema sem edição.
- **Tela inicial:** marca, "Olá, eu sou a CRISO.AI.", subtítulo, uma frase de convite e o campo de mensagem. Sem cartões.
- **Sidebar:** marca, Novo chat, Conversas / Histórico / Favoritos / Arquivos, Recentes, perfil e Configurações. Recolhível
  (Ctrl/⌘+B, lembra a escolha) e gaveta no celular.
- **Campo de mensagem:** expansível, Anexar arquivo, Áudio, Ferramentas (modo de resposta + estado da pesquisa), Enviar/Parar,
  contador só perto do limite. Mantém anexos e modo ao trocar de tela.
- **Conversa:** resposta sem caixa, botão copiar, indicador "Pensando…/Pesquisando…", escrita progressiva (já existente),
  Markdown com tabelas e linha horizontal, código com realce de sintaxe (sem dependência externa) e rolagem inteligente
  (não puxa para o fim se você está relendo; botão "Ir para o fim").
- **Teclado virtual:** o layout acompanha `visualViewport` e usa áreas seguras do iPhone.
- **Atalhos:** Ctrl/⌘+Shift+O novo chat · Ctrl/⌘+K buscar · Ctrl/⌘+B recolher menu · `/` foca o campo.

## Decisões que você pode reverter

- **Arquivos** está desabilitado ("Em breve"): o backend só guarda o nome dos anexos, não os arquivos.
- **Favoritos** funciona, mas é guardado **no navegador** (por usuário). Não sincroniza entre aparelhos; exige um campo no backend.
- **Removidos:** `RightPanel` (só informativo; Memória agora fica em Configurações), cartões e exemplos da tela inicial,
  busca da barra superior (agora no Histórico), card "Crisoverde Digital" da sidebar (a marca fica no cabeçalho),
  sino de notificações e "Online" do usuário (não existem no sistema; o indicador mostra o estado real do serviço).
- Botões preenchidos usam #087A35 (e não #16A34A) porque texto branco sobre #16A34A não atinge contraste AA.
  #16A34A fica em ícones, foco e indicadores.

## Arquivos

Novos: `hooks/useTheme|useFavorites|useDismiss|useViewportHeight.ts`, `lib/highlight.ts`, `lib/attachments.ts`,
`components/chat/HistoryView|SettingsMenu|ToolsMenu.tsx`. Reescritos: `Sidebar, TopBar, Composer, MessageList, Welcome,
Mascot, ConversationList, ChatApp`, `MessageText`, `globals.css`, `tailwind.config.ts`, `app/layout.tsx`.
Ajustes pequenos: `lib/markdown.ts` (tabela, hr), `useConversations` (`reload`, `loadError`), `lib/types.ts`.
Removido: `RightPanel.tsx`.

## Verificado (execução real, 29/11/2026)

- `tsc` do frontend sem erros; `next build` compila (com fontes do Google simuladas, sem acesso à rede).
- `npm test` do backend: todas as suítes passam (novos: realce 10, anexos 4, +6 de tabela/hr no Markdown).
- **85 verificações em Chromium real** contra o app compilado: tela inicial, envio, geração, escrita progressiva, Markdown,
  copiar, rolagem, erro/retry/parar, anexos (válido, .exe, >5 MB), modos, histórico, abrir/renomear/favoritar/excluir,
  busca, atalhos, sidebar recolhida, tema claro/escuro e persistência, painel de memória, e 360/390/820/1024/1440/1920 px
  (sem rolagem horizontal, campo visível, gaveta abre/fecha por botão, Esc e toque fora).

## NÃO verificado

- **Backend real e Gemini:** os testes de navegador usaram uma API simulada (mesmos endpoints/formatos), não PostgreSQL nem Gemini.
- **Áudio:** sem microfone no ambiente, só se confirmou que o erro aparece de forma clara. Ditado e transcrição precisam de teste manual.
- **Teclado virtual no iPhone/Android reais** e Safari/Firefox: a lógica usa `visualViewport`, mas só Chromium foi executado.
- Fontes reais (Inter) em produção; leitor de tela; `prefers-reduced-motion`.
- Capturas em `docs/redesign/capturas/`.
