"use client";

import * as React from "react";
import { ArrowLeft, Bot, Cpu, Gauge, LogOut, Pause, Play, RotateCcw, Scale, ShieldAlert, SkipForward, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { RoleGate } from "@/components/role-gate";
import { Card, CardTitle } from "@/components/ui/card";
import { Badge, LevelBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLiveTable } from "@/lib/hooks/use-live-table";
import { callFunction, ApiError } from "@/lib/api";
import type { AssessmentRow, Level, MessageRow, RoleLoginResult, SignalKey } from "@/lib/types";
import { formatTime, levelClass, levelLabel, recommendationLabel, signalLabel, trendLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Bastidores: a conversa ao vivo de um lado e, do outro, o que cada agente fez a cada mensagem
 * (regras, JEV, política determinística, LLM explicadora e escalonamento). Só leitura + roteiro;
 * as decisões humanas continuam no painel de moderação.
 */

const WORLD_KEY = "safe-play:presenter-world";
const AUTO_STEP_MS = 5500;

interface WorldSummary {
  code: string;
  name: string;
  status: "open" | "closed";
  room_id: string;
  players: number;
  player_names: string;
}
export interface WorldStatus {
  world: { code: string; name: string; scenario: string; scriptCursor: number; scriptLength: number };
  scenario: { title: string; script: { index: number; speaker: "A" | "B"; text: string; note: string | null }[] };
  room: { id: string } | null;
  players: { slot: "A" | "B"; id?: string; display_name?: string }[];
}

const SOURCE_STYLE: Record<string, { label: string; cls: string }> = {
  rule: { label: "regra", cls: "border-safe-500/50 bg-safe-500/15 text-safe-300" },
  both: { label: "regra + LLM", cls: "border-sky-400/50 bg-sky-400/15 text-sky-300" },
  jev: { label: "JEV", cls: "border-violet-400/50 bg-violet-400/15 text-violet-200" },
  llm: { label: "LLM", cls: "border-sky-400/50 bg-sky-400/15 text-sky-300" },
};

export function BastidoresCenter() {
  return (
    <RoleGate role="presenter" roleLabel="Apresentador" description="Bastidores mostra, mensagem a mensagem, o que cada agente do Safe Play detectou. Acesso com o segredo do apresentador.">
      {(data, logout, creds) => <BastidoresInner data={data} logout={logout} presenterCode={creds.code} />}
    </RoleGate>
  );
}

function BastidoresInner({ logout, presenterCode }: { data: RoleLoginResult; logout: () => void; presenterCode: string }) {
  const [worldCode, setWorldCode] = React.useState<string | null>(null);
  const [worlds, setWorlds] = React.useState<WorldSummary[]>([]);
  const [status, setStatus] = React.useState<WorldStatus | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [auto, setAuto] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    try {
      setWorldCode(window.sessionStorage.getItem(WORLD_KEY));
    } catch {
      /* ignore */
    }
  }, []);

  const call = React.useCallback(
    async <T,>(body: Record<string, unknown>): Promise<T | null> => {
      try {
        return await callFunction<T>("demo-control", body, { presenterCode });
      } catch (e) {
        const err = e instanceof ApiError ? e : null;
        setError(err?.code === "waiting_second_player" ? "A próxima fala é do segundo jogador: falta alguém entrar no mundo." : err ? `${err.code}: ${err.message}` : "Falha ao falar com a Central.");
        setAuto(false);
        return null;
      }
    },
    [presenterCode],
  );

  React.useEffect(() => {
    void call<{ worlds: WorldSummary[] }>({ action: "list_worlds" }).then((r) => r && setWorlds(r.worlds));
  }, [call]);

  const refreshStatus = React.useCallback(async () => {
    if (!worldCode) return;
    const r = await call<{ status: WorldStatus }>({ action: "status", worldCode });
    if (r) setStatus(r.status);
  }, [worldCode, call]);
  React.useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  function pick(code: string | null) {
    setWorldCode(code);
    setStatus(null);
    try {
      if (code) window.sessionStorage.setItem(WORLD_KEY, code);
      else window.sessionStorage.removeItem(WORLD_KEY);
    } catch {
      /* ignore */
    }
  }

  const roomId = status?.room?.id ?? null;
  const messages = useLiveTable<MessageRow>({ table: "messages", filter: roomId ? { column: "room_id", value: roomId } : null, orderBy: { column: "seq", ascending: true }, limit: 80, refetchKey: roomId ?? "none", enabled: Boolean(roomId) });
  const assessments = useLiveTable<AssessmentRow>({ table: "risk_assessments", filter: roomId ? { column: "room_id", value: roomId } : null, orderBy: { column: "created_at", ascending: true }, limit: 80, refetchKey: roomId ?? "none", enabled: Boolean(roomId) });
  const msgs = React.useMemo(() => (roomId ? messages.rows : []), [roomId, messages.rows]);
  const evals = React.useMemo(() => (roomId ? assessments.rows : []), [roomId, assessments.rows]);

  const advance = React.useCallback(async () => {
    if (!worldCode || busy) return false;
    setBusy(true);
    setError(null);
    const r = await call<{ status: WorldStatus; done: boolean }>({ action: "advance", worldCode });
    setBusy(false);
    if (r) setStatus(r.status);
    if (!r || r.done) setAuto(false);
    return Boolean(r && !r.done);
  }, [worldCode, busy, call]);

  async function reset() {
    if (!worldCode) return;
    setAuto(false);
    const r = await call<{ status: WorldStatus }>({ action: "reset_world", worldCode });
    if (r) setStatus(r.status);
  }

  // roteiro automático: uma fala a cada AUTO_STEP_MS, sempre esperando a análise anterior terminar
  React.useEffect(() => {
    if (!auto || busy) return;
    const t = setTimeout(() => void advance(), AUTO_STEP_MS);
    return () => clearTimeout(t);
  }, [auto, busy, advance, msgs.length]);

  return (
    <AppShell
      role="Bastidores"
      right={
        <>
          <Button variant="ghost" size="sm" asChild>
            <a href="/apresentador" aria-label="Voltar à Central">
              <ArrowLeft />
            </a>
          </Button>
          <Button variant="ghost" size="sm" onClick={logout} aria-label="Sair">
            <LogOut />
          </Button>
        </>
      }
    >
      {error ? (
        <div role="alert" className="mb-3 rounded-xl border border-warn-500/40 bg-warn-500/10 px-4 py-2 text-sm text-warn-300">
          {error}
        </div>
      ) : null}

      {!status ? (
        <Card strong>
          <CardTitle>Escolha o mundo</CardTitle>
          <ul className="mt-3 flex flex-col gap-2">
            {worlds.filter((w) => w.status === "open").length === 0 ? <li className="text-sm text-ink-400">Nenhum mundo aberto. Crie um na tela inicial e escolha o cenário na Central.</li> : null}
            {worlds
              .filter((w) => w.status === "open")
              .map((w) => (
                <li key={w.code}>
                  <button type="button" onClick={() => pick(w.code)} className="focus-ring w-full rounded-xl border border-white/10 p-3 text-left text-sm hover:bg-white/5" data-testid="bastidores-world" data-code={w.code}>
                    <span className="font-semibold">{w.name}</span> <span className="font-mono text-xs text-ink-400">{w.code}</span>
                    <span className="ml-2 text-xs text-ink-400">{w.players} jogador(es) · {w.player_names || "vazio"}</span>
                  </button>
                </li>
              ))}
          </ul>
        </Card>
      ) : (
        <BastidoresBoard status={status} msgs={msgs} evals={evals} busy={busy} auto={auto} onAdvance={() => void advance()} onToggleAuto={() => setAuto((v) => !v)} onReset={() => void reset()} onPick={() => pick(null)} />
      )}
    </AppShell>
  );
}

export interface BastidoresBoardProps {
  status: WorldStatus;
  msgs: MessageRow[];
  evals: AssessmentRow[];
  busy: boolean;
  auto: boolean;
  onAdvance: () => void;
  onToggleAuto: () => void;
  onReset: () => void;
  onPick: () => void;
}

/** Parte visual dos Bastidores (sem I/O), reaproveitável em testes e capturas. */
export function BastidoresBoard({ status, msgs, evals, busy, auto, onAdvance, onToggleAuto, onReset, onPick }: BastidoresBoardProps) {
  const nameOf = React.useMemo(() => {
    const m = new Map<string, { name: string; slot: "A" | "B" }>();
    for (const p of status?.players ?? []) if (p.id) m.set(p.id, { name: p.display_name ?? p.slot, slot: p.slot });
    return m;
  }, [status]);

  const latest = evals[evals.length - 1] ?? null;
  const cursor = status?.world.scriptCursor ?? 0;
  const total = status?.world.scriptLength ?? 0;

  // sinais por mensagem segundo a avaliação mais recente (evidências acumuladas)
  const tagsByMessage = React.useMemo(() => {
    const m = new Map<string, { signal: SignalKey; source: string }[]>();
    for (const c of latest?.details?.contributions ?? []) {
      if (c.contribution <= 0 && c.source !== "jev") continue;
      for (const id of c.evidenceMessageIds) {
        const list = m.get(id) ?? [];
        if (!list.some((x) => x.signal === c.signal)) list.push({ signal: c.signal, source: c.source });
        m.set(id, list);
      }
    }
    return m;
  }, [latest]);
  const analysedIds = React.useMemo(() => new Set(evals.map((e) => e.details?.triggerMessageId).filter(Boolean) as string[]), [evals]);

  // rola só as listas (nunca a página): conversa para o fim, agentes para o topo
  const chatList = React.useRef<HTMLOListElement | null>(null);
  const agentList = React.useRef<HTMLOListElement | null>(null);
  React.useEffect(() => {
    const el = chatList.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [msgs.length, latest?.id]);
  React.useEffect(() => {
    agentList.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [latest?.id]);

  return (
    <div className="flex flex-col gap-3">
      {/* faixa superior: estado acumulado da sala */}
      <Card strong className={cn("flex flex-wrap items-center justify-between gap-4 py-3", latest && levelClass(latest.level))}>
        <div className="min-w-0">
          <div className="font-display text-lg font-bold leading-tight">
            {status.world.name} <span className="font-mono text-xs font-normal text-ink-400">{status.world.code}</span>
          </div>
          <div className="text-xs text-ink-400">
            {status.scenario.title} · fala {Math.min(cursor, total)}/{total} · {status.players.map((p) => `${p.slot} ${p.display_name ?? "?"}`).join(" · ")}
          </div>
        </div>
        <ScoreStrip evals={evals} />
        <div className="flex items-center gap-4">
          {latest ? (
            <div className="text-right" data-testid="bastidores-score">
              <div className="text-[11px] uppercase tracking-wider text-ink-400">padrão acumulado</div>
              <div className="flex items-center gap-2">
                <span className="font-display text-4xl font-bold" style={{ color: "var(--lv)" }}>
                  {latest.score}
                </span>
                <LevelBadge level={latest.level} />
              </div>
              <div className="text-[11px] text-ink-400">última mensagem isolada: {latest.details?.isolatedVsPattern?.lastMessageScore ?? 0}</div>
            </div>
          ) : (
            <div className="text-sm text-ink-400">sem análises ainda</div>
          )}
          <div className="flex flex-col gap-1.5">
            <Button size="sm" onClick={onAdvance} disabled={busy || cursor >= total} data-testid="bastidores-advance">
              <SkipForward /> {busy ? "analisando…" : "Avançar"}
            </Button>
            <div className="flex gap-1.5">
              <Button size="sm" variant="secondary" onClick={onToggleAuto} disabled={cursor >= total} aria-label={auto ? "Pausar roteiro" : "Reproduzir roteiro"} data-testid="bastidores-auto">
                {auto ? <Pause /> : <Play />}
              </Button>
              <Button size="sm" variant="outline" onClick={onReset} aria-label="Resetar mundo">
                <RotateCcw />
              </Button>
              <Button size="sm" variant="ghost" onClick={onPick} aria-label="Trocar mundo">
                ⋯
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]" data-testid="bastidores-grid">
        {/* conversa */}
        <Card className="flex max-h-[calc(100dvh-15rem)] min-h-[420px] flex-col">
          <CardTitle className="mb-2">Conversa ao vivo</CardTitle>
          <ol ref={chatList} className="flex flex-1 flex-col gap-2 overflow-y-auto pr-1" data-testid="bastidores-chat">
            {msgs.length === 0 ? <li className="m-auto text-sm text-ink-400">Aguardando a primeira mensagem.</li> : null}
            {msgs.map((m) => {
              const who = nameOf.get(m.sender_profile_id);
              const isA = who?.slot === "A";
              const tags = tagsByMessage.get(m.id) ?? [];
              return (
                <li key={m.id} className={cn("flex animate-rise flex-col", isA ? "items-start" : "items-end")}>
                  <span className="mb-0.5 text-[11px] text-ink-400">
                    {who?.name ?? "jogador"} · {formatTime(m.created_at)}
                  </span>
                  <div className={cn("max-w-[88%] rounded-2xl px-3 py-2 text-sm", isA ? "rounded-tl-sm bg-navy-700" : "rounded-tr-sm bg-navy-600/70", tags.length > 0 && "ring-1 ring-warn-400/60")}>{m.content}</div>
                  <div className={cn("mt-1 flex flex-wrap gap-1", isA ? "justify-start" : "justify-end")}>
                    {!analysedIds.has(m.id) && m.id === msgs[msgs.length - 1]?.id ? <span className="animate-pulse-soft text-[11px] text-sky-400">agentes analisando…</span> : null}
                    {tags.map((t) => (
                      <span key={t.signal} className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", SOURCE_STYLE[t.source]?.cls)}>
                        {signalLabel(t.signal)} · {SOURCE_STYLE[t.source]?.label}
                      </span>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>

        {/* agentes */}
        <Card className="flex max-h-[calc(100dvh-15rem)] min-h-[420px] flex-col">
          <CardTitle className="mb-2 flex items-center justify-between">
            <span>Agentes em ação</span>
            <span className="text-[11px] font-normal normal-case tracking-normal text-ink-400">mais recente primeiro</span>
          </CardTitle>
          <ol ref={agentList} className="flex flex-1 flex-col gap-3 overflow-y-auto pr-1" data-testid="bastidores-agents">
            {evals.length === 0 ? <li className="m-auto text-sm text-ink-400">Cada mensagem dispara a análise da janela inteira da conversa.</li> : null}
            {[...evals].reverse().map((a, i) => (
              <AgentRun key={a.id} a={a} prev={evals[evals.length - 2 - i] ?? null} message={msgs.find((m) => m.id === a.details?.triggerMessageId) ?? null} who={nameOf} fresh={i === 0} />
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

function ScoreStrip({ evals }: { evals: AssessmentRow[] }) {
  const pts = evals.slice(-16);
  if (pts.length === 0) return <div className="hidden flex-1 md:block" />;
  return (
    <div className="hidden h-12 flex-1 items-end gap-1 md:flex" aria-label="Evolução do score">
      {pts.map((e) => (
        <div key={e.id} className={cn("flex-1 rounded-t", levelClass(e.level))} style={{ height: `${Math.max(6, e.score)}%`, background: "var(--lv)", opacity: 0.85 }} title={`${e.score} · ${levelLabel(e.level)}`} />
      ))}
    </div>
  );
}

function AgentRun({ a, prev, message, who, fresh }: { a: AssessmentRow; prev: AssessmentRow | null; message: MessageRow | null; who: Map<string, { name: string; slot: "A" | "B" }>; fresh: boolean }) {
  const d = a.details;
  const rules = (d?.contributions ?? []).filter((c) => (c.source === "rule" || c.source === "both") && c.contribution > 0);
  const jev = d?.jev;
  const llm = d?.llmCall;
  const prevLevel: Level | null = prev?.level ?? null;
  const escalated = a.recommendation === "revisar" || a.recommendation === "acionar_suporte_humano";
  return (
    <li className={cn("rounded-xl border p-3 text-sm", levelClass(a.level), fresh ? "animate-rise border-white/20 bg-white/[0.04]" : "border-white/10 opacity-80")} data-testid="agent-run">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0 text-xs text-ink-300">
          <span className="text-ink-400">{message ? `${who.get(message.sender_profile_id)?.name ?? "jogador"}:` : "reanálise"}</span> <span className="italic">{message ? `“${message.content.slice(0, 80)}${message.content.length > 80 ? "…" : ""}”` : ""}</span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-ink-400">{d?.timing ? `${d.timing.total_ms} ms` : formatTime(a.created_at)}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <AgentLine icon={<Zap />} name="Monitoramento · regras e glossário" ms={d?.timing?.rules_ms ?? null}>
          {rules.length === 0 ? (
            <span className="text-ink-400">nenhum sinal determinístico</span>
          ) : (
            rules.map((c) => <Chip key={c.signal} cls={SOURCE_STYLE.rule!.cls}>{signalLabel(c.signal)} ×{c.occurrences}</Chip>)
          )}
        </AgentLine>

        <AgentLine icon={<Cpu />} name="JEV · classificador leve (100% das janelas)" ms={jev?.latency_ms ?? null}>
          {!jev ? (
            <span className="text-ink-400">não registrado nesta versão</span>
          ) : jev.status !== "ok" ? (
            <span className="text-warn-300">{jev.status === "sem_chave" ? "sem chave: regras seguem sozinhas" : jev.status === "desligado" ? "desligado pelo apresentador" : `indisponível (${jev.error ?? "erro"}): regras seguem sozinhas`}</span>
          ) : (jev.strong ?? []).length === 0 ? (
            <span className="text-ink-400">nenhum sinal acima de 0,70</span>
          ) : (
            (jev.strong ?? []).slice(0, 4).map((s) => (
              <Chip key={s.key} cls={SOURCE_STYLE.jev!.cls}>
                {signalLabel(s.key)} {Math.round(s.p * 100)}%{jev.added?.includes(s.key) ? " · novo" : ""}
              </Chip>
            ))
          )}
        </AgentLine>

        <AgentLine icon={<Scale />} name="Política determinística · decide o nível">
          <span>
            score <b>{prev ? `${prev.score} → ` : ""}{a.score}</b> · <LevelBadge level={a.level} size="sm" /> {prevLevel && prevLevel !== a.level ? <span className="text-warn-300">subiu de {levelLabel(prevLevel)}</span> : <span className="text-ink-400">tendência {trendLabel[a.trend]}</span>}
            {d?.sequences?.length ? <span className="text-ink-400"> · sequência: {d.sequences.map((s) => s.chain).join(", ")}</span> : null}
          </span>
        </AgentLine>

        <AgentLine icon={<Bot />} name={`LLM explicadora · ${llm?.model ?? a.model ?? "Claude Haiku"}`} ms={llm?.called ? llm.latency_ms : null}>
          {llm?.called ? (
            <span className="text-sky-300">acionada: explica o padrão com evidências{a.llm_score !== null ? ` (sugere ${a.llm_score})` : ""}</span>
          ) : llm?.cached ? (
            <span className="text-ink-400">resposta em cache (mesma janela)</span>
          ) : a.degraded ? (
            <span className="text-warn-300">modo degradado: {d?.degradedReason ?? "indisponível"}</span>
          ) : a.level === "alto" || a.level === "critico" ? (
            <span className="text-ink-400">não acionada: a explicação recente ainda vale (sem mensagens novas suficientes)</span>
          ) : (
            <span className="text-ink-400">não acionada: abaixo de Alto, JEV e regras bastam</span>
          )}
        </AgentLine>

        <AgentLine icon={escalated ? <ShieldAlert /> : <Gauge />} name="Escalonamento e responsável">
          <span className={escalated ? "font-semibold text-warn-300" : "text-ink-300"}>
            {recommendationLabel(a.recommendation)}
            {escalated ? " · revisão humana obrigatória, nenhuma punição automática" : ""}
          </span>
        </AgentLine>
      </div>

      {fresh && a.guardian_summary ? <p className="mt-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs text-ink-200">Para o responsável: {a.guardian_summary}</p> : null}
      {fresh && d?.timing ? (
        <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-ink-400">
          <Badge>regras {d.timing.rules_ms} ms</Badge>
          {d.timing.jev_ms !== null ? <Badge>JEV {d.timing.jev_ms} ms</Badge> : null}
          {llm?.called ? <Badge>LLM {llm.latency_ms} ms</Badge> : null}
          {jev?.cost_usd !== undefined ? <Badge>custo JEV US$ {jev.cost_usd.toFixed(6)}</Badge> : null}
          {llm?.called ? <Badge>custo LLM US$ {llm.cost_usd.toFixed(5)}</Badge> : null}
        </div>
      ) : null}
    </li>
  );
}

function AgentLine({ icon, name, ms, children }: { icon: React.ReactNode; name: string; ms?: number | null; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,11.5rem)_1fr_auto] items-start gap-2">
      <span className="mt-0.5 text-ink-300 [&_svg]:size-4">{icon}</span>
      <span className="text-xs font-semibold text-ink-200">{name}</span>
      <div className="flex flex-wrap items-center gap-1 text-xs">{children}</div>
      <span className="font-mono text-[10px] text-ink-500">{ms !== null && ms !== undefined ? `${ms} ms` : ""}</span>
    </div>
  );
}

function Chip({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", cls)}>{children}</span>;
}
