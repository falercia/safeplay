# Estado do projeto · atualizado 2026-12-10

## Pronto e verificado
- Motor de risco, schema/RLS, Edge Functions, front-end: lint, typecheck, build, 20 testes unitários e testes SQL passando.
- Projeto Supabase `ygwfghnwgqrzfwibmnwr` (região us-west-2): 5 migrations aplicadas, 4 Edge Functions publicadas, secrets configurados (PRESENTER_SECRET, ANTHROPIC_API_KEY, modelo claude-haiku-4-5, orçamento US$ 2/dia, 50 chamadas/sala).
- Login anônimo ativo; limite de logins anônimos elevado para 300/hora por IP (padrão 30 derrubava os testes).
- E2E Playwright executados contra o Supabase real, a partir do Mac (5 specs: progressivo em 5 contextos, saudável, falso positivo, degradado, RLS): **todos passando**. Entrega medida: 872 ms (caminho quente), 1,9 s (cold start da função).

## Como retomar
1. Repositório: https://github.com/falercia/safeplay (`git clone`) ou pasta do projeto → `safe-play/`. `pnpm install`; `.env.local` com NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.
2. Rodar local: `pnpm dev` → http://localhost:3000 (Jogar). Códigos: secrets do Supabase (Edge Functions → Secrets).
3. E2E: ver README (três etapas, variáveis `E2E_*`).

## Sessão 2 (2026-09-06)
- Latência da LLM: p50 6,8 s → 4,0 s, sem timeouts (saída enxuta, prefill JSON, max_tokens 600).
- Tela do jogador virou jogo + chat: Arena Nimbus (canvas 2D procedural, RPG cooperativo simulado, não interativo, sem reação ao risco). E2E progressivo passou contra a URL pública com o novo layout. Capturas em docs/capturas/00-jogo-chat*.png.

## Sessão 3 (2026-09-07) · v2 no ar
- Backend v2 (tabela `worlds`, view `world_lobby`, sessão GLOBAL, functions `game-enter`, `world-create`, `world-join`, `role-login`, `demo-control` por mundo) e front-end v2 completos: `/` (Jogar), `/entrar`, `/lobby`, `/mundo/[code]` (jogo com sprites CC0 Kenney + chat), `/moderacao`, `/responsavel`, `/apresentador` (com status dos serviços, modelo, uso/custo, métricas e Plano B). Rotas v1 removidas. Ver docs/REDESIGN-v2.md.
- Migrations 7 e 8 (realtime em `room_members` e `profiles`) aplicadas. Functions `world-create`/`world-join` devolvem o código da sala.
- E2E v2 em três etapas **passando contra a URL pública** a partir do Mac (dois jogadores reais, entrega 1,9 s fria / 0,9 s quente, roteiro progressivo → Alto → caso único → Crítico → decisão humana refletida no responsável). Capturas em `docs/capturas/00–05`.
- Deploy público atualizado (Vercel). Códigos de acesso: secrets do Supabase (GAME_ACCESS_CODE, MODERATOR_CODE, GUARDIAN_CODE, PRESENTER_SECRET).
- Ajustes do mesmo dia (após o primeiro teste com colegas): "Sair do mundo" (function `world-leave`, botões no mundo e no lobby), tela inicial com "Jogar como X" → lobby e "Não sou X"; moderação com bloco "Mundos ativos" (nível/score ao vivo, filtro por mundo, casos de mundos encerrados ocultos); apresentador com "Apagar mundo" e "apagar encerrados" (migration `20260907000900_purge_worlds`); balão do chat sobre o personagem some em 4 s (bug de relógio corrigido). Banco zerado (só a sessão GLOBAL). Function v1 `join-room` removida.
- Motor (rules-2026.09.07-2): memória longitudinal (sinais apontados pela LLM em avaliações anteriores continuam valendo com decaimento; o score nunca cai mais rápido que a meia-hora de meia-vida entre avaliações) e padrões novos ("você tem whatsapp?", comentário sobre aparência). Motivo: em teste real, uma resposta inócua da vítima derrubava o score de ~20 para 8. 23 testes unitários passando.
- Aviso de acolhimento direcionado (migration `20260907001000_risk_focus`): `rooms.risk_focus_profile_id` aponta quem concentra ≥60% do peso dos sinais (hipótese, auditada); o aviso no chat aparece só para os demais membros. Motivo: no teste real, o mesmo aviso aparecia no chat de quem emitia os sinais, denunciando o monitoramento. Confirmado que a contenção em crítico é sempre ação humana (botão "Conter" na moderação), conforme a proposta. 26 testes unitários.
- Repositório GitHub: https://github.com/falercia/safeplay (branch `main`). Deploy na Vercel ainda é manual via CLI; opcional: conectar o repo na Vercel para deploy automático.

## Sessão 4 (2026-09-11)
- Open Graph para compartilhamento (LinkedIn): título "Safe Play · proteção infantil em chats de jogos", descrição, `metadataBase`, cartão Twitter e `app/opengraph-image.png` (1200×630: marca, "Detectar o padrão, não a frase", captura do jogo). Validado na URL pública. Commit `9cf9b9a`.
- Texto de currículo/portfólio gerado com números verificados em 10/09: 25 pessoas distintas como jogadores (48 entradas), 99 análises com LLM (US$ 0,33 no total), 23–26 testes unitários, 3 etapas E2E, ~8,3 mil linhas, 37+ commits.

## Sessão 5 (2026-09-22 a 2026-10-06)
- Atividade 4 do curso (29/09): documento Word de 2 páginas (`Atividade 4/` na pasta do projeto) com a estratégia em funil (regras → classificador leve → LLM sob demanda → humano), vacina de padrões e conta de custo; grupo entregou 3 slides com esse racional.
- Benchmark `bench/jev/`: JEV (TypeSafe) testado no playground (4 janelas) e depois em 46 janelas (13 do banco + 33 do replay offline dos roteiros pelo motor real, `bench/jev/replay.ts`). Relatório em `bench/jev/REPORT.md`.
- Supabase ficou pausado por inatividade (plano gratuito) e foi restaurado pelo Fabio em 06/10.

## Sessão 6 (2026-11-09)
- Diagnóstico: commit `45350ca` estava no GitHub e no Mac, mas **não compilava** (`bench/jev/replay.ts` entrava no typecheck do Next); um deploy de teste pela API da Vercel falhou por isso. Corrigido excluindo `bench` do `tsconfig.json`. Typecheck, lint, 26 testes e build passando.
- Keep-alive do Supabase: `app/api/keepalive/route.ts` + `vercel.json` (cron diário 11:17 UTC), ADR 0006. Supabase segue pausado desde 14/10 (restauração manual no painel).
- Documentação obrigatória criada: `docs/PRODUCT.md`, `ARCHITECTURE.md`, `AI_GOVERNANCE.md`, `DEMO_SCRIPT.md` (substitui `roteiro-apresentacao.md`), `TEST_PLAN.md` e `docs/ADRS/` (0001 a 0006; 0005 é a camada 1 em 100% das janelas, status proposta).
- Token da Vercel do `safeplay.env` expirou (403). O deploy pode ser feito pelo conector da Vercel a partir do GitHub público (`gitSource` `falercia/safeplay`, ref `main`), sem token.
- Curso: Atividade 5 do Projeto de Impacto é "Liderança e IA" (3 a 5 slides, prazo 10/11); a final "Lance sua solução" (8 a 14 slides) vence em 24/11. Slides da Atividade 5 em `Atividade 5/` na pasta do projeto.

## Sessão 7 (2026-12-10) · JEV no app e Bastidores
- JEV integrado como camada 1 em 100% das janelas (ADR 0005, agora "em uso no POC"): `_shared/risk/jev.ts` (puro) e `_shared/deno/jev.ts` (HTTP, timeout 6 s). Sinais ≥ 0,70 ainda sem evidência entram na política como fonte `jev` (migration `20261210000100_jev_layer`). Com JEV ativo, a LLM só explica alto/crítico, reanálise do moderador ou linha marcada. Falha ou sem chave: regras seguem sozinhas.
- `risk_assessments.details` passa a guardar `jev`, `llmCall`, `timing`, `triggerMessageId` e `rulesOnlyScore`. JEV não entra no `usage_ledger`.
- Tela `/bastidores` (código do apresentador): conversa ao vivo + o que regras, JEV, política, LLM e escalonamento fizeram a cada mensagem, com tempo e custo; avançar, reproduzir e resetar o roteiro. Link na Central.
- Plano B: interruptor "Forçar erro no JEV" na Central (`force_jev_failure`).
- Persona A dos roteiros virou "Lia", a mesma do pitch (resolve o pendente Lia x Nico).
- Vídeo curto: `e2e/video/demo-video.spec.ts` grava os Bastidores (RECORD_DEMO=1) e `scripts/montar_video.py` corta para ≤ 90 s.
- Verificado no container: lint, typecheck, 33 testes, build e `deno check` das functions.
- Publicado em 10/12: commit `de8cdb0` na Vercel (produção), migration `20261210000100_jev_layer` aplicada e registrada, secret `JEV_API_KEY` definido, as 8 functions publicadas. Supabase restaurado no painel.
- Verificado em produção (roteiro progressivo completo, 14 falas): JEV `ok` nas 14 análises (33 a 142 ms), LLM chamada 3 vezes (linha marcada do roteiro, Alto, linha final), JEV acrescentou `migracao_canal` antes das regras. Score 0 → 44 (Atenção) → 63 (Alto) → 100 (Crítico).
- Vídeo da demo (1:28): `Safe_Play_entrega_final/Safe_Play_demo_bastidores.mp4`, gravado em produção. Pitch v23 (`Safe_Play_pitch_final_23.html`) com o vídeo embutido no slide 10 (arquivo precisa ficar na mesma pasta do HTML). PDF continua v22.
- Versão narrada (voz pt-BR gerada offline com Piper, legenda = texto narrado, `.srt` ao lado): `Safe_Play_entrega_final/Safe_Play_demo_bastidores_narrado.mp4`, 1:28; o slide 10 da v23 usa esta. Fontes da narração em `scripts/narracao/`.
- Pitch v24 (`Safe_Play_entrega_final/Safe_Play_pitch_final_24.html`) = v23 com o manifesto da v18 (missão, propósito, visão) no slide 15; o vídeo pausa ao sair do slide 10. Publicado com o app em https://safe-play-poc.vercel.app/pitch/index.html (`public/pitch/`, commit `77631dd`).

## Ponto de parada (2026-12-10)
- Pendente de commit no Mac: só `docs/STATUS.md` (esta atualização).
- Token do Supabase novo (acesso completo) no `safeplay.env`; o token restrito gerado antes pode ser apagado no painel.
- Supabase segue no plano gratuito (pausa após ~7 dias sem uso). Decisão do Fabio: transferir para a organização Pro depois da apresentação.
- Mundos de teste das gravações apagados; os das gravações finais (`W-KZQ4`, `W-BYF2`) também.
- Primeira coisa da próxima sessão: perguntar como foi a apresentação e decidir a transferência do Supabase.

## Ponto de parada anterior (2026-11-09)
- Pendente de commit no Mac: `app/api/keepalive/route.ts`, `vercel.json`, `tsconfig.json`, `components/presenter/presenter-center.tsx`, `README.md`, `docs/STATUS.md`, `docs/PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/AI_GOVERNANCE.md`, `docs/DEMO_SCRIPT.md`, `docs/TEST_PLAN.md`, `docs/ADRS/*`, e `git rm docs/roteiro-apresentacao.md`.
- Ações do Fabio: restaurar o Supabase no painel; definir `CRON_SECRET` no projeto da Vercel (valor no `safeplay.env`); gerar token novo da Vercel se quiser deploy pela CLI.
- Depois do push: deploy de produção pela API da Vercel a partir do GitHub (`main`) e conferir `/api/keepalive` e a demo.
- Decisões em aberto: calibração da política sobre sinais do JEV (ADR 0005), amostra manual das 11 janelas insistência/isolamento, "Abrir supervisão" na moderação, pausa protetiva em crítico.
- Deck da proposta atualizado em 09/11 (fora do repo): `Lance sua solucao/Proposta_de_Projeto_de_Impacto_MIT_Safe_Play_v2.pdf` (46 slides). Substituídos 27 (multiagente), 35 (JEV camada 1 x Haiku), 36 (funil com JEV), 39 (escala com custo medido) e 44 (multimodal); novo 40 (radar tecnológico, Módulos 5 e 7); texto corrigido em 30 (edge como alvo futuro), 31 (investimento igual ao 45), 32 (limite da camada 1), 33 (ref. slide 34), 43 (tecnologia) e 45 (SLA crítico no lugar de falso negativo). PNGs dos slides novos em `Lance sua solucao/slides-novos/`; fonte do gerador em `fonte-deck.tar.gz`. Falta o grupo validar e cortar para 8 a 14 slides.
- Pitch final em 29/11 (fora do repo, em `Lance sua solucao/`): `Safe_Play_pitch_final_14.pptx`/`.pdf` (vídeo abre, depois 14 slides: 1, 18, 15, 10, 36, 27, 35, 39, 33, 40, 31, 34, 43 e fechamento novo "Para quem é e o que pedimos") e deck completo v3 `Proposta_Safe_Play_v3_editavel.pptx`/`_completa.pdf`. Refeitos: 31 (roadmap: hoje PoC + JEV, passo 1 vacina de padrões, passo 2 leitura de prints/OCR, depois voz, plataformas e idiomas), 40 (prints antes da voz, câmeras fora) e 44 (sem câmera); 34 e 45 com texto ajustado. `Alteracoes_na_proposta_Safe_Play.pdf` reescrito em linguagem simples. Em 29/11 o app público respondia `DEPLOYMENT_DISABLED` (402) na Vercel e o último deploy de produção ainda era `d6137b0`.
- Pitch Shark Tank de 8 min (29/11, arquivo novo, os outros não mudaram): `Lance sua solucao/Safe_Play_pitch_shark_8min.pptx`/`.pdf`, 13 slides (capa + história da Lia, números, falhas, público, solução, demo com capturas da PoC, prova medida, modelo de negócio, diferencial frente ao Roblox Sentinel, roadmap e pedido, equipe/missão/valores, fechamento), roteiro de fala nas notas (~5 min de fala + 1 min de vídeo). Pendentes do grupo: duração do vídeo, preço por volume, demo ao vivo ou capturas, quem apresenta. Slide 2 do deck v3 refeito com a Polyana como idealizadora. KPIs do slide 34 e textos de 21, 24 e 45 com proposta de correção ainda não aplicada.
- Pitch visual em HTML (30/11, a partir da mentoria da Cris de 29/11): `Safe_Play_entrega_final/Safe_Play_pitch_final_15.html`, 14 slides com notas por apresentador (Rubiana 1 a 4, 12 e 14; Anderson 5 e 13; Fabio 6 a 11), 8 min. Fonte do gerador no container em `deck/html_pitch/` (build.py, assets.py, shots.py). Navegação por setas, F tela cheia, N notas; abre sem erro em pré-visualização protegida e sem JavaScript. PDF ainda não gerado.
- Pendentes do pitch v15: link do YouTube do vídeo completo (QR do slide 14), gravar a demo de 1min30 (slide 7, precisa reativar Vercel e Supabase), aprovar os 5 KPIs do slide 10 e levar a mesma correção ao documento de apoio v3, depois gerar o PDF pelo Chrome.
- Pitch v16 (30/11), substitui a v15 como versão de trabalho: `Safe_Play_entrega_final/Safe_Play_pitch_final_16.html`, 13 slides, 7min15 nas notas. Abre com o caso real da Operação Game Over (Polícia Civil de SP, 30/06/2026, sem nomes) e usa a Lia como fio em todos os slides (chip "A história da Lia"); slides 4 e 6 usam o mesmo gráfico da sequência, antes e com o Safe Play (21 x 63 da PoC). Gerador no container em `deck/html_pitch/build16.py`. Caso Higor descartado: adulto, investigação aberta, sem ligação comprovada.
- Pitch v17 (30/11), versão de trabalho atual: `Safe_Play_entrega_final/Safe_Play_pitch_final_17.html`, 14 slides, 7min55. Abre com os 2 slides enviados pelo grupo ("O recreio agora é online", Anderson; chat animado + pergunta, Rubiana), depois a v16 a partir do caso real; funil (slide 9) com "até 27x mais barato" (US$ 1,1 mi ÷ US$ 41 mil). Gerador: `deck/html_pitch/build17.py` (usa build16 + abertura_2.html).
- Pendentes de decisão: trocar Lia por Nico (nome da persona na PoC, para bater com o vídeo da demo); "desafio" no slide do caso real (tirar ou citar o Portal de Prefeitura no rodapé); link do QR; vídeo da demo; KPIs; PDF.
- Pitch v18 (01/12), versão de trabalho atual, a partir da ata da revisão final de 30/11: `Safe_Play_entrega_final/Safe_Play_pitch_final_18.html`, 16 slides (aprovado pelo grupo), 8min45. Ordem: capa (layout do slide 2 da v3, fotos + Polyana idealizadora, curso, turma Dez/2025, logo MIT PE), pergunta com chat, caso real ("desafio" retirado), problema (novo, cadeia vulnerabilidade/mecanismo/falhas/impactos + necessidade), recreio, Lia, por que ninguém viu, quem age, solução, demo, funil (27x), KPIs, roadmap, impacto com ODS oficiais 3, 4, 9, 16 (central) e 17, manifesto da Cris na íntegra (missão, propósito, visão), encerramento. Notas consolidadas: Rubiana 1 a 4, Anderson 5 a 8, Fabio 9 a 13, Rubiana 14, Anderson 15, Rubiana 16. Gerador: `deck/html_pitch/build18.py` + `cover.py`; ícones ODS em `deck/assets/ods_*.png`.
- Pendentes: Lia x Nico na PoC (vídeo da demo), link do QR, vídeo da demo, PDF, roteiro separado para ensaio (oferecido), título "CTO & Head of Technology" na capa.
- Pitch v19 (01/12), versão de trabalho atual, após o retorno do grupo em áudio: `Safe_Play_entrega_final/Safe_Play_pitch_final_19.html`. Mudou em relação à v18: capa limpa (fundo azul, logo grande, curso, turma Dez/2025, MIT PE no rodapé, sem fotos; o grupo fica só no encerramento) e slide 4 com título explícito "Definição do problema" e o enunciado da v3 ("Agentes maliciosos exploram sistemas de comunicação e interação social em jogos online..."), causas adjacentes, 24,5 mi, 64% e a necessidade. Gerador: `deck/html_pitch/build19.py` (usa build18).
- Pitch v20 (01/12), versão de trabalho atual: igual à v19, com o manifesto como texto corrido (texto da Cris na íntegra, sem rótulos de missão/propósito/visão), a pedido do grupo. `Safe_Play_entrega_final/Safe_Play_pitch_final_20.html`; gerador `deck/html_pitch/build20.py`.
- Pitch v21 (01/12), versão final atual: `Safe_Play_entrega_final/Safe_Play_pitch_final_21.html` e `.pdf` (16 páginas). Igual à v20 com "Projeto de Impacto · Grupo 1" na capa e o vídeo da PoC clicável no slide 10 (https://www.youtube.com/watch?v=wi_LA2TFJPQ&t=10s), também clicável no PDF. Gerador `deck/html_pitch/build21.py` + `pdf.py` (Chrome, 1920x1080).
- Pendentes: QR do vídeo completo do projeto no encerramento (link a definir); Lia x Nico na PoC.
- Pitch v22 (01/12), versão final atual: `Safe_Play_entrega_final/Safe_Play_pitch_final_22.html` e `.pdf`. O link do YouTube (https://www.youtube.com/watch?v=wi_LA2TFJPQ&t=10s) é o vídeo completo do projeto: saiu do slide 10 (que voltou ao espaço reservado para a demo) e virou QR code clicável no slide 16, com youtu.be/wi_LA2TFJPQ escrito. QR conferido por leitura automática. Gerador `deck/html_pitch/build22.py`.
- Pendentes: vídeo da demo de 1min30 no slide 10 (espaço reservado); Lia x Nico na PoC.
- Primeira coisa da próxima sessão: ver o retorno do grupo sobre a v22.

## Ponto de parada anterior (2026-10-06)
- Pendente de commit no Mac: `README.md`, `docs/STATUS.md`, `bench/jev/` (common.py, export.py, run_jev.py, replay.ts, report.py, README.md, .gitignore, REPORT.md, charts/). `bench/jev/data/` fica fora do git.
- Decisões a tomar com o resultado: (1) JEV como camada 1 em 100% das janelas, com nível decidido pela política e LLM só para explicação; (2) a política simplificada sobre sinais do JEV (71%) precisa de calibração antes de substituir a atual; (3) JEV escala mais cedo que o motor (alto → crítico em 4 janelas) e marca `insistencia`/`isolamento` onde o motor não marca: amostrar essas janelas manualmente.
- Próximos passos: ADR da camada 1; atualizar documento da Atividade 4 e diagrama (caixa 3 deixa de ser tracejada); conjunto de teste rotulado em PT-BR continua obrigatório antes de qualquer número de precisão.
- Primeira coisa da próxima sessão: conferir se o commit acima foi feito e alinhar o container (`git fetch … && git reset --hard FETCH_HEAD`); checar se o Supabase não voltou a pausar.
