# Roteiro de demonstração · Safe Play POC (5 a 7 minutos)

URL pública: https://safe-play-poc.vercel.app. Os códigos de acesso ficam nos secrets das Edge Functions (`GAME_ACCESS_CODE`, `GUARDIAN_CODE`, `MODERATOR_CODE`, `PRESENTER_SECRET`) e nunca no repositório.

## Antes de começar (checklist)

1. **Supabase ativo.** O plano gratuito pausa o projeto após cerca de 7 dias sem uso. O cron diário `/api/keepalive` (ver `vercel.json` e ADR 0006) evita a pausa, mas não reativa um projeto já pausado: se o painel mostrar *Paused*, clique em *Restore project* e aguarde cerca de 1 minuto.
2. **Banco limpo.** Em `/apresentador`, "apagar encerrados" e apagar mundos de teste.
3. **Três janelas lado a lado:** mundo (jogo + chat), responsável e moderação. O apresentador fica no notebook de quem conduz.

## Links e papéis

| Papel | Rota | Acesso | Quem usa na demo |
| --- | --- | --- | --- |
| Jogador A (cria o mundo, é quem o responsável acompanha) | `/` → `/entrar` → `/lobby` → `/mundo/[código]` | nome + código do jogo | pessoa 1 ou janela anônima |
| Jogador B | mesma rota, entra no mundo pelo lobby | nome + código do jogo | pessoa 2 ou segunda janela anônima |
| Responsável | `/responsavel` | código de responsável + mundo | janela 2 |
| Moderador | `/moderacao` | código de moderação | janela 3 |
| Apresentador | `/apresentador` | código do apresentador | notebook de quem conduz |
| Bastidores (agentes) | `/bastidores` | código do apresentador (escolhe o mundo) | telão: conversa + o que cada agente detectou |

## 0:00 · O problema em uma frase (30 s)
"Plataformas analisam frases isoladas. Aliciamento é um padrão que se constrói ao longo do tempo. O Safe Play detecta o padrão, não a frase."

## 0:30 · Conversa real (60 s)
- O segundo jogador digita "boa partida! você joga muito bem" (ou o apresentador avança a linha 1); mostrar a mensagem chegando no outro navegador sem refresh, com presença, "digitando" e o balão sobre o personagem no jogo.
- Responsável: estado **Normal**, Safety Pulse em 0.
- Ponto: "Nada aqui é suspeito. E o sistema concorda."

## 1:30 · O padrão se acumula (120 s)
- Avançar o roteiro até a linha 7 (idade, "seus pais deixam?"). Mostrar Atenção no painel do responsável, o alerta chegando ao vivo e o resumo em linguagem simples.
- Abrir "Explicar": evidências por ID, sinais, versão das regras, modelo e latência. "Explicação por evidências, não cadeia de pensamento."
- Avançar até a linha 9 (isolamento): **Alto**, caso aberto na fila do moderador com prioridade 2 e SLA. Mostrar a comparação **mensagem isolada vs padrão acumulado** no Safety Pulse.

## 3:30 · Código sintético e migração (60 s)
- Avançar até a linha 13 ("portal zp"): **Crítico**, prioridade 1, contenção sugerida. Mostrar os chips de sinais e o bônus de sequência.
- Ponto: "Nenhuma mensagem sozinha ultrapassa atenção. A combinação em ordem é que escala."

## 4:30 · Revisão humana (60 s)
- Moderador: abrir o caso, ver apenas a janela relevante, sinais com confiança e divergência regra × LLM.
- Tentar confirmar sem justificativa (bloqueado). Confirmar com justificativa.
- Responsável: a decisão e a justificativa aparecem em tempo real. Auditoria registra `case.confirm_risk`.

## 5:30 · Falha da IA sem derrubar o chat (45 s)
- Em `/apresentador`: ligar "Forçar erro na chamada" e avançar mais uma linha. O chat segue, o painel mostra "modo degradado" e o motor determinístico continua decidindo.
- Ponto: "Governança não depende do provedor de IA."

## 6:15 · Fechamento (30 s)
- `/apresentador`: status dos serviços, modelo, métricas medidas (latências, chamadas, tokens, custo) e limites declarados.
- "Errar para o alerta, com human-in-the-loop absorvendo o falso positivo antes de qualquer punição."

## Se sobrar tempo
- Cenário **Falso positivo**: atenção, caso P3, descarte com justificativa, sem reabertura.
- Cenário **Saudável**: nenhum alerta indevido.

---

# Plano B (API externa ou infraestrutura indisponível)

| Falha | O que acontece | O que fazer |
| --- | --- | --- |
| Anthropic fora do ar / chave inválida | Circuit breaker abre após 3 falhas; análises seguem por regras com `degraded_mode=true` visível | Continuar a demo; usar o painel para mostrar o modo degradado como recurso |
| Orçamento ou limite de chamadas atingido | Guarda de orçamento bloqueia a LLM; regras seguem | Mostrar em `/apresentador` "orçamento restante" e seguir |
| Supabase Realtime instável | Clientes reconectam e refazem a carga (sem duplicar) | Aguardar o chip "reconectando" voltar a "tempo real"; se persistir, recarregar a aba |
| Supabase indisponível | Aplicação não persiste | Apresentar com o roteiro acima e as capturas em `docs/capturas` (00 início, 01 mundo, 02 responsável em Alto, 03 apresentador, 04 moderação, 05 decisão refletida) |
| Sem internet no local | Nada funciona online | Rodar `pnpm dev` localmente apontando para o mesmo projeto Supabase (exige internet) ou apresentar as capturas |

As capturas são regeneradas pelos E2E (`e2e/v2-*.spec.ts`), que percorrem exatamente este roteiro contra a URL pública.
