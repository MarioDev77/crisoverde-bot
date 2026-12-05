# Recursos educacionais da CRISO.AI (Etapa 3)

Menu **Aprender com a CRISO.AI** (botão na tela inicial e item "Aprender" no menu lateral). A pessoa escolhe o recurso, o assunto
(sugestões ou texto livre de até 80 caracteres) e o nível (iniciante, intermediário, avançado).

| Recurso | Como funciona |
|---|---|
| **Quiz** | Rota própria `POST /api/education/quiz`. 3, 5 ou 10 perguntas de múltipla escolha, cada uma com 4 alternativas, resposta correta e explicação. Feedback a cada resposta, resultado final com revisão e botão "explicar meus erros" (envia ao chat em modo professor). Há a opção **Quiz sobre a Crisoverde**, que usa só a base oficial (docs/BASE-DE-CONHECIMENTO.md). |
| Perguntas e respostas | Modo `qa` do chat: uma pergunta por vez, correção gentil e explicação. |
| Desafio ambiental | Modo `challenge`: missão prática, segura e de baixo custo, com forma de registrar o progresso. |
| Passo a passo | Modo `steps`: etapas numeradas, resumo e uma pergunta de verificação. |
| Exercícios | Modo `exercises`: 3 a 5 exercícios, gabarito só depois que a pessoa tentar. |
| Atividades | Modo `activities`: ideias para casa, escola ou comunidade, com materiais simples e forma de avaliar. |
| Conteúdos | Modo `resources`: recomenda como aprender sem inventar títulos ou links; se a pesquisa estiver configurada, consulta fontes reais e mostra as fontes. |

Os modos do chat também aparecem no seletor do campo de mensagem (grupo "Aprendizagem"). Ao iniciar uma ferramenta pelo menu, o modo
fica ativo para as respostas seguintes (ex.: as respostas da pessoa no "Perguntas e respostas") e pode ser trocado a qualquer momento.

## Garantias do quiz

- A saída do modelo é tratada como não confiável: cada pergunta passa por validação (4 alternativas distintas, índice correto válido,
  sem "todas as anteriores", tamanho, explicação). Perguntas inválidas ou repetidas são descartadas; abaixo de 3 boas, o quiz é recusado.
- As alternativas são **embaralhadas no servidor** (modelos tendem a deixar a correta sempre na mesma posição).
- Tema livre passa pelo detector de prompt injection e vai ao prompt delimitado como dado.
- Cada quiz entregue consome 1 mensagem da cota diária; falhas não consomem. Limite por minuto: `QUIZ_RATE_PER_MIN` (padrão 4).
- Tema fora de meio ambiente/sustentabilidade → o modelo devolve lista vazia e a rota responde 422.

## Limites conhecidos

- O quiz **não guarda resultados**: o placar existe só na tela. Histórico de desempenho e metas de aprendizagem ficam para as Etapas 4 e 7.
- A qualidade das perguntas depende do Gemini e não foi medida com o modelo real; a validação garante a forma, não a exatidão dos fatos.
- "Quiz sobre a Crisoverde" não é o "Quiz Sustentável" oficial do projeto (esse item da base ainda é rascunho).
