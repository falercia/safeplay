# Estado do projeto · atualizado 2026-11-09

## Pronto e verificado
- Motor de risco, schema/RLS, Edge Functions, front-end: lint, typecheck, build, 20 testes unitários e testes SQL passando.
- Projeto Supabase `ygwfghnwgqrzfwibmnwr` (região us-west-2): 5 migrations aplicadas, 4 Edge Functions publicadas, secrets configurados (PRESENTER_SECRET, ANTHROPIC_API_KEY, modelo claude-haiku-4-5, orçamento US$ 2/dia, 50 chamadas/sala).
- Login anônimo ativo; limite de logins anônimos elevado para 300/hora por IP (padrão 30 derrubava os testes).
- E2E Playwright executados contra o Supabase real, a partir do Mac (5 specs: progressivo em 5 contextos, saudável, falso positivo, degradado, RLS): **todos passando**. Entrega medida: 872 ms (caminho quente), 1,9 s (cold start da função).

## Como retomar
1. Repositório: https://github.com/falercia/safeplay (`git clone`) ou pasta do projeto → `safe-play/`. `pnpm install`; `.env.local` com NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.
2. Rodar local: `pnpm dev` → http://localhost:3000 (Jogar). Códigos: secrets do Supabase (Edge Functions → Secrets).
3. E2E: ver README (três etapas, variáveis `E2E_*`).

## Sessão 2 (2026-09-06)
- Latência da LLM: p50 6,8 s → 4,0 s, sem timeouts (saída enxuta, prefill JSON, max_tokens 600).
- Tela do jogador virou jogo + chat: Arena Nimbus (canvas 2D procedural, RPG cooperativo simulado, não interativo, sem reação ao risco). E2E progressivo passou contra a URL pública com o novo layout. Capturas em docs/capturas/00-jogo-chat*.png.

## Sessão 3 (2026-09-07) · v2 no ar
- Backend v2 (tabela `worlds`, view `world_lobby`, sessão GLOBAL, functions `game-enter`, `world-create`, `world-join`, `role-login`, `demo-control` por mundo) e front-end v2 completos: `/` (Jogar), `/entrar`, `/lobby`, `/mundo/[code]` (jogo com sprites CC0 Kenney + chat), `/moderacao`, `/responsavel`, `/apresentador` (com status dos serviços, modelo, uso/custo, métricas e Plano B). Rotas v1 removidas. Ver docs/REDESIGN-v2.md.
- Migrations 7 e 8 (realtime em `room_members` e `profiles`) aplicadas. Functions `world-create`/`world-join` devolvem o código da sala.
- E2E v2 em três etapas **passando contra a URL pública** a partir do Mac (dois jogadores reais, entrega 1,9 s fria / 0,9 s quente, roteiro progressivo → Alto → caso único → Crítico → decisão humana refletida no responsável). Capturas em `docs/capturas/00–05`.
- Deploy público atualizado (Vercel). Códigos de acesso: secrets do Supabase (GAME_ACCESS_CODE, MODERATOR_CODE, GUARDIAN_CODE, PRESENTER_SECRET).
- Ajustes do mesmo dia (após o primeiro teste com colegas): "Sair do mundo" (function `world-leave`, botões no mundo e no lobby), tela inicial com "Jogar como X" → lobby e "Não sou X"; moderação com bloco "Mundos ativos" (nível/score ao vivo, filtro por mundo, casos de mundos encerrados ocultos); apresentador com "Apagar mundo" e "apagar encerrados" (migration `20260907000900_purge_worlds`); balão do chat sobre o personagem some em 4 s (bug de relógio corrigido). Banco zerado (só a sessão GLOBAL). Function v1 `join-room` removida.
- Motor (rules-2026.09.07-2): memória longitudinal (sinais apontados pela LLM em avaliações anteriores continuam valendo com decaimento; o score nunca cai mais rápido que a meia-hora de meia-vida entre avaliações) e padrões novos ("você tem whatsapp?", comentário sobre aparência). Motivo: em teste real, uma resposta inócua da vítima derrubava o score de ~20 para 8. 23 testes unitários passando.
- Aviso de acolhimento direcionado (migration `20260907001000_risk_focus`): `rooms.risk_focus_profile_id` aponta quem concentra ≥60% do peso dos sinais (hipótese, auditada); o aviso no chat aparece só para os demais membros. Motivo: no teste real, o mesmo aviso aparecia no chat de quem emitia os sinais, denunciando o monitoramento. Confirmado que a contenção em crítico é sempre ação humana (botão "Conter" na moderação), conforme a proposta. 26 testes unitários.
- Repositório GitHub: https://github.com/falercia/safeplay (branch `main`). Deploy na Vercel ainda é manual via CLI; opcional: conectar o repo na Vercel para deploy automático.

## Sessão 4 (2026-09-11)
- Open Graph para compartilhamento (LinkedIn): título "Safe Play · proteção infantil em chats de jogos", descrição, `metadataBase`, cartão Twitter e `app/opengraph-image.png` (1200×630: marca, "Detectar o padrão, não a frase", captura do jogo). Validado na URL pública. Commit `9cf9b9a`.
- Texto de currículo/portfólio gerado com números verificados em 10/09: 25 pessoas distintas como jogadores (48 entradas), 99 análises com LLM (US$ 0,33 no total), 23–26 testes unitários, 3 etapas E2E, ~8,3 mil linhas, 37+ commits.

## Sessão 5 (2026-09-22 a 2026-10-06)
- Atividade 4 do curso (29/09): documento Word de 2 páginas (`Atividade 4/` na pasta do projeto) com a estratégia em funil (regras → classificador leve → LLM sob demanda → humano), vacina de padrões e conta de custo; grupo entregou 3 slides com esse racional.
- Benchmark `bench/jev/`: JEV (TypeSafe) testado no playground (4 janelas) e depois em 46 janelas (13 do banco + 33 do replay offline dos roteiros pelo motor real, `bench/jev/replay.ts`). Relatório em `bench/jev/REPORT.md`.
- Supabase ficou pausado por inatividade (plano gratuito) e foi restaurado pelo Fabio em 06/10.

## Sessão 6 (2026-11-09)
- Diagnóstico: commit `45350ca` estava no GitHub e no Mac, mas **não compilava** (`bench/jev/replay.ts` entrava no typecheck do Next); um deploy de teste pela API da Vercel falhou por isso. Corrigido excluindo `bench` do `tsconfig.json`. Typecheck, lint, 26 testes e build passando.
- Keep-alive do Supabase: `app/api/keepalive/route.ts` + `vercel.json` (cron diário 11:17 UTC), ADR 0006. Supabase segue pausado desde 14/10 (restauração manual no painel).
- Documentação obrigatória criada: `docs/PRODUCT.md`, `ARCHITECTURE.md`, `AI_GOVERNANCE.md`, `DEMO_SCRIPT.md` (substitui `roteiro-apresentacao.md`), `TEST_PLAN.md` e `docs/ADRS/` (0001 a 0006; 0005 é a camada 1 em 100% das janelas, status proposta).
- Token da Vercel do `safeplay.env` expirou (403). O deploy pode ser feito pelo conector da Vercel a partir do GitHub público (`gitSource` `falercia/safeplay`, ref `main`), sem token.
- Curso: Atividade 5 do Projeto de Impacto é "Liderança e IA" (3 a 5 slides, prazo 10/11); a final "Lance sua solução" (8 a 14 slides) vence em 24/11. Slides da Atividade 5 em `Atividade 5/` na pasta do projeto.

## Ponto de parada (2026-11-09)
- Pendente de commit no Mac: `app/api/keepalive/route.ts`, `vercel.json`, `tsconfig.json`, `components/presenter/presenter-center.tsx`, `README.md`, `docs/STATUS.md`, `docs/PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/AI_GOVERNANCE.md`, `docs/DEMO_SCRIPT.md`, `docs/TEST_PLAN.md`, `docs/ADRS/*`, e `git rm docs/roteiro-apresentacao.md`.
- Ações do Fabio: restaurar o Supabase no painel; definir `CRON_SECRET` no projeto da Vercel (valor no `safeplay.env`); gerar token novo da Vercel se quiser deploy pela CLI.
- Depois do push: deploy de produção pela API da Vercel a partir do GitHub (`main`) e conferir `/api/keepalive` e a demo.
- Decisões em aberto: calibração da política sobre sinais do JEV (ADR 0005), amostra manual das 11 janelas insistência/isolamento, "Abrir supervisão" na moderação, pausa protetiva em crítico.
- Primeira coisa da próxima sessão: conferir commit e deploy, checar se o Supabase está ativo, e preparar a entrega final "Lance sua solução" (24/11).

## Ponto de parada anterior (2026-10-06)
- Pendente de commit no Mac: `README.md`, `docs/STATUS.md`, `bench/jev/` (common.py, export.py, run_jev.py, replay.ts, report.py, README.md, .gitignore, REPORT.md, charts/). `bench/jev/data/` fica fora do git.
- Decisões a tomar com o resultado: (1) JEV como camada 1 em 100% das janelas, com nível decidido pela política e LLM só para explicação; (2) a política simplificada sobre sinais do JEV (71%) precisa de calibração antes de substituir a atual; (3) JEV escala mais cedo que o motor (alto → crítico em 4 janelas) e marca `insistencia`/`isolamento` onde o motor não marca: amostrar essas janelas manualmente.
- Próximos passos: ADR da camada 1; atualizar documento da Atividade 4 e diagrama (caixa 3 deixa de ser tracejada); conjunto de teste rotulado em PT-BR continua obrigatório antes de qualquer número de precisão.
- Primeira coisa da próxima sessão: conferir se o commit acima foi feito e alinhar o container (`git fetch … && git reset --hard FETCH_HEAD`); checar se o Supabase não voltou a pausar.
