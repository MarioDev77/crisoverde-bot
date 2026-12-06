# Política de segurança

## Como reportar uma vulnerabilidade

Não abra uma *issue* pública com detalhes de falhas. Use os **avisos de segurança privados do GitHub**
(aba *Security → Report a vulnerability*) neste repositório ou fale diretamente com os mantenedores do projeto.
Inclua: o que acontece, passos para reproduzir e o impacto que você enxerga.

## O que já existe

Autenticação por cookie HttpOnly + JWT de 2 horas, `token_version` para revogação no servidor, limite de login
por IP e e-mail, verificação de e-mail exigida para o chat, troca/recuperação de senha com tokens de uso único
e exclusão de conta mediante senha atual. O papel `admin` é validado no servidor; o frontend não concede
permissões. O chat reserva cota dentro de transação antes de chamar a IA e remove a reserva em falhas tratadas.
O score de prompt injection é por conta; eventos de segurança guardam rótulos de padrões, sem trecho da mensagem,
e são removidos após 30 dias. O BFF valida origem e só encaminha IP confiável com segredo compartilhado.

As conexões PostgreSQL validam TLS por padrão (`DB_SSL_CA` permite informar a CA; o modo inseguro exige
`DB_SSL_INSECURE=true` e gera aviso). As chaves de provedores permanecem no backend. O pipeline fixa GitHub
Actions por SHA, roda auditoria npm e Gitleaks; Dependabot verifica npm semanalmente.

## Limites conhecidos (sem promessa de segurança absoluta)

Os riscos remanescentes e dependências de configuração estão em `docs/ARQUITETURA.md` (seção *Riscos remanescentes*).
O envio de e-mail ainda usa um stub sem provedor: links de verificação e recuperação só serão entregues após
conectar um `MailSender`. A análise de prompt injection continua sendo heurística e não detecta todo ataque novo.
