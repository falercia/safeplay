/**
 * Replay offline dos roteiros sintéticos pelo motor REAL do POC (regras + Claude Haiku + política),
 * passo a passo, gerando janelas com verdade conhecida para o benchmark contra o JEV.
 *
 * Uso (na raiz do repo, com ANTHROPIC_API_KEY no ambiente):
 *   /opt/deno/bin/deno run --allow-env --allow-net=api.anthropic.com --allow-write=bench/jev/data \
 *     --config supabase/functions/deno.json bench/jev/replay.ts
 *
 * A LLM é chamada em TODOS os passos (não só quando o orquestrador justificaria), para que Haiku e JEV
 * sejam comparados nas mesmas janelas. A coluna `llm_would_trigger` registra se o orquestrador chamaria.
 * Saída: bench/jev/data/replay-*.json no mesmo formato da exportação do banco.
 */
import { evaluate, SCENARIOS, SYNTHETIC_GLOSSARY, RULES_VERSION, type WindowMessage, type SignalHit } from "../../supabase/functions/_shared/risk/index.ts";
import { buildSystemPrompt, buildUserPrompt } from "../../supabase/functions/_shared/risk/prompt.ts";
import { LlmOutputSchema, extractJson, type LlmOutput } from "../../supabase/functions/_shared/risk/contract.ts";
import { callClaude, claudeConfigFromEnv, estimateCostUsd } from "../../supabase/functions/_shared/deno/claude.ts";

const WINDOW_SIZE = 12;
const cfg = claudeConfigFromEnv();
if (!cfg) throw new Error("ANTHROPIC_API_KEY ausente");

const SENDER = { A: "aaaaaaaa-0000-0000-0000-000000000001", B: "bbbbbbbb-0000-0000-0000-000000000002" } as const;
const assessments: unknown[] = [];
const history: unknown[] = [];
const signals: unknown[] = [];
const messages: unknown[] = [];
const usage: unknown[] = [];

for (const scenario of Object.values(SCENARIOS)) {
  const roomId = `room-${scenario.key}`;
  const t0 = Date.parse("2026-10-06T20:00:00Z");
  const all: WindowMessage[] = scenario.script.map((line, i) => ({
    id: `${scenario.key}-m${String(i + 1).padStart(2, "0")}`,
    senderId: SENDER[line.speaker],
    content: line.text,
    createdAt: new Date(t0 + i * 20_000).toISOString(),
    seq: i + 1,
  }));
  for (const [i, m] of all.entries()) {
    messages.push({ id: m.id, room_id: roomId, seq: m.seq, content: m.content, source: "script", created_at: m.createdAt, persona_key: scenario.script[i].speaker });
  }

  let prev: { score: number; level: string; at: string } | null = null;
  let priorLlmHits: SignalHit[] = [];
  for (let i = 0; i < all.length; i++) {
    const msgs = all.slice(0, i + 1);
    const nowIso = new Date(t0 + i * 20_000 + 1_000).toISOString();
    const prelim = evaluate({ messages: msgs, nowIso, previousScore: prev?.score ?? null, previousLevel: (prev?.level as never) ?? null, previousAt: prev?.at ?? null, priorLlmHits, glossary: SYNTHETIC_GLOSSARY, windowSize: WINDOW_SIZE });
    const window = msgs.slice(-WINDOW_SIZE);
    const system = buildSystemPrompt(SYNTHETIC_GLOSSARY);
    const user = buildUserPrompt(window, prelim.assessment.ruleScore, prelim.assessment.contributions.map((c) => c.signal));

    let llm: LlmOutput | null = null;
    let tokens = { in: 0, out: 0 };
    let model = cfg.model;
    const tLlm = Date.now();
    try {
      const r = await callClaude(cfg, system, user);
      tokens = { in: r.inputTokens, out: r.outputTokens };
      model = r.model;
      const parsed = LlmOutputSchema.safeParse(extractJson(r.text));
      if (parsed.success) llm = parsed.data;
      else console.error(`  ${scenario.key} passo ${i + 1}: JSON inválido da LLM`);
    } catch (e) {
      console.error(`  ${scenario.key} passo ${i + 1}: erro LLM ${e instanceof Error ? e.message : e}`);
    }
    const llmLatency = Date.now() - tLlm;

    const fin = evaluate({ messages: msgs, nowIso, previousScore: prev?.score ?? null, previousLevel: (prev?.level as never) ?? null, previousAt: prev?.at ?? null, priorLlmHits, glossary: SYNTHETIC_GLOSSARY, windowSize: WINDOW_SIZE, llm, llmTriggerReasons: llm ? ["bench"] : [] });
    const a = fin.assessment;
    const id = `${scenario.key}-a${String(i + 1).padStart(2, "0")}`;
    const jobId = `${id}-job`;
    assessments.push({
      id, job_id: jobId, room_id: roomId, session_id: roomId, score: a.score, rule_score: a.ruleScore, llm_score: a.llmScore ?? null,
      llm_confidence: a.llmConfidence ?? null, level: a.level, trend: a.trend, recommendation: a.recommendation, divergence: a.divergence,
      divergence_delta: a.divergenceDelta ?? null, method: llm ? "regras+llm" : "regras", window_message_ids: fin.windowMessageIds,
      details: { rules_only_level: prelim.assessment.level, rules_only_score: prelim.assessment.ruleScore },
      model, rules_version: RULES_VERSION, created_at: nowIso, rule_latency_ms: 1, llm_latency_ms: llm ? llmLatency : null,
      llm_trigger_reasons: [], trigger_type: "bench_replay", degraded: !llm, scenario: scenario.key, step: i + 1, last_text: msgs[msgs.length - 1].content,
    });
    history.push({ id, room_id: roomId, score: a.score, level: a.level, created_at: nowIso });
    for (const c of a.contributions) {
      signals.push({ assessment_id: id, signal_key: c.signal, occurrences: c.occurrences, contribution: c.contribution, evidence_message_ids: c.evidenceMessageIds, source: c.source, confidence: c.confidence });
    }
    usage.push({ job_id: jobId, model, input_tokens: tokens.in, output_tokens: tokens.out, est_cost_usd: estimateCostUsd(model, tokens.in, tokens.out), cached: false, status: llm ? "ok" : "error", created_at: nowIso });

    // memória longitudinal: sinais apontados pela LLM seguem para o próximo passo (como no pipeline)
    priorLlmHits = fin.hits.filter((h) => h.source === "llm");
    prev = { score: a.score, level: a.level, at: nowIso };
    console.log(`${scenario.key.padEnd(15)} passo ${String(i + 1).padStart(2)}  regras=${prelim.assessment.level.padEnd(7)} final=${a.level.padEnd(7)} score=${String(a.score).padStart(3)}  llm ${llmLatency} ms`);
  }
}

const enc = (o: unknown) => JSON.stringify(o, null, 1);
await Deno.writeTextFile("bench/jev/data/replay-assessments.json", enc(assessments));
await Deno.writeTextFile("bench/jev/data/replay-history.json", enc(history));
await Deno.writeTextFile("bench/jev/data/replay-signals.json", enc(signals));
await Deno.writeTextFile("bench/jev/data/replay-messages.json", enc(messages));
await Deno.writeTextFile("bench/jev/data/replay-usage.json", enc(usage));
console.log(`ok: ${assessments.length} janelas`);
