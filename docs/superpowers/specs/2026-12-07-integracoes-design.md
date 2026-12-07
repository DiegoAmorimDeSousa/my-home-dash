# Integrações: o mapa de manutenção do painel

## Por que

O Diego quer "dar manutenção no que usa e lembrar tudo que tem configurado e
integrado". Hoje isso está espalhado entre GitHub, cron-job.org, Telegram,
Firebase e Apps Script, e só eu (Claude) e o README sabem onde fica cada coisa.

## Decidido

- Uma tela **Integrações** no painel, com um card por serviço. Cada card diz
  para que o serviço serve, onde está configurado, links diretos, quais segredos
  usa e onde eles ficam, quando vencem e como renovar ou consertar.
- **Sem cofre de tokens** (decisão minha; o Diego disse "faz o que achar mais
  seguro"). O banco aceita qualquer login anônimo, então um token salvo lá
  ficaria público. Um cofre com login Google e regra por uid funcionaria, mas
  não traz ganho: o token do GitHub não pode ser lido de novo de qualquer forma
  (renovar = gerar outro), e o do bot sai do @BotFather quando preciso. A tela
  guarda *onde* fica cada segredo, nunca o valor.
- **Status ao vivo, sem token**, pela API pública do GitHub (repositório
  público, 60 pedidos/hora por IP, só quando a tela abre):
  - **Lembretes (cron-job.org):** para cada um dos 3 horários (ontem 12:00,
    hoje 22:00, futebol 10:00 dom/seg/qui), a última vez que devia ter
    disparado teve um envio do Telegram (`workflow_dispatch`) até 15 min
    depois? Pode estar ok, falhou, faltou, rodando ou aguardando.
  - **Último envio do Telegram** e **último commit mensal**.
  - **Site:** a versão publicada (`versao.json`) é a mesma da tela aberta.
- **Vencimentos** saem da lista de integrações (fonte única), e o aviso do
  Início e o do Telegram continuam iguais.
- **Acesso:** um botão de engrenagem no topo, mais o link `#integracoes`. A tela
  não entra na doca, porque é coisa de manutenção e a doca da Alexa já está
  cheia.

## Fora

- Mudar horários ou trocar o token pela tela, porque precisaria guardar o token
  e escrever nas APIs.
- Status do Firebase: ler a cota exigiria credencial de administrador.

## Para o builder

- Texto dos cards e o visual, seguindo os blocos do painel.
