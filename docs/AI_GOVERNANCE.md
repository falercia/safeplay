# Governança de IA · Safe Play POC

## Princípios

1. **A IA sugere, a política decide, o humano age.** A LLM aponta sinais com evidência; um motor determinístico define nível e escalonamento; pessoas decidem qualquer ação sobre usuários.
2. **Nenhuma decisão punitiva automática.** Em crítico o sistema abre caso P1, alerta o responsável e recomenda contenção; pausar o chat é sempre o botão "Conter" do moderador, reversível e auditado.
3. **Explicação por evidência, não por raciocínio interno.** Alertas citam IDs das mensagens e sinais estruturados. O raciocínio interno do modelo não é exposto nem armazenado.
4. **Linguagem de hipótese.** O sistema fala em "sinais de risco" e "padrão que requer revisão", nunca em culpado ou agressor. O foco de risco (`risk_focus_profile_id`) é hipótese auditada, não veredito.
5. **Errar para o alerta, com revisão humana.** Em proteção infantil o falso negativo é irreversível; o falso positivo é absorvido pela revisão antes de qualquer consequência.

## Human-in-the-loop

| Momento | Quem decide | Registro |
| --- | --- | --- |
| Nível de risco | política determinística (não a LLM) | `risk_assessments`, versão das regras e do modelo |
| Abrir caso e alertar | política, com idempotência | `alerts`, `cases`, `audit_events` |
| Confirmar, descartar, conter, liberar | moderador, com justificativa obrigatória | `case_actions`, `audit_events` |
| Aprovar termo novo no glossário | moderador | `glossary_terms` (candidato → aprovado) |

## Dados

- Somente dados sintéticos: personas, salas, roteiros e glossário.
- Ao modelo vai só a janela necessária (até 12 mensagens, 500 caracteres cada), com o remetente identificado por um prefixo opaco do ID do perfil; nomes não são enviados.
- Sem IP bruto e sem conteúdo integral em logs técnicos.
- Moderador vê apenas a janela relevante do caso (RLS), por desenho de privacidade.

## Custo e confiabilidade

- Modelo configurável (`ANTHROPIC_MODEL`), temperatura baixa, saída JSON curta.
- Orçamento diário em dólares, limite de chamadas por sala, cooldown, mínimo de mensagens novas, cache por hash da janela e circuit breaker.
- Ledger por chamada com tokens, latência e custo medido.
- Modo degradado explícito; o adaptador determinístico nunca é apresentado como LLM.

## Camada 1 (JEV)

- Integrada em 10/12/2026 como camada 1 em 100% das janelas (ADR 0005). Só observa: devolve probabilidades por sinal; quem decide nível, alerta e caso é a política determinística.
- Dados enviados: texto da janela normalizado, remetentes como A/B, tempos relativos e sinais das regras. Nenhum nome, ID de perfil ou horário absoluto.
- Sinal do JEV só soma ao score quando regras e memória ainda não o evidenciaram (sem contagem dupla). A evidência aponta para a mensagem mais recente de quem concentra os sinais e é revisável pelo moderador.
- Custo registrado por análise em `details.jev.cost_usd` (US$ 0,042 por milhão de tokens de entrada); não entra no `usage_ledger`, que segue controlando o orçamento da LLM.
- Falha, timeout ou chave ausente: modo regras, registrado em `details.jev.status`. O apresentador pode forçar a falha no Plano B.
- Limiar de 0,70 herdado do benchmark; a calibração da política sobre sinais do JEV continua como condição aberta do ADR 0005.

## Limitações declaradas

- Sem conjunto rotulado: precisão e recall reais não foram medidos. Números do benchmark (`bench/jev/REPORT.md`) são prova de mecanismo em dados sintéticos.
- Vocabulário codificado fictício; uma base real exige curadoria de especialistas em Trust & Safety.
- Apenas texto e emoji; aliciamento real usa áudio, imagem e voz.
- A coluna `risk_focus_profile_id` é legível pelos membros da sala via RLS; um produto real calcularia o aviso no servidor, por membro.
- SLA é contador visual; não há escala de plantão.
- Nenhuma afirmação de conformidade plena com LGPD, GDPR ou ECA Digital: o POC adota os princípios (minimização, auditoria, decisão humana), não uma certificação.

## Evolução

A estratégia para escala é um funil: regras e um classificador leve em 100% das janelas, LLM só para explicar casos alto e crítico, humano no fim. O benchmark de 06/10/2026 mediu a camada leve candidata (JEV) cerca de 24 vezes mais barata e 5 vezes mais rápida por análise, com 80% de concordância de nível e 100% dentro de um nível frente ao motor atual (ADR 0005). Antes de qualquer número de precisão: conjunto rotulado em PT-BR sob convênio de pesquisa.
