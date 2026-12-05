# AI Orchestrator — Etapa 2

## Fluxo atual

`/chat` passa a solicitação ao orquestrador local antes de preparar o prompt do Gemini. O núcleo classifica a
intenção (`greeting`, `research`, `file_analysis`, `creation`, `technical` ou `conversation`) sem chamar outro
modelo para escolher permissões. Em seguida cria um plano curto: zero ou uma ferramenta registrada e uma etapa
final de resposta. Saudações isoladas continuam no caminho local rápido do chat.

## Contrato de ferramenta

Cada ferramenta declara `id`, `permission`, `timeoutMs`, `maxAttempts`, `validate`, `run` e `verify`. O executor:

- recusa ferramenta não registrada, entrada inválida ou permissão diferente de `automatic_read`;
- limita tentativas a duas e quantidade de passos a três;
- aplica timeout, trata falhas sem derrubar a conversa e registra duração/resultado sem gravar a mensagem;
- verifica a saída antes de permitir que ela seja usada pelo restante do pipeline.

A ferramenta inicial é `web_search`, somente leitura. A query tem limite de 500 caracteres; até cinco resultados
são aceitos, com URL HTTP(S) e limites de tamanho para título e trecho. O conteúdo continua sendo dado externo não
confiável, delimitado pelo construtor de prompt já existente. Uma falha ou resultado inválido impede seu uso.

## Limites deliberados

O plano atual é determinístico e de uma ferramenta por solicitação; ainda não é um agente que inventa planos,
itera sobre ações ou altera arquivos. A interface de confirmação para ações sensíveis ainda não existe. Nenhuma
ferramenta de escrita, execução de código, acesso ao filesystem ou operação arbitrária foi adicionada. Os dados
de anexos seguem pelo fluxo existente e não são interpretados como autorização para agir.

## Próximas etapas

Na Central de Ações, registrar ferramentas com esquema estrito por operação, limites de custo/tamanho e isolamento
por conta. Antes de qualquer ação sensível, acrescentar uma aprovação vinculada ao usuário e ao plano exato. A
memória e o Studio devem permanecer fora do processo de execução até haver armazenamento e preview isolados.
