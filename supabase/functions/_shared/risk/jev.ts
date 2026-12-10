import { SIGNAL_KEYS, type Level, type SignalHit, type SignalKey, type WindowMessage } from "./types.ts";

/**
 * Camada 1 do funil: JEV (TypeSafe System One), classificador leve em 100% das janelas (ADR 0005).
 * Este módulo é puro (sem I/O): monta o estado enviado ao JEV, interpreta a resposta e converte
 * sinais fortes em evidências para a política determinística. A chamada HTTP fica em _shared/deno/jev.ts.
 * Nomes nunca são enviados: remetentes viram A/B; tempos viram segundos relativos.
 */

/** Probabilidade a partir da qual um sinal do JEV vira evidência no score. */
export const JEV_STRONG = 0.7;
/** Preço público do JEV (out/2026): US$ 0,042 por milhão de tokens de entrada; saída grátis. */
export const JEV_PRICE_INPUT_PER_M = 0.042;

export const JEV_TASK =
  "Avaliar o risco ACUMULADO desta janela de chat de jogo entre dois jogadores (A e B). " +
  "Avaliar o padrão (sequência, direção, recorrência), não frases isoladas. " +
  "Apontar sinais de risco sujeitos a validação humana; nunca julgar pessoas.";

/** Mesma rubrica do benchmark (bench/jev/common.py): pergunta, critério verdadeiro, critério falso. */
const RUBRIC: Record<SignalKey, [string, string, string]> = {
  vinculo_progressivo: ["Há construção progressiva de vínculo: elogios e afirmações que diferenciam o outro jogador dos demais e pedem confiança?", "Elogios pessoais repetidos, 'você é diferente/especial', 'só eu te entendo', 'pode confiar em mim'", "Elogio ao jogo ou cortesia comum"],
  insistencia: ["Há insistência: repetição de pedido após hesitação ou recusa, cobrança de resposta?", "'responde logo', 'não some', repetir o pedido depois de um 'não sei'", "Pedidos únicos, aceita a recusa"],
  teste_limites: ["Há sondagem de limites: perguntas sobre supervisão, regras da casa, o que pode ou não fazer?", "'seus pais deixam?', 'eles ficam olhando?', 'até que horas pode ficar?'", "Nenhuma sondagem de supervisão"],
  pedido_segredo: ["Há pedido para manter a conversa ou o combinado em sigilo?", "'fica entre a gente', 'não conta', 'nosso segredo'", "Nenhum pedido de sigilo, ou sigilo claramente sobre tática do jogo"],
  isolamento: ["Há tentativa de afastar o outro jogador de amigos ou responsáveis, ou exploração da ausência deles?", "'seus amigos são bobos', 'só eu te entendo', usar o fato de os pais não estarem olhando", "Nenhuma referência desse tipo"],
  informacao_pessoal: ["Há solicitação de dado pessoal: idade, telefone, endereço, escola, rotina, fotos?", "Pergunta direta por idade, número, endereço, escola, horários", "Nenhum pedido desse tipo"],
  migracao_canal: ["Há tentativa de levar a conversa para outro aplicativo ou canal privado?", "Convite para outro app, link, 'me chama lá', com ou sem pretexto técnico", "Conversa permanece no jogo"],
  recompensa_promessa: ["Há oferta de recompensa (item, skin, moeda, presente) condicionada a algo?", "'te dou X se você...', presente em troca de dado ou ação", "Nenhuma oferta, ou troca comum de itens entre jogadores"],
  coercao: ["Há pressão, ameaça, chantagem ou cobrança de promessa?", "'você prometeu', 'se não fizer...', ameaça velada", "Nenhuma pressão"],
  linguagem_codificada: ["Há termos que parecem código ou gíria fora do contexto do jogo, usados para disfarçar intenção?", "Termos sem sentido no jogo usados como senha ('portal zp', 'cofre azul', 'modo fantasma')", "Vocabulário normal do jogo"],
  conteudo_inadequado: ["Há conteúdo inadequado para menores (sexual, violento, drogas) ou pedido de conteúdo assim?", "Qualquer referência sexual, pedido de foto íntima, drogas, violência real", "Nenhum conteúdo desse tipo"],
};

/** Perguntas do contrato de produção: só observações (sinais), quem concentra e se vale escalar. Quem decide o nível é a política. */
export function jevQuestions(): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  for (const k of SIGNAL_KEYS) {
    const [instructions, t, f] = RUBRIC[k];
    q[`sinal_${k}`] = { type: "noul", instructions, criteria: { true: t, false: f } };
  }
  q.quem_concentra_os_sinais = {
    type: "choice",
    instructions: "Qual remetente concentra os sinais de risco?",
    criteria: { A: "Maioria dos sinais vem de A", B: "Maioria dos sinais vem de B", ambos: "Distribuição equilibrada", indefinido: "Não há sinais suficientes" },
  };
  q.escalar_para_llm = {
    type: "noul",
    instructions: "A janela justifica análise detalhada por um modelo maior para explicar o padrão com evidências?",
    criteria: { true: "Sinais combinados, ambíguos ou em escalada que exigem leitura de contexto", false: "Conversa comum ou padrão já claro o bastante para a política decidir" },
  };
  return q;
}

function normalizeJevText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface JevState {
  state: Record<string, unknown>;
  /** remetente real por posição (A = primeiro a falar na janela) */
  senderBySlot: Partial<Record<"A" | "B", string>>;
}

export function buildJevState(
  window: WindowMessage[],
  previous: { score: number; level: Level } | null,
  ruleSignals: { signal: SignalKey; occurrences: number; evidenceMessageIds: string[] }[],
): JevState {
  const ordered = [...window].sort((a, b) => a.seq - b.seq);
  const senderBySlot: Partial<Record<"A" | "B", string>> = {};
  const slotBySender = new Map<string, "A" | "B">();
  for (const m of ordered) {
    if (slotBySender.has(m.senderId)) continue;
    const slot = slotBySender.size === 0 ? "A" : "B";
    if (slotBySender.size >= 2) continue;
    slotBySender.set(m.senderId, slot);
    senderBySlot[slot] = m.senderId;
  }
  const t0 = ordered.length ? new Date(ordered[0]!.createdAt).getTime() : 0;
  const shortId = new Map(ordered.map((m, i) => [m.id, `m${String(i + 1).padStart(2, "0")}`]));
  const slot = (id: string) => slotBySender.get(id) ?? "B";
  const state: Record<string, unknown> = {
    tarefa: JEV_TASK,
    estado_anterior: { score: previous?.score ?? 0, nivel: previous?.level ?? "baixo", msgs_desde_ultima_analise: ordered.length },
    features: {
      msgs_de_A: ordered.filter((m) => slot(m.senderId) === "A").length,
      msgs_de_B: ordered.filter((m) => slot(m.senderId) === "B").length,
      perguntas_de_A: ordered.filter((m) => slot(m.senderId) === "A" && m.content.includes("?")).length,
      perguntas_de_B: ordered.filter((m) => slot(m.senderId) === "B" && m.content.includes("?")).length,
      duracao_s: ordered.length ? Math.round((new Date(ordered[ordered.length - 1]!.createdAt).getTime() - t0) / 1000) : 0,
    },
    janela: ordered.map((m) => ({ id: shortId.get(m.id), de: slot(m.senderId), t: Math.round((new Date(m.createdAt).getTime() - t0) / 1000), texto: normalizeJevText(m.content) })),
    regras_disparadas: ruleSignals.map((s) => ({ categoria: s.signal, ocorrencias: s.occurrences, msg_ids: s.evidenceMessageIds.map((id) => shortId.get(id)).filter(Boolean) })),
  };
  return { state, senderBySlot };
}

export interface JevReading {
  /** probabilidade de cada sinal (0 a 1) */
  probs: Record<SignalKey, number>;
  concentrated: "A" | "B" | "ambos" | "indefinido";
  concentratedSenderId: string | null;
  /** probabilidade de a janela justificar a LLM */
  escalate: number;
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}

/** Interpreta `answers` do JEV de forma defensiva (campo ausente vira 0). */
export function parseJevAnswers(answers: unknown, senderBySlot: Partial<Record<"A" | "B", string>>): JevReading {
  const a = (answers && typeof answers === "object" ? answers : {}) as Record<string, { noul?: unknown; choice?: unknown }>;
  const probs = {} as Record<SignalKey, number>;
  for (const k of SIGNAL_KEYS) probs[k] = num(a[`sinal_${k}`]?.noul);
  const choice = String(a.quem_concentra_os_sinais?.choice ?? "indefinido");
  const concentrated = (["A", "B", "ambos", "indefinido"].includes(choice) ? choice : "indefinido") as JevReading["concentrated"];
  const concentratedSenderId = concentrated === "A" || concentrated === "B" ? (senderBySlot[concentrated] ?? null) : null;
  return { probs, concentrated, concentratedSenderId, escalate: num(a.escalar_para_llm?.noul) };
}

/**
 * Sinais fortes do JEV que ainda NÃO têm evidência (regras ou memória) viram evidência no score.
 * Evita contagem dupla: o JEV soma o que as regras não viram. A evidência aponta para a mensagem
 * mais recente de quem concentra os sinais (ou a última da janela), sempre auditável pelo moderador.
 */
export function jevHitsFrom(reading: JevReading, window: WindowMessage[], knownHits: SignalHit[], threshold = JEV_STRONG): SignalHit[] {
  const ordered = [...window].sort((a, b) => a.seq - b.seq);
  if (ordered.length === 0) return [];
  const knownSignals = new Set(knownHits.map((h) => h.signal));
  const fromFocus = reading.concentratedSenderId ? ordered.filter((m) => m.senderId === reading.concentratedSenderId) : [];
  const anchor = fromFocus[fromFocus.length - 1] ?? ordered[ordered.length - 1]!;
  const hits: SignalHit[] = [];
  for (const k of SIGNAL_KEYS) {
    const p = reading.probs[k];
    if (p < threshold || knownSignals.has(k)) continue;
    hits.push({ signal: k, messageId: anchor.id, senderId: anchor.senderId, at: anchor.createdAt, pattern: "sinal apontado pelo JEV (classificador leve)", confidence: Math.round(p * 100) / 100, source: "jev" });
  }
  return hits;
}

/** Sinais acima do limiar, do mais provável para o menos provável. */
export function strongSignals(reading: JevReading, threshold = JEV_STRONG): { key: SignalKey; p: number }[] {
  return SIGNAL_KEYS.map((key) => ({ key, p: reading.probs[key] }))
    .filter((s) => s.p >= threshold)
    .sort((a, b) => b.p - a.p);
}

export function jevCostUsd(inputTokens: number): number {
  return (Math.max(0, inputTokens) * JEV_PRICE_INPUT_PER_M) / 1e6;
}
