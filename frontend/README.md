# Crisoverde — Frontend (Next.js)

Frontend em Next.js 14 (App Router) + TypeScript + Tailwind, com cadastro,
login e um painel administrativo escondido, feito para conversar com o
backend em `crisoverde-bot`.

## Rodando localmente

```bash
npm install
cp .env.local.example .env.local   # configure BACKEND_API_URL (server-only)
npm run dev
```

Abra http://localhost:3000. O backend precisa estar rodando (veja o README
do backend); o BFF faz a chamada servidor-servidor.

## Páginas

| Rota                | O que é                                                             |
|---------------------|----------------------------------------------------------------------|
| `/`                 | Página inicial                                                       |
| `/cadastro`         | Criação de conta (papel `user` por padrão)                          |
| `/login`            | Login                                                                 |
| `/chat`             | Chat com a IA — exige login                                          |
| `/painel-x7k9`      | Painel administrativo — **URL secreta**, não linkada em nenhum menu |

## Como o painel admin fica "escondido"

- A rota `/painel-x7k9` não aparece em nenhum link, menu ou sitemap.
- A resposta dessa rota envia `X-Robots-Tag: noindex, nofollow, noarchive`.
- Um usuário comum que descobrir a URL e tentar acessar recebe uma página
  **404 genérica** (não um redirecionamento para login, que confirmaria
  que a rota existe).
- A proteção real não depende do segredo da URL: toda chamada de API do
  painel (`/api/admin/*`) exige um cookie de sessão válido **e** que o
  usuário tenha `role = "admin"` no banco — isso é verificado no backend
  a cada requisição, então mesmo alguém que acerte a URL não vê dado
  nenhum sem estar logado como admin de verdade.
- O nome não listado da rota é apenas redução de exposição; a autorização efetiva
  é feita no backend em cada chamada administrativa.

## Como promover um usuário a administrador

Não existe (de propósito) uma rota de API para isso — vira alvo fácil de
abuso. Promova direto no banco depois que a pessoa já tiver se cadastrado
normalmente pelo `/cadastro`:

```sql
UPDATE users SET role = 'admin' WHERE email = 'seu-email@exemplo.com';
```

Rode isso no console do PostgreSQL do Railway (aba "Query" do banco).
Depois disso, a pessoa precisa sair e entrar de novo (logout/login) para
o cookie de sessão ser reemitido já com `role: admin`.

## Deploy (Vercel)

1. Suba este projeto num repositório e importe na Vercel.
2. Configure `BACKEND_API_URL` como variável server-only apontando para o backend Railway.
3. O browser chama `/api/backend/*` no mesmo domínio do frontend; o Next encaminha as chamadas
   e o cookie HttpOnly. Não exponha a URL de infraestrutura em `NEXT_PUBLIC_*`.
4. Mantenha `ALLOWED_ORIGINS` restrito a origens necessárias para clientes browser diretos ou
   administração operacional. O fluxo do BFF não encaminha o `Origin` do navegador ao backend.
