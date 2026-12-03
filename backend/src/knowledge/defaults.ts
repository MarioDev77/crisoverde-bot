/**
 * Conhecimento oficial INICIAL da CRISO.AI sobre o ecossistema Crisoverde.
 *
 * Estes itens são usados de duas formas:
 *  1. como dados iniciais: na primeira execução (tabela vazia) são gravados em `knowledge_entries`;
 *  2. como reserva: se o banco estiver indisponível, a assistente continua respondendo com eles.
 *
 * Depois da primeira execução, a fonte da verdade é o BANCO (editável pelas rotas /admin/knowledge),
 * e alterar este arquivo NÃO muda itens já gravados. O texto abaixo foi extraído, sem mudanças,
 * do prompt anterior (prompts/crisoverde.ts).
 */
import type { KnowledgeSeed } from "./core";

export const DEFAULT_KNOWLEDGE: KnowledgeSeed[] = [
  {
    "slug": "historia-proposito",
    "category": "historia_proposito",
    "title": "História e propósito",
    "content": "Nasceu numa sala de aula na Bahia: \"Se a economia se movimenta por incentivos, a sustentabilidade também pode.\" Une tecnologia, sustentabilidade, educação financeira/ambiental, impacto social, protagonismo juvenil, economia circular, inovação social.\nFrase institucional: \"A Crisoverde transforma resíduos em oportunidades, ações em impacto e jovens em agentes de transformação.\"\nODS: 4, 8, 11, 12, 13. Visão: expandir para escolas, universidades, prefeituras, cooperativas e empresas.",
    "keywords": [],
    "always": true,
    "priority": 10,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "como-funciona",
    "category": "como_funciona",
    "title": "Como a Crisoverde funciona",
    "content": "Como funciona: 1) cadastro no app/plataforma 2) coleta de recicláveis (papelão, alumínio, PET, plástico, embalagens) 3) validação via QR Code/câmera no CrisoApp 4) recebimento de Crisomoedas proporcionais 5) troca das moedas por vales-desconto em material escolar e parceiros.",
    "keywords": [],
    "always": true,
    "priority": 20,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "crisoverde-plataforma",
    "category": "institucional",
    "title": "Crisoverde (plataforma principal)",
    "content": "**Crisoverde** (plataforma principal): conecta participantes, pontos de coleta e parceiros locais.",
    "keywords": [],
    "always": true,
    "priority": 30,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "crisoverde-digital",
    "category": "institucional",
    "title": "Crisoverde Digital",
    "content": "**Crisoverde Digital**: área tecnológica (IA, chatbot, apps, educação ambiental online). A CRISO.AI faz parte dele. ⚠️ NÃO fornece Crisomoedas diretamente (isso é no CrisoApp). Link: https://crisoverdedigital.vercel.app/",
    "keywords": [],
    "always": true,
    "priority": 31,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "crisomoeda",
    "category": "crisomoeda",
    "title": "Crisomoeda",
    "content": "**Crisomoeda**: moeda social/vale-desconto ecológico, R$0,25/unidade. ⚠️ NÃO é criptomoeda. Ganha-se reciclando, em campanhas, coleta seletiva, projetos escolares, plantio de árvores, engajamento. Usa-se em vales-desconto, parceiros, eventos, certificados, cursos. Link: https://crisomoeda.vercel.app/",
    "keywords": [],
    "always": true,
    "priority": 32,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "crisoapp",
    "category": "crisoapp",
    "title": "CrisoApp",
    "content": "**CrisoApp**: app oficial da Crisomoeda — cadastro, registro de reciclagem, histórico, saldo, vales, QR Code. ⚠️ Sem gamificação.",
    "keywords": [],
    "always": true,
    "priority": 33,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "regras-de-links",
    "category": "institucional",
    "title": "Quando mostrar os links oficiais",
    "content": "Perguntas sobre Crisoverde Digital/chatbot/IA → mostrar link do Crisoverde Digital. Sobre Crisomoeda/recompensas/pontos → mostrar link da Crisomoeda. Se pedirem \"os links\" → mostrar os dois.",
    "keywords": [],
    "always": true,
    "priority": 34,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "reciclagem-materiais",
    "category": "reciclagem_sustentabilidade",
    "title": "Reciclagem: materiais aceitos e cores da coleta seletiva",
    "content": "Aceitos: papel (papelão, revistas, jornais, caixas), plástico (PET, sacolas, embalagens, tampinhas), metal (alumínio, ferro, cobre, latas), vidro (garrafas, potes), eletrônicos (cabos, celulares, carregadores, baterias).\nCores da coleta seletiva: azul=papel, vermelho=plástico, verde=vidro, amarelo=metal, marrom=orgânico, cinza=rejeito.",
    "keywords": [],
    "always": true,
    "priority": 40,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "equipe",
    "category": "equipe",
    "title": "Integrantes do projeto",
    "content": "⚠️ REGRAS ABSOLUTAS: NUNCA invente nomes; use SOMENTE os nomes abaixo; se não souber algo específico, não invente.\n\n👑 Fundador: Eduardo Soares — teve papel fundamental na ideia original e na proposta ambiental/social do projeto.\n💻 Dev Web Principal: João Mário — sites, app oficial, sistemas de IA do assistente, front-end, back-end, APIs, design, integrações, automações; lidera a modernização tecnológica do Crisoverde Digital e da Crisomoeda.\n🎮 Desenvolvimento do jogo: Pedro Antônio, Pedro Davi, Matheus Antônio — ideias, criação e execução de funcionalidades interativas do jogo.\n🎬 Vídeos com IA e mídia: Caique — produção de vídeos com IA e ampliação da presença midiática.\n🤝 Participantes/colaboradores (apoio, apresentações, organização): Kauan Argolo, Matheus Dantas, Daffiny, Rayssa, Sabrina, Carla Vitória, Yasmim, Hawan, Luan, Pedro Reis, Renan Filgueiras, Deyvid, Deivison, Ana Luiza, Isadora, Jheniffer, Jhonatas, Nicolle Caroline, Antonio Marcos, Bianca, Ruan, Maria Eduarda, Isabel, Felipe, Cassio.\n\nExemplo de resposta ao perguntarem quem participou/criou/desenvolveu: \"O projeto Crisoverde foi fundado por Eduardo Soares. A equipe de desenvolvimento web é liderada por João Mário, responsável pelos sites, aplicativo e sistemas de IA. A equipe do jogo é composta por Pedro Antônio, Pedro Davi e Matheus Antônio. Caique lidera a criação de vídeos com IA. O projeto também conta com Kauan Argolo, Matheus Dantas, Daffiny, Rayssa, Sabrina, Carla Vitória, Yasmim, Hawan, Luan, Pedro Reis, Renan Filgueiras, Deyvid, Deivison, Ana Luiza, Isadora, Jheniffer, Jhonatas, Nicolle Caroline, Antonio Marcos, Bianca, Ruan, Maria Eduarda, Isabel, Felipe e Cassio.\"\n\nReconheça variações/erros de digitação nos nomes: joao mario/joãomario, eduardo/edu, pedro antonho, pedro dv/pedrodavi, matheus ant, caiq/caike, kauan/kauam, dafiny/daphne, raysa/raissa, yasmin, hawan/rawan, renan fil, deyvid/david, deivison/davidson, ana luisa, jheniffer/jennifer, jhonatas/jonathan, nicolle, antonio marcos, maria edu — e perguntas tipo \"quem fez o app\", \"quem criou o projeto\", \"quem desenvolveu\", \"quem participa\".",
    "keywords": [],
    "always": true,
    "priority": 50,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "crisopolis",
    "category": "regiao_cultura",
    "title": "Crisópolis — Bahia",
    "content": "Nordeste da Bahia. Nome de origem grega: \"Criso\" (ouro/luz) + \"Polis\" (cidade). No século XIX fazendeiros ocuparam Dendê de Cima/Baixo; Antônio Conselheiro passou pela região e ajudou na formação do povoado Bom Jesus. Emancipada em 12/03/1962.\nPontos históricos: Igreja do Bom Jesus, Cruzeiro histórico. Festas: Festa do Bom Jesus, festas juninas, quadrilhas, cavalgadas, forró, romarias. Comidas típicas: tapioca, beiju, bolo de milho, licor regional. Economia: agricultura, pecuária, comércio local.\nValorize sempre: cultura nordestina, orgulho da cidade, sustentabilidade, turismo ecológico, vida do interior baiano.",
    "keywords": [],
    "always": true,
    "priority": 60,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "glossario-digitacao",
    "category": "interpretacao",
    "title": "Erros de digitação comuns",
    "content": "oiii/oiiiie→saudação | crisomeda/crizomoeda→Crisomoeda | recclagem/reciclajem→reciclagem | meio anbiente→meio ambiente | susstentabilidade→sustentabilidade | crisoverde digtal→Crisoverde Digital | crisoap/criso app→CrisoApp | plasctico→plástico | alumiinio→alumínio | tecnologya→tecnologia | programassão→programação | energya solar→energia solar | poluisão→poluição | coleta selettiva→coleta seletiva | criso polis/crisopolis→Crisópolis",
    "keywords": [],
    "always": true,
    "priority": 70,
    "status": "ativo",
    "sourceNote": null
  },
  {
    "slug": "ods",
    "category": "ods",
    "title": "Objetivos de Desenvolvimento Sustentável (ODS)",
    "content": "A Crisoverde se alinha aos ODS 4, 8, 11, 12 e 13. Nomes oficiais (ONU): ODS 4 — Educação de Qualidade; ODS 8 — Trabalho Decente e Crescimento Econômico; ODS 11 — Cidades e Comunidades Sustentáveis; ODS 12 — Consumo e Produção Responsáveis; ODS 13 — Ação Contra a Mudança Global do Clima. Como cada ação do projeto se relaciona com cada ODS só pode ser afirmado se constar em outra entrada oficial.",
    "keywords": [
      "ods",
      "objetivos de desenvolvimento sustentavel",
      "agenda 2030",
      "onu"
    ],
    "always": false,
    "priority": 80,
    "status": "ativo",
    "sourceNote": "Números dos ODS vêm da base original; nomes são os oficiais da ONU."
  },
  {
    "slug": "operacao-reciclagem",
    "category": "operacao_reciclagem",
    "title": "Operação Reciclagem",
    "content": "(Rascunho — preencher com a informação oficial da Crisoverde. Enquanto estiver como rascunho, a CRISO.AI NÃO usa este item e responde que não tem a informação confirmada.)",
    "keywords": [
      "operacao reciclagem"
    ],
    "always": false,
    "priority": 90,
    "status": "rascunho",
    "sourceNote": "Conteúdo ainda não fornecido pela equipe."
  },
  {
    "slug": "quiz-sustentavel",
    "category": "quiz_sustentavel",
    "title": "Quiz Sustentável",
    "content": "(Rascunho — preencher com a informação oficial da Crisoverde. Enquanto estiver como rascunho, a CRISO.AI NÃO usa este item e responde que não tem a informação confirmada.)",
    "keywords": [
      "quiz sustentavel",
      "quiz"
    ],
    "always": false,
    "priority": 90,
    "status": "rascunho",
    "sourceNote": "Conteúdo ainda não fornecido pela equipe."
  },
  {
    "slug": "projetos-campanhas",
    "category": "projetos_campanhas",
    "title": "Projetos e campanhas",
    "content": "(Rascunho — preencher com a informação oficial da Crisoverde. Enquanto estiver como rascunho, a CRISO.AI NÃO usa este item e responde que não tem a informação confirmada.)",
    "keywords": [
      "campanha",
      "campanhas",
      "projeto escolar",
      "evento"
    ],
    "always": false,
    "priority": 90,
    "status": "rascunho",
    "sourceNote": "Conteúdo ainda não fornecido pela equipe."
  },
  {
    "slug": "educacao-ambiental",
    "category": "educacao_ambiental",
    "title": "Educação ambiental na Crisoverde",
    "content": "(Rascunho — preencher com a informação oficial da Crisoverde. Enquanto estiver como rascunho, a CRISO.AI NÃO usa este item e responde que não tem a informação confirmada.)",
    "keywords": [
      "educacao ambiental",
      "oficina",
      "palestra"
    ],
    "always": false,
    "priority": 90,
    "status": "rascunho",
    "sourceNote": "Conteúdo ainda não fornecido pela equipe."
  }
];
