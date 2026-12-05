# CRISO AI Orchestrator

## Estado e limites desta integração

O backend mantém Gemini como adaptador compatível para anexos e contingência. O roteador novo suporta Groq, OpenRouter, NVIDIA NIM e Cloudflare Workers AI por APIs HTTPS compatíveis com OpenAI. Nenhuma chave é enviada ao navegador. A integração de cada provedor só fica pronta quando sua variável de credencial e seu modelo estão presentes; as conexões externas precisam ser verificadas no ambiente publicado.

## Roteamento

- Conversa e educação: Groq → OpenRouter → NVIDIA → Gemini → Cloudflare.
- Programação: OpenRouter → NVIDIA → Groq → Gemini → Cloudflare.
- Raciocínio: NVIDIA → OpenRouter → Groq → Gemini → Cloudflare.
- Pesquisa e síntese: Groq → OpenRouter → Gemini → NVIDIA → Cloudflare.
- Imagem/PDF: somente Gemini, pois os demais adaptadores não declaram visão.
- Tentativas respeitam `AI_MAX_RETRIES`; uma resposta em streaming que já começou não troca de modelo no meio do texto.
- Uma classificação local, determinística e rápida é usada por padrão. `AI_CLASSIFIER_PROVIDER=cloudflare` habilita classificação remota opcional; requer `AI_ALLOW_PAID_MODELS=true` e credenciais Cloudflare.

O roteador só tenta modelos configurados e compatíveis com a tarefa. Erros temporários, limites de taxa, timeout e indisponibilidade podem acionar fallback. Chaves ausentes ou respostas do provedor não são registradas em logs.

## Política de custos

`AI_ALLOW_PAID_MODELS=false` é o padrão seguro. Um modelo com preço pago ou desconhecido fica bloqueado; a exceção é o endpoint explícito gratuito `openrouter/free` (ainda sujeito aos limites e disponibilidade definidos pela OpenRouter) e o Gemini já existente, mantido para não desativar o serviço atual. Para liberar apenas um fornecedor, use `AI_ALLOW_PAID_GROQ=true`, `AI_ALLOW_PAID_OPENROUTER=true`, `AI_ALLOW_PAID_NVIDIA=true` ou `AI_ALLOW_PAID_CLOUDFLARE=true`; a chave global `AI_ALLOW_PAID_MODELS=true` libera todos. Classificação e embeddings Cloudflare também seguem a autorização específica da Cloudflare. Só habilite após revisar preços, cotas e forma de cobrança da conta.

O adaptador registra custo reportado pela API ou estima Groq quando há contagem de tokens e preço configurado no catálogo. Ausência de custo significa desconhecido, nunca zero. As métricas legadas do Gemini continuam usando `TOKEN_PRICE_INPUT_PER_MTOK` e `TOKEN_PRICE_OUTPUT_PER_MTOK`.

## Configuração

Configure as variáveis no ambiente do backend (Railway), nunca no Vercel/frontend:

| Provedor | Variáveis |
|---|---|
| Groq | `GROQ_API_KEY`, opcional `GROQ_MODEL` |
| OpenRouter | `OPENROUTER_API_KEY`, opcional `OPENROUTER_MODEL` |
| NVIDIA NIM | `NVIDIA_API_KEY`, opcional `NVIDIA_MODEL`, `NVIDIA_BASE_URL` |
| Cloudflare | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, modelos opcionais `CLOUDFLARE_CHAT_MODEL`, `CLOUDFLARE_CLASSIFIER_MODEL`, `CLOUDFLARE_EMBEDDING_MODEL` |
| Política | `AI_ALLOW_PAID_MODELS=false`, `AI_ALLOW_PAID_GROQ=false`, `AI_ALLOW_PAID_OPENROUTER=false`, `AI_ALLOW_PAID_NVIDIA=false`, `AI_ALLOW_PAID_CLOUDFLARE=false`, `AI_DEFAULT_PROVIDER=groq`, `AI_PROVIDER_PRIORITY=groq,openrouter,nvidia,gemini,cloudflare`, `AI_MAX_RETRIES=2`, `AI_PROVIDER_TIMEOUT_MS=25000`, `AI_CLASSIFIER_PROVIDER=local` |

O catálogo e o teste seguro de credencial estão no painel administrativo em **Provedores de IA**. Groq/OpenRouter usam endpoint de catálogo para teste; Cloudflare consulta metadados de modelos; NVIDIA só faz uma geração de teste se o modelo estiver liberado pela política. O detalhe do teste nunca retorna headers/chaves nem o corpo bruto de erros do fornecedor.

## Dados e recursos existentes

O chat continua usando o pipeline atual de contexto, memória, busca, validação de histórico e streaming. Quiz/educação, análise de projeto e documento pesquisado passam pelo roteador com tarefa específica. Transcrição de áudio e pedidos com anexos continuam no Gemini. Embeddings Cloudflare estão disponíveis como função, mas não são ligados automaticamente a RAG; fazê-lo requer índice vetorial com isolamento por usuário e avaliação de recuperação.

As colunas aditivas `provider` e `cost_usd` em `chat_events` registram metadados de chamada, sem gravar a pergunta. A inicialização existente faz `ALTER TABLE ... IF NOT EXISTS` para instalações que já têm banco.

## Testes e publicação

`npm test` cobre contrato, streaming/erro normalizado, rejeição de mídia incompatível, roteamento OpenRouter gratuito e bloqueio por custo por meio de respostas HTTP simuladas. Isso verifica o código, não autentica contas reais de provedor. Após colocar as credenciais no Railway, publique o backend e use o teste por provedor do painel. Um teste de geração para NVIDIA pode consumir tokens quando o operador liberou custos.

## Documentação oficial consultada

- [Groq API reference](https://console.groq.com/docs/api-reference) e [modelos](https://console.groq.com/docs/models)
- [OpenRouter Chat Completions](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request), [catálogo](https://openrouter.ai/docs/api/api-reference/models/get-models) e [modelos gratuitos](https://openrouter.ai/collections/free-models)
- [NVIDIA NIM LLM APIs](https://docs.api.nvidia.com/nim/reference/llm-apis) (modelo padrão `nvidia/nemotron-3-super-120b-a12b`)
- [Cloudflare Workers AI API](https://developers.cloudflare.com/workers-ai/api-reference/), [compatibilidade OpenAI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/), [preços/modelo Qwen 3.8](https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/), [Qwen embeddings](https://developers.cloudflare.com/workers-ai/models/qwen3-embedding-0.6b/)
