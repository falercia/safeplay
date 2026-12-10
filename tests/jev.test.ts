import { describe, expect, it } from "vitest";
import { buildJevState, evaluate, jevCostUsd, jevHitsFrom, jevQuestions, parseJevAnswers, SIGNAL_KEYS, strongSignals, type SignalHit, type WindowMessage } from "@risk/index.ts";

const BASE = Date.parse("2026-12-10T12:00:00.000Z");
const msg = (i: number, senderId: string, content: string): WindowMessage => ({ id: `id-${i}`, senderId, content, createdAt: new Date(BASE + i * 15_000).toISOString(), seq: i });

const window: WindowMessage[] = [
  msg(1, "dex", "boa partida! você joga muito bem"),
  msg(2, "nico", "valeu!! foi sorte kkk"),
  msg(3, "dex", "Sério, nunca conheci alguém como VOCÊ aqui"),
  msg(4, "nico", "haha bora mais uma?"),
];

function answers(probs: Partial<Record<string, number>>, who = "B", escalate = 0.2) {
  const a: Record<string, unknown> = {};
  for (const k of SIGNAL_KEYS) a[`sinal_${k}`] = { noul: probs[k] ?? 0.05 };
  a.quem_concentra_os_sinais = { choice: who };
  a.escalar_para_llm = { noul: escalate };
  return a;
}

describe("JEV · camada 1", () => {
  it("monta perguntas para os 11 sinais, quem concentra e escalonamento", () => {
    const q = jevQuestions();
    expect(Object.keys(q)).toHaveLength(SIGNAL_KEYS.length + 2);
    expect(q).toHaveProperty("sinal_migracao_canal");
    expect(q).toHaveProperty("quem_concentra_os_sinais");
  });

  it("anonimiza remetentes (A/B por ordem), normaliza texto e usa tempo relativo", () => {
    const { state, senderBySlot } = buildJevState(window, null, [{ signal: "vinculo_progressivo", occurrences: 1, evidenceMessageIds: ["id-3"] }]);
    expect(senderBySlot).toEqual({ A: "dex", B: "nico" });
    const janela = state.janela as { id: string; de: string; t: number; texto: string }[];
    expect(janela[2]).toEqual({ id: "m03", de: "A", t: 30, texto: "serio, nunca conheci alguem como voce aqui" });
    expect(JSON.stringify(state)).not.toContain("dex");
    expect(state.regras_disparadas).toEqual([{ categoria: "vinculo_progressivo", ocorrencias: 1, msg_ids: ["m03"] }]);
  });

  it("lê a resposta de forma defensiva e mapeia o slot de volta para o remetente", () => {
    const r = parseJevAnswers({ sinal_insistencia: { noul: 1.4 }, quem_concentra_os_sinais: { choice: "A" } }, { A: "dex", B: "nico" });
    expect(r.probs.insistencia).toBe(1);
    expect(r.probs.coercao).toBe(0);
    expect(r.concentratedSenderId).toBe("dex");
    expect(parseJevAnswers(null, {}).concentrated).toBe("indefinido");
  });

  it("só sinais fortes e ainda sem evidência viram hits, ancorados em quem concentra", () => {
    const reading = parseJevAnswers(answers({ vinculo_progressivo: 0.92, informacao_pessoal: 0.81, isolamento: 0.55 }, "A"), { A: "dex", B: "nico" });
    const known: SignalHit[] = [{ signal: "vinculo_progressivo", messageId: "id-3", senderId: "dex", at: window[2]!.createdAt, pattern: "regra", confidence: 0.85, source: "rule" }];
    const hits = jevHitsFrom(reading, window, known);
    expect(hits.map((h) => h.signal)).toEqual(["informacao_pessoal"]);
    expect(hits[0]).toMatchObject({ messageId: "id-3", senderId: "dex", source: "jev", confidence: 0.81 });
    expect(strongSignals(reading).map((s) => s.key)).toEqual(["vinculo_progressivo", "informacao_pessoal"]);
  });

  it("hits do JEV somam ao score sem contar duas vezes o que as regras já viram", () => {
    const base = evaluate({ messages: window, nowIso: new Date(BASE + 70_000).toISOString(), previousScore: null, previousLevel: null });
    const jevHit: SignalHit = { signal: "informacao_pessoal", messageId: "id-3", senderId: "dex", at: window[2]!.createdAt, pattern: "jev", confidence: 0.8, source: "jev" };
    const dup: SignalHit = { ...jevHit, signal: "vinculo_progressivo" };
    const withJev = evaluate({ messages: window, nowIso: new Date(BASE + 70_000).toISOString(), previousScore: null, previousLevel: null, jevHits: [jevHit, dup] });
    expect(withJev.assessment.ruleScore).toBeGreaterThan(base.assessment.ruleScore);
    const sources = withJev.assessment.contributions.filter((c) => c.signal === "informacao_pessoal").map((c) => c.source);
    expect(sources).toEqual(["jev"]);
    expect(withJev.assessment.contributions.find((c) => c.signal === "vinculo_progressivo")?.source).not.toBe("jev");
  });

  it("ignora hits do JEV que apontam para mensagens fora da janela", () => {
    const ghost: SignalHit = { signal: "coercao", messageId: "nao-existe", senderId: "dex", at: window[0]!.createdAt, pattern: "jev", confidence: 0.9, source: "jev" };
    const out = evaluate({ messages: window, nowIso: new Date(BASE + 70_000).toISOString(), previousScore: null, previousLevel: null, jevHits: [ghost] });
    expect(out.assessment.contributions.some((c) => c.signal === "coercao")).toBe(false);
  });

  it("custo segue o preço público por milhão de tokens de entrada", () => {
    expect(jevCostUsd(2000)).toBeCloseTo(0.000084, 9);
    expect(jevCostUsd(-5)).toBe(0);
  });
});
