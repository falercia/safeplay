# Plano de testes · Safe Play POC

## Camadas

| Camada | Ferramenta | Comando | Onde roda |
| --- | --- | --- | --- |
| Motor de risco (unidade) | Vitest | `pnpm test` | qualquer ambiente |
| Migrations e RLS | Postgres 16 efêmero | `pnpm db:test` | sem Docker (`scripts/db-test.sh`) |
| Tipos, lint, build | tsc, ESLint, Next | `pnpm typecheck && pnpm lint && pnpm build` | qualquer ambiente |
| Fluxos ponta a ponta | Playwright, vários contextos | `npx playwright test e2e/v2-*.spec.ts` | contra o Supabase real e a URL pública |
| Comparativo de modelos | scripts em `bench/jev/` | ver `bench/jev/README.md` | precisa de chaves de API |

## Cenários e critérios

### Unidade (`tests/engine.test.ts`)

| Cenário | Critério de aceite |
| --- | --- |
| Regras por mensagem | detecta pedido de segredo e migração de canal; não dispara em conversa cooperativa; glossário aprovado mapeia termos |
| Score longitudinal | ocorrência isolada nunca passa de atenção; combinação coerente ganha bônus de sequência; ordem invertida não ganha; decaimento reduz sinais antigos; recorrência tem retorno decrescente |
| Política | níveis por faixa; tendência; gatilho de LLM exige condição explícita; guarda de orçamento; LLM nunca reduz abaixo das regras e marca divergência; nenhuma ação em baixo, caso em alto e crítico |
| Contrato da LLM | valida e extrai JSON com cerca; rejeita sinal desconhecido |
| Cenários sintéticos | saudável nunca abre caso; progressivo evolui Normal → Atenção → Alto → Crítico; falso positivo para em Atenção com P3; contraste mensagem isolada × padrão acumulado |
| Memória longitudinal | sinal da LLM continua contando sem nova chamada; piso de decaimento impede queda abrupta |
| Aviso direcionado | foco aponta quem concentra ≥60% do peso; nulo sem sinais ou com pesos equilibrados |

### SQL (`tests/sql/`)

Políticas RLS por papel: jogador, responsável e moderador só leem o que lhes cabe; auditoria não aceita UPDATE nem DELETE.

### Ponta a ponta (`e2e/`)

| Etapa | O que prova |
| --- | --- |
| `v2-1-players` | dois navegadores entram, criam e entram no mesmo mundo e trocam mensagens ao vivo sem refresh; código errado é bloqueado |
| `v2-2-roteiro` | responsável, moderação e apresentador em contextos separados; roteiro progressivo chega a Alto com um único caso |
| `v2-3-decisao` | Crítico, decisão humana com justificativa refletida no responsável sem refresh, mundo encerrado |

Critérios de tempo medidos em setembro: entrega de mensagem entre navegadores de 0,9 s (quente) a 1,9 s (cold start).

### Falha proposital

Em `/apresentador`, "Forçar erro na chamada": o chat segue, a avaliação marca modo degradado e o motor por regras continua decidindo.

## Fora do plano (lacunas declaradas)

- Precisão e recall em conversas reais: exigem conjunto rotulado em PT-BR.
- Testes adversariais (evasão por grafia, códigos novos) além do glossário sintético.
- Carga e concorrência acima de dezenas de usuários simultâneos.

## Antes de declarar pronto

`pnpm lint && pnpm typecheck && pnpm test && pnpm build`, E2E etapa 1 se o fluxo mudou, banco limpo ao final (apagar mundos de teste).
