# ADR 0004 · Avaliação agnóstica, comunicação direcionada

**Status:** aceita, setembro de 2026 (migration `20260907001000_risk_focus`).

## Contexto
No primeiro teste com pessoas reais, o aviso de acolhimento aparecia também no chat de quem emitia os sinais, o que denunciava o monitoramento e poderia antecipar a migração para outro canal.

## Decisão
A avaliação da sala continua agnóstica ao remetente. A cada avaliação o pipeline calcula `rooms.risk_focus_profile_id`, o perfil que concentra pelo menos 60% do peso dos sinais (regras, LLM e memória longitudinal). O aviso aparece só para os demais membros. Com pesos equilibrados ou sem sinais, ninguém recebe o aviso.

## Consequências
- Quem concentra os sinais não vê diferença na interface.
- O foco é hipótese registrada na auditoria, nunca veredito.
- Limitação: a coluna é legível pelos membros via RLS; um produto real calcularia o aviso no servidor, por membro.
