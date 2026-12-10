# Registro de decisões de arquitetura (ADRs)

| # | Decisão | Status |
| --- | --- | --- |
| [0001](0001-stack-nextjs-supabase.md) | Next.js + Supabase (Postgres, Auth anônimo, Realtime, RLS, Edge Functions) | Aceita (09/2026) |
| [0002](0002-motor-hibrido-politica-deterministica.md) | Motor híbrido: regras em toda mensagem, LLM sob demanda, política determinística decide | Aceita (09/2026) |
| [0003](0003-contencao-sempre-humana.md) | Contenção nunca automática, nem em crítico | Aceita (09/2026) |
| [0004](0004-aviso-direcionado-risk-focus.md) | Avaliação agnóstica ao remetente, comunicação direcionada | Aceita (09/2026) |
| [0005](0005-camada-1-modelo-de-decisao-tipado.md) | Camada 1 de classificação em 100% das janelas (candidato: JEV) | Em uso no POC (12/2026), calibração pendente |
| [0006](0006-keepalive-supabase.md) | Keep-alive do Supabase por cron da Vercel | Aceita (11/2026) |

Formato: contexto, decisão, consequências. Uma decisão nova substitui a anterior por um ADR novo, nunca por edição silenciosa.
