# ADR 0001 · Next.js + Supabase

**Status:** aceita, setembro de 2026.

## Contexto
O POC precisava de chat real entre navegadores, presença, propagação sem polling, isolamento por papel e funções de servidor para a IA, montados em poucos dias e operados de graça durante a demonstração.

## Decisão
Next.js 15 (App Router, TypeScript estrito) na Vercel; Supabase com Postgres, Auth anônimo, Realtime (Postgres Changes, Presence e Broadcast), RLS e Edge Functions em Deno. Motor de risco em TypeScript puro, compartilhado entre Edge Functions e Vitest. Versões fixadas no lockfile; não subir para Next 16, TS 7 ou Vitest 5 durante o POC.

## Consequências
- Tempo real e segurança por linha sem servidor próprio.
- Plano gratuito pausa o projeto após cerca de 7 dias sem uso (ver ADR 0006).
- Sem Docker no ambiente de desenvolvimento: testes SQL rodam em Postgres efêmero e os E2E contra o projeto hospedado.
