# Fechar as brechas — passo a passo

Por que: o repositório é público. A apiKey do Firebase e o endereço do Apps
Script estão nele (isso é normal), mas hoje:

1. **Banco aberto:** as regras do Firestore aceitam qualquer login anônimo, e
   qualquer pessoa consegue fazer login anônimo com a apiKey pública. Ou seja,
   quem achar o repositório lê e grava tarefas, casa, gastos e futebol.
2. **Apps Script sem chave:** quem abrir o endereço com `?action=encerrar`
   encerra a temporada (até um robô que segue links), e qualquer um pode mandar
   placar falso pelo POST.

O código novo já sabe usar a conta da casa e a chave, e continua funcionando do
jeito antigo enquanto você não troca nada no Firebase e no Apps Script. Por isso
a ordem abaixo não quebra o painel em nenhum momento.

## Parte A — Firebase

1. **Criar a conta da casa.** Firebase → Authentication → Método de login →
   ativar **E-mail/senha**. Depois Usuários → **Adicionar usuário**, com um
   e-mail de vocês e uma senha forte. Copie o **UID** que aparece na lista.
2. **Desligar cadastro novo.** Authentication → Configurações → Ações do
   usuário → desmarcar **Ativar criação (inscrição)**. Sem isso, qualquer um cria
   uma conta com a apiKey pública (as regras já barram pelo UID; isso é a
   segunda trava).
3. **Publicar o código novo** (ramo `fechar-brechas`).
4. **Entrar em cada aparelho** (Alexa, PC, celulares): o painel mostra
   "Entrar no painel" uma vez. "Agora não" ainda funciona até o passo 7.
5. **Secrets do Telegram:** GitHub → Settings → Secrets and variables →
   Actions → criar `FIREBASE_EMAIL` e `FIREBASE_SENHA`. Testar: Actions →
   Telegram → Run workflow, "só pro Diego".
6. **Regras.** Firestore → Regras → colar o conteúdo de `firestore.rules`
   trocando `COLE_AQUI_O_UID` pelo UID do passo 1 → Publicar. Abra o painel e
   confira que tudo carrega.
7. **Desligar o anônimo.** Authentication → Método de login → **Anônimo** →
   desativar.

## Parte B — Apps Script

8. **Gerar a chave.** No WSL: `openssl rand -hex 24`. Guarde num lugar seguro
   (não no código, não no chat).
9. **Guardar no script.** Apps Script → Configurações do projeto →
   Propriedades do script → adicionar `CHAVE_PAINEL` com a chave.
10. **Celular.** No app que manda o placar do Sofascore pro Apps Script,
    acrescente a chave: no corpo (`"chave": "..."`, junto do `"conteudo"`) ou
    no endereço (`...exec?chave=...`). O script antigo ignora esse campo, então
    pode fazer antes do passo 11.
11. **Atualizar o script.** Colar o `apps-script/futebol.gs` novo no editor →
    Implantar → **Gerenciar implantações** → lápis → Versão: **Nova versão** →
    Implantar. Assim o endereço não muda.
12. **Testar sem risco.** Abrir o endereço com `?action=teste` (sem chave):
    tem que responder "Chave inválida". O script antigo respondia "OK — use…".
13. **Painel.** Na próxima vez que usar Gerenciar → Gerar chaveamento ou
    Encerrar temporada, ele pede a chave uma vez por aparelho.

O Apps Script das finanças (o do Gemini) não está neste repositório e o
endereço dele não é público. Dá pra pôr a mesma chave nele depois.
