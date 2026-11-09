# ADR 0002 · Motor híbrido com política determinística

**Status:** aceita, setembro de 2026.

## Contexto
Classificar risco pela última frase gera falso positivo e deixa passar o padrão. Chamar uma LLM em toda mensagem é caro, lento e dá ao modelo uma autoridade que ele não deve ter em proteção infantil.

## Decisão
- Regras determinísticas em toda mensagem; score longitudinal com meia-vida, recorrência, combinação e sequência; ocorrência isolada limitada a "atenção".
- LLM (Claude Haiku, configurável) só quando o orquestrador justifica, com orçamento, limite por sala, cooldown, cache e circuit breaker. Saída JSON validada com Zod.
- A LLM sugere sinais; a política determinística decide nível, alerta e escalonamento. A LLM nunca reduz o score abaixo das regras, e divergências são registradas.

## Consequências
- Chat independente da IA; modo degradado funcional.
- Explicação por evidência (IDs de mensagens), auditável.
- O custo cresce com o risco detectado, não com o volume, mas a LLM ainda é o componente mais caro e lento (ver ADR 0005).
