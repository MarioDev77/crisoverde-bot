# Base de conhecimento da CRISO.AI (Etapa 2)

O que a CRISO.AI sabe sobre a Crisoverde (história, CrisoApp, Crisomoeda, equipe, reciclagem, ODS…) fica no
**banco de dados** e pode ser criado, editado e removido por administradores **sem mexer no código**.

## Como funciona

- Tabelas `knowledge_entries` (itens) e `knowledge_revisions` (histórico de edições/remoções), criadas sozinhas na inicialização.
- **Primeira execução:** com a tabela vazia, grava os itens iniciais de `backend/src/knowledge/defaults.ts`
  (texto extraído, sem alteração, do prompt anterior). Depois disso o **banco manda**: mudar `defaults.ts` não altera o que já está
  gravado, e item apagado não volta.
- **Reserva:** se o banco falhar, a assistente usa o último cache ou os itens iniciais embutidos; o chat não cai.
- **O que entra em cada resposta:** só itens `ativo`. Primeiro os marcados `always` (por `priority`, menor = mais importante); depois os
  que têm uma `keyword` presente na mensagem atual ou na última fala da pessoa. Tudo limitado por `KNOWLEDGE_CHAR_BUDGET`
  (padrão 12000 caracteres). Itens `rascunho` e `arquivado` **nunca** chegam ao modelo.
- **Regra de uso (fica no código, não é editável):** sobre o projeto, a IA só afirma o que está na base; o que não está, ela diz que não
  tem confirmado e indica os canais oficiais. Texto de item com `## ` é rebaixado para `### ` para não imitar seções de instruções.
- **Atualização:** a mudança vale na hora nesta instância; outras instâncias enxergam em até `KNOWLEDGE_CACHE_TTL` segundos (padrão 60).

## Itens que ainda precisam de conteúdo oficial

Criados como **rascunho** (a IA não os usa e responde que não tem a informação confirmada): `operacao-reciclagem`, `quiz-sustentavel`,
`projetos-campanhas`, `educacao-ambiental`. Preencha o conteúdo, marque `status: "ativo"` e, se quiser que apareça só quando o assunto
surgir, deixe `always: false` com boas `keywords`.

## Rotas (somente administradores com login; usuário comum recebe 404)

| Método e rota | O que faz |
|---|---|
| `GET /api/admin/knowledge?status=&category=` | lista (inclui rascunhos e arquivados) |
| `GET /api/admin/knowledge/categories` | categorias sugeridas e em uso |
| `POST /api/admin/knowledge/preview` `{ "message": "..." }` | mostra exatamente o que iria ao modelo para essa mensagem |
| `GET /api/admin/knowledge/:id` | um item |
| `GET /api/admin/knowledge/:id/revisions` | histórico do item (para recuperar um texto antigo) |
| `POST /api/admin/knowledge` | cria (nasce como `rascunho` se `status` não for enviado) |
| `PATCH /api/admin/knowledge/:id` | edita só os campos enviados |
| `DELETE /api/admin/knowledge/:id` | remove (a versão anterior fica no histórico) |

Campos: `title` (3–120), `content` (até 4000), `category` (slug livre), `slug` (opcional, gerado do título), `keywords` (até 30),
`always` (booleano), `priority` (0–1000), `status` (`ativo`/`rascunho`/`arquivado`), `sourceNote` (até 300; de onde veio a informação).

As telas administrativas usam a sessão HttpOnly do navegador. Para automações servidor-servidor, autentique-se e mantenha o cookie `cv_token` em um cookie jar; o JWT não é retornado no JSON do login.

```bash
curl -b session.cookies -X PATCH "$API/api/admin/knowledge/$ID" \
  -H "Content-Type: application/json" \
  -d '{"content":"Texto oficial da Operação Reciclagem...","status":"ativo","keywords":["operação reciclagem"]}'
```

O painel de administração oferece uma tela de gestão em `/painel-x7k9/conhecimento`, com criação, edição, status, remoção (mantém revisão) e prévia do contexto que entrará no prompt.

## Limites conhecidos

- Não há aprovação em duas etapas: quem é admin altera o que a IA afirma como oficial. Confirme a fonte antes de ativar conteúdo.
- O conteúdo editado por admins não passa pelo detector de prompt injection; a proteção é o acesso restrito, a regra de que a base é
  informação (não ordem) e o rebaixamento de títulos `##`.
- A lista de integrantes (nomes de estudantes) continua nos itens iniciais, como antes; dá para desativá-la com `PATCH ... {"status":"arquivado"}`.
