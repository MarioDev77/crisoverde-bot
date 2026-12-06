# Primeiro acesso administrativo

O cadastro público sempre cria usuários com o papel `user`. Não existe endpoint público para conceder papel `admin`.

Para promover com segurança uma conta legada já marcada como verificada no banco:

1. Confirme que a conta já foi criada e que você consegue entrar com sua senha normal.
2. Na Railway, no serviço do backend, adicione `ADMIN_BOOTSTRAP_EMAIL` com o mesmo e-mail dessa conta.
3. Aguarde o deploy/restart e faça logout/login pela página normal da CRISO.AI.
4. O login promove somente essa conta depois que a senha atual for validada; o cookie de papel é atualizado nessa resposta. A confirmação de e-mail não faz mais parte do cadastro/login/chat.
5. Remova `ADMIN_BOOTSTRAP_EMAIL` da Railway e deixe o serviço reiniciar. O papel permanece salvo no PostgreSQL.
6. Acesse `/painel-x7k9`. APIs administrativas continuam validando a sessão assinada e o papel atual no banco.

O bootstrap não cria conta, não troca senha e não permite que alguém se promova enviando um papel no corpo HTTP. Se o e-mail não corresponder a uma conta cadastrada, nenhum usuário será promovido.
