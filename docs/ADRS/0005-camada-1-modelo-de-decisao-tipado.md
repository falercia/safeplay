# ADR 0005 · Camada 1 de classificação em 100% das janelas

**Status:** em uso no POC desde 10/12/2026 (camada 1 ativa); calibração ainda pendente (ver Condições).

## Contexto
O motor atual (ADR 0002) usa a LLM como única camada de leitura contextual. Para volume real isso não escala: pelo custo medido no POC, LLM em todas as janelas de uma plataforma com 1 milhão de janelas por dia passaria de US$ 2 mil por dia. A Atividade 4 do projeto propôs um funil: regras, classificador leve, LLM sob demanda, humano.

Em 06/10/2026 comparamos o motor atual com um modelo de decisão tipado (JEV, TypeSafe AI) em 46 janelas (`bench/jev/REPORT.md`):

| Medida | Motor atual (regras + Haiku) | JEV |
| --- | --- | --- |
| Latência p50 | 1,7 s | 0,32 s |
| Custo por análise | US$ 0,0022 | US$ 0,00009 |
| Concordância de nível com o motor atual | n/a | 80% igual, 100% dentro de 1 nível |
| Acerto contra o roteiro sintético | 82% | 76% (71% com política simplificada) |
| Estabilidade em 20 repetições | n/a | 0 mudanças de nível |

## Decisão (proposta)
- Camada 1 (JEV ou equivalente) avalia 100% das janelas e devolve probabilidades por sinal.
- A política determinística continua decidindo nível, alerta e escalonamento a partir desses sinais.
- A LLM passa a ser usada só para explicação em alto e crítico e para sugerir termos candidatos ao glossário.
- O provedor fica atrás de um adaptador, como hoje acontece com a LLM.

## Condições para virar "aceita"
1. Calibrar os limiares da política sobre sinais da camada 1 até igualar ou superar os 82% do motor atual no conjunto sintético.
2. Revisar manualmente as 11 janelas em que só o JEV marcou insistência ou isolamento.
3. Conjunto rotulado em PT-BR antes de qualquer afirmação de precisão.

## Implementação no POC (10/12/2026)
- `_shared/risk/jev.ts` (puro: estado anonimizado, perguntas, leitura defensiva, conversão em evidências) e `_shared/deno/jev.ts` (HTTP com timeout de 6 s).
- Sinais com p ≥ 0,70 ainda sem evidência entram na política como fonte `jev` (migration `20261210000100_jev_layer`). Nenhum limiar da política mudou.
- A LLM passa a ser chamada só para explicar alto e crítico (ou pedido do moderador/roteiro). Sem JEV, valem os gatilhos antigos.
- Tela `/bastidores` mostra, por mensagem, o que regras, JEV, política, LLM e escalonamento fizeram, com tempo e custo.
- As condições acima continuam abertas: a integração permite medir no próprio POC, não declara precisão.

## Consequências
- Custo por análise cerca de 24 vezes menor e latência cerca de 5 vezes menor na camada de volume.
- Tendência de escalar mais cedo (alto → crítico em 4 janelas): coerente com "errar para o alerta", mas aumenta carga de revisão; a calibração precisa olhar isso.
- Dependência de um fornecedor em acesso antecipado; o adaptador e o modo degradado por regras mitigam.
