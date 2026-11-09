# ADR 0006 · Keep-alive do Supabase por cron da Vercel

**Status:** aceita, novembro de 2026.

## Contexto
O projeto Supabase está no plano gratuito, que pausa após cerca de 7 dias sem atividade. Isso aconteceu duas vezes em outubro de 2026 (o projeto está pausado desde 14/10), derrubando a demo pública. A restauração é manual, no painel.

## Decisão
Rota `app/api/keepalive/route.ts` chamada uma vez por dia pelo cron da Vercel (`vercel.json`, 11:17 UTC). Ela abre uma sessão anônima e faz uma leitura mínima em `world_lobby`, gerando atividade real em Auth e no Postgres. Se `CRON_SECRET` estiver definido no projeto da Vercel, a rota exige `Authorization: Bearer <CRON_SECRET>`, que a Vercel envia automaticamente nas chamadas do cron.

## Consequências
- A demo deixa de pausar enquanto o deploy estiver ativo.
- Não reativa um projeto já pausado.
- Cria um usuário anônimo por dia no Auth (volume desprezível).
- Alternativa definitiva: plano Pro do Supabase, se a demo precisar de garantia para a banca.
