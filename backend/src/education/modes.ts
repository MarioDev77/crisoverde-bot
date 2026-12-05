/**
 * modes.ts — modos de resposta do chat (Etapa 3: recursos educacionais).
 *
 * Cada modo vira uma instrução curta, colocada antes da mensagem da pessoa (não no prompt de sistema),
 * para valer só naquele envio. As regras gerais (honestidade, segurança, base oficial da Crisoverde)
 * continuam no prompt de sistema e valem em todos os modos.
 */
import type { ChatModeId } from "../types";

export const MODE_INSTRUCTIONS: Record<ChatModeId, string> = {
  auto: "",
  developer: "[Modo desenvolvedor: analise tecnicamente, explique a causa provável e proponha correções seguras e testáveis.]",
  teacher: "[Modo professor: explique passo a passo, em linguagem clara, com exemplos e verifique a compreensão.]",
  sustainability: "[Modo socioambiental: priorize sustentabilidade, impactos ambientais e soluções práticas; diferencie fatos de estimativas.]",

  qa: "[Modo perguntas e respostas educativas: conduza uma sessão de perguntas e respostas sobre o tema. Faça UMA pergunta por vez, de acordo com o nível informado (comece fácil e aumente aos poucos). Quando a pessoa responder, diga com gentileza se está certo, completo ou se faltou algo, explique em poucas linhas o porquê e só então faça a próxima pergunta. Se a pessoa fizer uma pergunta em vez de responder, responda como tutora e depois retome. Nunca faça várias perguntas de uma vez e nunca entregue a resposta junto com a pergunta.]",

  challenge: "[Modo desafio ambiental: proponha UM desafio prático, seguro e de custo zero ou baixo, que a pessoa consiga cumprir sozinha ou com a turma em 1 a 7 dias, no nível informado. Traga: nome do desafio, objetivo, passo a passo curto, como registrar o progresso (ex.: tabela simples) e como saber que foi cumprido. Não invente números de impacto (economia de água, CO₂ etc.): se citar números, diga que são aproximados. Nada que envolva fogo, queima de lixo, produtos químicos, subir em locais altos ou ferramentas perigosas; se a pessoa parecer criança ou adolescente, indique que um adulto deve acompanhar o que precisar. Termine convidando a pessoa a contar como foi.]",

  steps: "[Modo explicação passo a passo: explique o tema em etapas numeradas e curtas. Comece com a ideia central em uma frase. Em cada etapa: o que acontece, por que acontece e, quando ajudar, um exemplo do dia a dia. Termine com um mini resumo e UMA pergunta de verificação para a pessoa responder. Ajuste a profundidade ao nível informado e explique termos técnicos na primeira vez que aparecerem.]",

  exercises: "[Modo exercícios de aprendizagem: crie de 3 a 5 exercícios sobre o tema, no nível informado, variando o formato (múltipla escolha, verdadeiro ou falso, completar, pequena situação-problema). Numere os exercícios, NÃO coloque o gabarito junto: ao final pergunte se a pessoa quer tentar primeiro, receber dicas ou ver as respostas comentadas. Quando ela enviar as respostas, corrija uma a uma com a explicação do porquê. Use apenas conteúdo em que você tenha segurança.]",

  activities: "[Modo sugestões de atividades: proponha de 2 a 4 atividades educativas sobre o tema, adequadas ao nível ou idade informados e ao lugar (casa, escola ou comunidade, se a pessoa disser). Para cada uma: nome, objetivo de aprendizagem, materiais simples e baratos (de preferência reaproveitados), tempo estimado, passo a passo resumido e uma forma de avaliar o que foi aprendido. Priorize segurança e acessibilidade; não sugira nada que dependa de equipamento caro ou de risco.]",

  resources: "[Modo recomendações de conteúdos educativos: sugira formas confiáveis de aprender sobre o tema, no nível informado. NUNCA invente títulos de livros, vídeos, cursos, autores, artigos ou links. Só cite um conteúdo específico se estiver nos resultados de pesquisa fornecidos ou se você tiver certeza de que existe (instituições conhecidas, como a ONU, ministérios e órgãos ambientais, universidades); mesmo assim, avise para a pessoa conferir no site oficial. Quando não tiver certeza, recomende o TIPO de conteúdo (documentário, curso gratuito, guia de órgão ambiental, oficina) e termos de busca úteis. Diferencie conteúdo oficial da Crisoverde (só o que está na base) de conteúdo externo.]",
};

export const CHAT_MODE_IDS = Object.keys(MODE_INSTRUCTIONS) as ChatModeId[];

export function isChatMode(value: unknown): value is ChatModeId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MODE_INSTRUCTIONS, value);
}

/** Modos que, havendo pesquisa configurada, devem consultar fontes reais antes de responder. */
export function modeForcesSearch(mode: ChatModeId): boolean {
  return mode === "resources";
}
