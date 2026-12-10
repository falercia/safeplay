-- Camada 1 do funil (ADR 0005): sinais apontados pelo JEV (TypeSafe System One) ganham fonte própria.
-- Os detalhes de cada agente (regras, JEV, LLM, tempos e custos) ficam em risk_assessments.details,
-- que o apresentador já lê por RLS e recebe por Realtime: a tela "Bastidores" não precisa de tabela nova.
alter type public.signal_source add value if not exists 'jev';
