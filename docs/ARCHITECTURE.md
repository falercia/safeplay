# Arquitetura · Safe Play POC

## Visão geral

| Camada | Tecnologia | Papel |
| --- | --- | --- |
| Front-end | Next.js 15 (App Router, TS strict), Tailwind 4, Radix, canvas 2D | telas por papel, jogo simulado, chat em tempo real |
| Backend | Supabase Postgres, Auth anônimo, Realtime, RLS | persistência, presença, propagação, isolamento por papel |
| Funções | Supabase Edge Functions (Deno) | `game-enter`, `world-create`, `world-join`, `world-leave`, `role-login`, `send-message`, `demo-control`, `moderation-action` |
| Motor de risco | TypeScript puro em `supabase/functions/_shared/risk` | compartilhado entre Edge Functions e testes |
| IA camada 1 | JEV, TypeSafe System One (`JEV_API_KEY`, `JEV_MODEL`) | classificador leve em 100% das janelas: probabilidade por sinal, quem concentra, se vale escalar |
| IA explicadora | Claude Haiku (configurável por `ANTHROPIC_MODEL`) | só explica alto e crítico (ou pedido do moderador/roteiro) |
| Deploy | Vercel (front, cron de keep-alive) e Supabase hospedado | https://safe-play-poc.vercel.app |

## Fluxo de uma mensagem

1. O cliente chama `send-message` com chave de idempotência. A função valida tamanho (500 caracteres), frequência (6 mensagens em 10 s por perfil) e associação à sala.
2. A mensagem é **persistida primeiro** e propagada pelo Realtime. O chat nunca espera a IA.
3. Um job de análise é criado e processado de forma assíncrona:
   - **MonitoringAgent:** monta a janela longitudinal (até 40 mensagens, meia-vida de 30 min) e a janela recente (12 mensagens).
   - **Regras** (`rules.ts`) rodam em toda mensagem; **CodedLanguageAgent** aplica o glossário sintético versionado.
   - **JEV (camada 1, ADR 0005)** lê a janela inteira em toda análise, com remetentes anonimizados (A/B), texto normalizado e tempos relativos. Sinais com probabilidade ≥ 0,70 que regras e memória ainda não evidenciaram entram como evidência na política (fonte `jev`). Timeout de 6 s; se falhar, as regras seguem sozinhas e o motivo fica em `details.jev`.
   - **Orquestrador** decide se chama a LLM. Com o JEV ativo, a LLM só entra para explicar nível alto ou crítico (com mensagens novas desde a última chamada), reanálise do moderador ou linha do roteiro marcada. Sem JEV, valem os gatilhos antigos: regra acima do limiar de atenção, 2+ sinais distintos, N mensagens novas, reanálise do moderador ou linha do roteiro marcada. Antes da chamada: orçamento diário, limite por sala, cooldown, cache por hash da janela e circuit breaker.
   - **LLM** devolve JSON validado com Zod (uma tentativa de reparo, depois fallback). Ela sugere sinais; não decide.
   - **Política determinística** (`policy.ts`, `scoring.ts`) calcula score 0 a 100, nível (limiares 25/50/75), tendência, bônus de combinação e sequência, cap de ocorrência isolada em atenção e o foco de risco (`risk_focus_profile_id`). A LLM nunca reduz o score abaixo do das regras; divergências ficam registradas.
   - **ParentalProtectionAgent** gera o resumo leigo; **EscalationAgent** abre ou atualiza alerta e caso, sem duplicar, com prioridade e SLA (P1 15 min, P2 60 min, P3 240 min).
4. Avaliação, sinais, alerta, caso e evento de auditoria são gravados e chegam por Realtime aos painéis autorizados. `risk_assessments.details` guarda o que cada agente fez (regras, `jev`, `llmCall`, `timing`), e a tela `/bastidores` mostra isso mensagem a mensagem.

## Modelo de dados

Uma **sessão global** agrega tudo. Cada **mundo** (`worlds`, código `W-XXXX`) tem uma **sala** (`rooms`) e até dois jogadores.

Tabelas principais (`supabase/migrations`): `profiles`, `profile_bindings`, `worlds`, `rooms`, `room_members`, `guardian_links`, `invites`, `messages`, `analysis_jobs`, `risk_assessments`, `risk_signals`, `glossary_terms`, `alerts`, `cases`, `case_actions`, `audit_events`, `usage_ledger`, `llm_cache`, `metric_samples`, `system_state`, `demo_sessions`. A view `world_lobby` alimenta o lobby.

Mapeamento para o modelo conceitual da proposta: `coded_patterns` = `glossary_terms` (aprovado e candidato), `moderation_cases` = `cases`, `moderation_actions` = `case_actions`.

## Segurança

- Auth anônimo, papéis atribuídos no servidor ao validar códigos. Códigos e chaves só nos secrets; service role nunca no cliente.
- RLS: jogador lê só seus mundos; responsável só o mundo vinculado e as mensagens usadas como evidência; moderador só a janela relevante de casos; ninguém altera avaliações, alertas, papéis ou auditoria.
- Auditoria append-only (trigger bloqueia UPDATE e DELETE fora do reset).
- Clientes só escrevem `metric_samples` e `alerts.acknowledged_at`; todo o resto passa por Edge Function.

## Operação

- **Keep-alive:** cron diário da Vercel chama `/api/keepalive` (sessão anônima e leitura mínima) para o Supabase gratuito não pausar por inatividade. Ver ADR 0006.
- **Modo degradado:** sem chave, sem orçamento ou com o circuit breaker aberto, o motor segue por regras com `degraded_mode=true` visível.
- **Custo:** ledger por chamada (`usage_ledger`), teto diário em dólares e limite por sala, exibidos no painel do apresentador.

## Decisões

Ver `docs/ADRS/`. Evolução proposta da arquitetura de IA (camada 1 em 100% das janelas): ADR 0005 e `bench/jev/REPORT.md`.
