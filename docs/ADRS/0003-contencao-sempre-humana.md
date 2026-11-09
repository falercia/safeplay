# ADR 0003 · Contenção sempre humana

**Status:** aceita, setembro de 2026.

## Contexto
A proposta exige que nenhuma decisão punitiva seja automática e que casos críticos passem por revisão humana.

## Decisão
Em crítico, o sistema abre caso P1 (SLA de 15 min), alerta o responsável e recomenda "contenção sugerida". Pausar o envio de mensagens é sempre o botão "Conter" do moderador, com justificativa obrigatória, reversível e auditado.

## Consequências
- Nenhum usuário é sancionado por inferência de modelo.
- O tempo de resposta depende de moderadores disponíveis; o SLA no POC é contador visual.
- Em aberto: uma "pausa protetiva" automática e reversível em crítico. Se adotada, entra como ADR novo.
