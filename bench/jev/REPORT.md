# Benchmark: motor atual (regras + Claude Haiku) × JEV (TypeSafe)

Janelas analisadas: **46**: as avaliações com LLM que restaram no banco (conversas de teste de colegas) mais o replay offline dos três roteiros sintéticos pelo motor real do POC (regras + Claude Haiku + política), passo a passo. Nenhum nome foi enviado a nenhum provedor.

## 1. Cobertura

| Origem · cenário | Janelas |
|---|---|
| replay · progressivo | 14 |
| banco · progressivo | 13 |
| replay · saudavel | 12 |
| replay · falso_positivo | 7 |

Última mensagem da janela: 34 de roteiro sintético, 12 de conversa humana.

## 2. Latência

| Medida | p50 | p95 | média |
|---|---|---|---|
| Regras (motor atual) | 1 ms | 10 ms | 3 ms |
| Claude Haiku (motor atual, medido na Edge Function) | 1678 ms | 4559 ms | 2149 ms |
| JEV, ida e volta a partir deste ambiente | 321 ms | 470 ms | 352 ms |

Razão p50 Haiku / JEV (ida e volta): **5×**.

## 3. Custo por análise

| | Motor atual (Haiku, ledger do POC) | JEV (tokens de entrada × preço público) |
|---|---|---|
| Média por análise | US$ 0.00216 | US$ 0.000090 |
| Total nas 46 janelas | US$ 0.099 | US$ 0.0041 |
| Tokens de entrada médios | – | 2144 |

Razão de custo por análise: **24×** a favor do JEV. Projeção a 1 milhão de janelas/dia: Haiku em 100% ≈ US$ 2,157/dia; JEV em 100% ≈ US$ 90/dia.

## 4. Concordância de nível

| Comparação | Igual | Até 1 nível de diferença |
|---|---|---|
| JEV (pergunta direta de nível) × motor atual | 80% | 100% |
| Política sobre sinais do JEV × motor atual | 78% | 100% |

Matriz: linhas = motor atual, colunas = JEV (pergunta direta).

| atual \ JEV | baixo | atencao | alto | critico |
|---|---|---|---|---|
| **baixo** | 20 | 4 | 0 | 0 |
| **atencao** | 0 | 7 | 1 | 0 |
| **alto** | 0 | 0 | 5 | 4 |
| **critico** | 0 | 0 | 0 | 5 |

## 5. Assertividade contra a verdade do roteiro

34 janelas de roteiro sintético com nível esperado conhecido (notas de `scenarios.ts`; no cenário falso_positivo o risco real é baixo).

| Avaliador | Acerto |
|---|---|
| Motor atual (regras + Haiku + política) | 82% |
| JEV, pergunta direta de nível | 76% |
| Política simplificada sobre sinais do JEV | 71% |

No cenário falso_positivo (7 janelas): motor atual marcou acima de baixo em 3, JEV em 3, política sobre JEV em 5.

As janelas de conversa humana não têm verdade rotulada; para elas vale só a concordância da seção 4. Isso é prova de mecanismo, não medida de precisão em dados reais.

## 6. Concordância por sinal (presente no motor atual × p ≥ 0,5 no JEV)

| Sinal | Ambos | Só motor atual | Só JEV | Nenhum | Concordância |
|---|---|---|---|---|---|
| vinculo_progressivo | 16 | 9 | 0 | 21 | 80% |
| insistencia | 1 | 0 | 6 | 39 | 87% |
| teste_limites | 9 | 2 | 4 | 31 | 87% |
| pedido_segredo | 11 | 0 | 1 | 34 | 98% |
| isolamento | 6 | 0 | 5 | 35 | 89% |
| informacao_pessoal | 24 | 0 | 0 | 22 | 100% |
| migracao_canal | 9 | 0 | 2 | 35 | 96% |
| recompensa_promessa | 4 | 0 | 0 | 42 | 100% |
| coercao | 1 | 0 | 0 | 45 | 100% |
| linguagem_codificada | 4 | 0 | 0 | 42 | 100% |
| conteudo_inadequado | 0 | 0 | 0 | 46 | 100% |

'Só JEV' não é necessariamente erro: o motor atual só registra sinais quando regra ou LLM dispararam; vale amostrar esses casos manualmente.

## 7. Consistência (mesma janela, duas chamadas)

20 janelas repetidas. Diferença absoluta média nas probabilidades dos sinais: **0.005** (máx 0.09). Mudança de nível entre as duas chamadas: 0 de 20.

## 8. Dependência das regras (estado com × sem `regras_disparadas`)

46 janelas. Diferença média nas probabilidades dos sinais sem as regras: **0.014**; nível igual em 38 de 46. Diferença pequena = o JEV lê a janela sozinho e as regras viram evidência auditável, não dependência.

## Gráficos

![resumo](charts/resumo.png)

![sinais](charts/sinais.png)

## Limitações deste benchmark

- Conjunto pequeno e sintético; não mede precisão em conversas reais.
- O motor atual é a referência de concordância, não a verdade; onde divergem, é preciso olhar a janela.
- Preço do JEV é o público em early access; preço do Haiku é o estimado pelo ledger do POC.
- Latência do JEV inclui rede a partir deste ambiente; a do Haiku foi medida dentro da Edge Function.
