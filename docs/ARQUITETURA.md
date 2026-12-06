# Arquitetura da CRISO.AI (estado atual)

```
Browser ──cookie HttpOnly same-site──▶ Next.js BFF (`/api/backend/*`) ──cookie──▶ Express (backend/src)
                                                     ├─ securityMiddleware  IP, rate limit, injectionGuard
                                                     ├─ routes.ts           auth, /chat, /me/memory, admin
                                                     │    └─ usageLimit     limite diário (chat_events)
                                                     │    └─ historyAuth    histórico assinado (HMAC)
                                                     ├─ ai/orchestrator.ts intenção + plano + ferramentas tipadas/limitadas
                                                     ├─ ai/chat.ts          memória + pesquisa + prompt + Gemini
                                                     │    ├─ prompts/       identidade, segurança, dev, fatos
                                                     │    ├─ ai/context.ts  validação e janela do histórico
                                                     │    ├─ search.ts      Tavily/Serper (opcional)
                                                     │    └─ ai/gemini.ts   REST, retry, fallback, timeout
                                                     └─ memory.ts           JSONB em PostgreSQL, por usuário
```

Fluxo de `POST /api/chat`: login → `injectionGuard` → validação/tamanho → cota diária → memória (só dados
informados pelo usuário, sem conteúdo de conversa) → histórico confiável (assistant só com assinatura válida) →
pesquisa (só se configurada **e** necessária) → `getReply` → resposta assinada. Chave do Gemini só no backend.
O `AI Orchestrator` classifica a intenção por regras locais, monta um plano limitado e executa somente ferramentas
registradas. Nesta etapa, a busca web é a única ferramenta registrada (somente leitura); a IA não escolhe nomes
de ferramentas nem recebe meios de executar comandos. A saída da ferramenta é validada antes de entrar no prompt.
Quando a cota diária do provedor Gemini se esgota, a API devolve `AI_QUOTA_DAILY` com mensagem amigável;
quando o limite diário configurado para a conta ou para o app acaba, devolve `DAILY_LIMIT`. O chat exibe o
texto recebido como alerta. Respostas truncadas pelo teto de saída informam que foram cortadas e permitem
pedir continuação; isso é diferente de esgotar a cota diária do serviço.
O chat do navegador solicita a resposta por SSE para exibir texto incrementalmente; integrações que pedem
JSON continuam recebendo a resposta completa. Saudações isoladas (`oi`, `olá`, `bom dia` etc.) recebem uma
resposta local breve, sem consultar memória, busca nem Gemini. A telemetria guarda tempos agregados por etapa,
modelo, número de tentativas e tokens, nunca a pergunta enviada.

## Estado frente ao plano (fases 1–7)

| Fase | Estado |
|---|---|
| 1–2 Diagnóstico e plano | Concluídas (etapas anteriores) |
| 3 Inteligência / motor Gemini | Concluída. **Corrigido nesta etapa:** recuperação de resposta vazia usava `minimal` (recusado pelo `gemini-3.8-flash` segundo a documentação oficial); agora usa `low` + dobro de tokens, e níveis recusados com 400 são lembrados (evita latência dupla a cada mensagem) |
| 4 Memória inteligente | Concluída no código: memória por usuário, controles para visualizar/editar/apagar e validação de conteúdo legado. Ainda requer revisão das políticas de retenção e dados oficiais pelo responsável do produto |
| 5 Experiência e interface | Concluída no código: interface responsiva existente, sugestões/ferramentas educacionais, digitação, copiar, simplificar/resumir e avaliação. Revisão visual em dispositivos reais ainda pendente |
| 6 Pesquisa e conhecimento atual | Concluída no código: Tavily/Serper opcionais, ativados só quando necessários e fontes retornadas ao cliente; credenciais e qualidade ao vivo dependem de configuração |
| 7 Painel administrativo | Concluída no código: métricas agregadas, tokens/custo configurável, assuntos aproximados, avaliações, respostas sinalizadas e gestão da base. Conteúdo oficial em rascunho precisa ser fornecido pelo responsável |
| 8 Segurança e desempenho | Revisada nesta etapa: BFF same-origin, sessão HttpOnly, autorização admin no servidor, proteção de origem, CSP nonce, validação e isolamento de memória/conversas. Detectores continuam heurísticos |
| 9 Testes e entrega | Testes offline e builds executados nesta etapa. Integração PostgreSQL, Gemini real, deploy e inspeção mobile real aguardam ambiente/configuração |

## Verificações anteriores registradas (18/10/2026)

`tsc` backend e frontend sem erros · `npm test`: 68/68 · `test:db` (PostgreSQL 16 local): 9/9 · `test:e2e`: 8/8 ·
`npm run eval`: 25/25 critérios · build do frontend compila (com fontes do Google simuladas, pois o ambiente de teste
não tinha acesso a elas). **Não verificado:** qualquer chamada ao Gemini real, deploy no Railway/Vercel.

## Arquivos alterados nesta etapa

`backend/src/ai/gemini.ts` (recuperação de vazia, memória de níveis recusados) · `ai/chat.ts` (metadados de telemetria) ·
`security.ts` (padrões PT, `DAN` só maiúsculo, base64 sem falso positivo) · `search.ts` (heurística) ·
`tests/gemini.mock.test.ts` (atualizado), `tests/detection.test.ts` (novo) · `evals/*` (novo) · `.env.example` ·
`package.json` (scripts `eval`, `eval:live`) · `SECURITY.md` · `.github/workflows/ci.yml` · `docs/*`.

## Riscos remanescentes

- Detecção de injeção por padrões não generaliza (25% em ataques novos). Não confie nela como barreira.
- TLS do PostgreSQL valida certificados por padrão; `DB_SSL_CA` permite informar a CA e `DB_SSL_INSECURE=true` desativa a validação somente por configuração explícita e com aviso.
- A cota do chat é reservada numa transação antes da chamada à IA e finalizada ou removida depois. Falha do banco continua em fail-open com log; reservas interrompidas são descartadas após 10 minutos.
- `injectionGuard` e a cota liberam a requisição se o banco falhar (fail-open, por disponibilidade); estabeleça limites conservadores e monitore esses avisos.
- Login tem limite de 5 falhas por endereço de e-mail em 15 minutos além do limite por IP. JWT dura 2 horas e logout, troca ou redefinição de senha revogam sessões por `token_version`.
- O chat exige e-mail confirmado. Os tokens expiram em 30 minutos e são de uso único, mas o envio está em stub: é necessário conectar um provedor por `MailSender` antes de habilitar esses fluxos em produção.
- A exclusão da conta requer senha atual e remove registros vinculados por cascata, além da memória legada e do estado de segurança da conta.
- O banco é acessado pelo backend com credenciais próprias; não há Supabase nem RLS neste projeto. A autorização por usuário é feita nas consultas/rotas do backend e deve continuar coberta por testes contra IDOR.
- Os logs de segurança não armazenam trechos da mensagem e são retidos por 30 dias; o histórico antigo de `messageSnippet` é limpo na inicialização.
- Sem fallback para outro **provedor**: só outros modelos Gemini (`GEMINI_FALLBACK_MODEL`; vazio = padrão `gemini-3.6-flash`, `gemini-3.5-flash-lite`; `none` desliga), com disjuntor por modelo.
- Qualquer pessoa pode criar conta: defina `CHAT_DAILY_LIMIT_GLOBAL` para ter um teto real de gasto.
- Assuntos são uma classificação aproximada por palavras-chave; não representa análise semântica nem grava a pergunta.
- JWT permanece aceito em `Authorization: Bearer` para integrações servidor-servidor, mas não é mais devolvido no JSON de login nem armazenado pelo frontend.
- Filtros de dados sensíveis e a detecção de prompt injection continuam sendo heurísticas.

## Verificações desta revisão (05/12/2026)

Backend `npx tsc --noEmit`, `npm run build` e `npm test` passaram; frontend `npx tsc --noEmit` e `npm run build`
passaram. `npm audit --audit-level=high` encontrou zero vulnerabilidades altas no backend e frontend. Os testes
incluem limite de login por e-mail, revogação por `token_version`, resposta 413 acima de 20 KB, IP confiável do
BFF e reserva de cota com advisory lock. A busca local por padrões conhecidos das chaves de provedores não
encontrou ocorrências no diretório nem no histórico Git disponível. Gitleaks foi configurado no CI, mas ainda
não foi executado pelo GitHub.

As migrações SQL foram revisadas no código, mas não executadas contra um PostgreSQL isolado; também não foram
testados envio real de e-mail, Gemini real nem o deploy. O build do frontend ainda mostra um aviso de dependência
do `useEffect` em `components/chat/Sidebar.tsx` e um aviso do Next.js por lockfiles em diretórios superiores.

## O que falta e depende de configuração ou conteúdo do responsável

1. Configure o mesmo `BFF_SHARED_SECRET` na Vercel e Railway. `BACKEND_API_URL` na hospedagem Next.js pode substituir o destino padrão `https://crisoverde-bot-production.up.railway.app`.
2. Preencher e revisar as entradas oficiais que permanecem em rascunho na base de conhecimento.
3. Configurar preços atuais em `TOKEN_PRICE_INPUT_PER_MTOK` e `TOKEN_PRICE_OUTPUT_PER_MTOK` para mostrar estimativas; sem esses valores o painel exibe “—”.
4. Conectar um provedor de e-mail implementando `MailSender`; o stub atual não entrega links de verificação nem recuperação.
5. Definir `CHAT_DAILY_LIMIT_GLOBAL` com um teto compartilhado de uso; valor ausente em produção emite aviso e `0` desativa a proteção.
6. O limitador de login por e-mail guarda tentativas em memória e pode reiniciar ou divergir entre múltiplas instâncias; para escala horizontal, mover para armazenamento compartilhado.
7. Rodar `npm run eval:live -- --judge` e `test:db`/`test:e2e` em ambiente isolado com Gemini e PostgreSQL de teste, e verificar deploy e dispositivos reais.

## Evolução da CRISO.AI — MEGA PROMPT

| Etapa | Estado |
|---|---|
| 1 Auditoria | Concluída nesta solicitação, sem alterações antes do plano |
| 2 AI Orchestrator | Núcleo determinístico e extensão por contratos implementados; integra pesquisa web com plano, execução limitada e validação de resultado |
| 3 Central de Ações | Pendente; adicionar ferramentas de arquivos/documentos e interface de operação real |
| 4 Memória Inteligente | Pendente; a memória atual é pessoal/estruturada, sem memória de projetos e busca semântica |
| 5 CRISO Studio | Pendente; workspace, editor, armazenamento de projeto e preview isolado |
| 6 Integração | Pendente |
| 7 Testes e acabamento | Pendente; execução de suítes e avaliações de segurança ficará concentrada nessa etapa |

O orquestrador não interpreta conteúdo de documentos para conceder permissões. Ferramentas que alterem ou apaguem
dados não estão registradas; quando forem introduzidas, exigem fluxo explícito de confirmação e isolamento por usuário.
Consulte `docs/ORCHESTRATOR.md` para os contratos e limites atuais.
