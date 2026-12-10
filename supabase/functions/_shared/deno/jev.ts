/**
 * Cliente HTTP do JEV (TypeSafe System One). Chave só no servidor (JEV_API_KEY, secret da Edge Function).
 * Timeout curto: se o JEV não responder, o motor segue com as regras (modo degradado).
 */
export interface JevConfig {
  apiKey: string;
  model: string;
  url: string;
  timeoutMs: number;
}

export class JevError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export function jevConfigFromEnv(): JevConfig | null {
  const apiKey = Deno.env.get("JEV_API_KEY");
  if (!apiKey) return null;
  return {
    apiKey,
    model: Deno.env.get("JEV_MODEL") ?? "jev-latest",
    url: Deno.env.get("JEV_URL") ?? "https://api.typesafe.ai/v1/systemone",
    timeoutMs: Number(Deno.env.get("JEV_TIMEOUT_MS") ?? 6000),
  };
}

export interface JevCallResult {
  answers: unknown;
  inputTokens: number;
  latencyMs: number;
  model: string;
}

export async function callJev(cfg: JevConfig, state: Record<string, unknown>, questions: Record<string, unknown>, forceFailure = false): Promise<JevCallResult> {
  if (forceFailure) throw new JevError("forced_failure", "falha simulada pelo apresentador");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);
  const t0 = Date.now();
  try {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model, state, questions }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new JevError(`http_${res.status}`, `JEV respondeu ${res.status}`);
    const body = (await res.json()) as { answers?: unknown; usage?: { input_tokens?: number }; model?: string };
    if (!body.answers) throw new JevError("sem_respostas", "resposta do JEV sem answers");
    return { answers: body.answers, inputTokens: Number(body.usage?.input_tokens ?? 0), latencyMs: Date.now() - t0, model: body.model ?? cfg.model };
  } catch (e) {
    if (e instanceof JevError) throw e;
    if (e instanceof DOMException && e.name === "AbortError") throw new JevError("timeout", "JEV não respondeu a tempo");
    throw new JevError("rede", e instanceof Error ? e.message.slice(0, 120) : "falha de rede");
  } finally {
    clearTimeout(timer);
  }
}
