# Produto · Safe Play

## Tese

Aliciamento e assédio em chats de jogos raramente aparecem em uma frase. Aparecem em um padrão que se constrói ao longo do tempo: aproximação, elogios, pedido de segredo, isolamento, tentativa de levar a conversa para outra plataforma. A moderação atual é majoritariamente reativa, baseada em denúncia tardia e em eventos isolados. O Safe Play detecta o **padrão acumulado**, não a frase, e o transforma em risco explicável e acionável, com decisão humana antes de qualquer consequência.

> conversa real → padrão acumulado → risco explicável → alerta parental → revisão humana → auditoria

## Contexto

- Desde 17/03/2026 está em vigor o ECA Digital (Lei 15.211/2025), que impõe às plataformas, incluindo jogos, o dever de prevenir e mitigar exploração sexual, violência e assédio contra crianças e adolescentes, com fiscalização da ANPD.
- A proposta do grupo (`Proposta de Projeto de Impacto MIT Safe Play.pdf`) define visão, stakeholders, KPIs e fases (POC, MVP, escala). Este repositório implementa a Fase 1, o POC de governança.

## Usuários e o que cada um recebe

| Usuário | Necessidade | O que o POC entrega |
| --- | --- | --- |
| Criança ou adolescente (jogador) | jogar sem ser exposto, sem sentir vigilância | chat normal; aviso de acolhimento só para quem não concentra os sinais |
| Responsável | saber quando algo merece atenção, em linguagem simples | painel com nível, resumo leigo, recomendação prática e evidências mínimas |
| Moderador (Trust & Safety) | priorizar, ver contexto, decidir com justificativa | fila com prioridade e SLA, janela relevante, sinais com evidência, ações humanas auditadas |
| Plataforma de jogos | cumprir o dever de prevenção sem quebrar a experiência | motor desacoplado do jogo, custo controlado, modo degradado, trilha de auditoria |
| Apresentador (demo) | conduzir a demonstração | central com mundos, roteiro sintético, status, métricas e custo medido |

## Escopo do POC

- Chat em tempo real entre pessoas reais, com presença e indicador de digitação.
- Motor híbrido: regras em toda mensagem, LLM só quando o orquestrador justifica, política determinística decide nível e escalonamento.
- Score 0 a 100, níveis baixo, atenção, alto e crítico, tendência, sinais com IDs de mensagem.
- Painéis do responsável, da moderação e do apresentador; trilha de auditoria; modo degradado.
- Roteiros sintéticos (progressivo, saudável, falso positivo) e benchmark de modelos em `bench/jev/`.

## Fora de escopo (declarado)

- Dados reais, conteúdo sexual explícito ou material de abuso real. Tudo é sintético.
- Contato com autoridades, pais reais ou serviços externos.
- Decisão punitiva automática. Contenção é sempre ação humana.
- Áudio, imagem e voz. O POC lê texto e emoji.
- Análise no dispositivo. A análise roda no servidor (Edge Function).
- Afirmações de precisão, recall ou eficácia real. Não há conjunto rotulado; as metas da proposta (>80% de detecção, >90% de precisão, <60 min em crítico, 100% auditável) são metas futuras.

## Próximas fases (da proposta)

- **MVP:** integração com uma plataforma parceira, camada 1 de classificação para todo o volume (ADR 0005), conjunto rotulado em PT-BR sob convênio, critérios de moderação e encaminhamento definidos com apoio jurídico.
- **Escala:** SDK/API para estúdios e plataformas, operação multi-idioma, relatórios de transparência.
