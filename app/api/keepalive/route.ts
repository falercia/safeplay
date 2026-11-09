import { NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";

/**
 * Keep-alive do Supabase (plano gratuito pausa o projeto após cerca de 7 dias sem atividade).
 * Chamado uma vez por dia pelo cron da Vercel (vercel.json). Abre uma sessão anônima e faz uma
 * leitura mínima em `world_lobby`, o que gera atividade real em Auth e no Postgres.
 * Não reativa um projeto já pausado: nesse caso a restauração é manual, no painel do Supabase.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TIMEOUT_MS = 10_000;

async function call(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const env = getPublicEnv();
  if (!env) {
    return NextResponse.json({ ok: false, error: "supabase_not_configured" }, { status: 500 });
  }

  const base = env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
  const apikey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const started = Date.now();

  try {
    const auth = await call(`${base}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!auth.ok) {
      return NextResponse.json({ ok: false, step: "auth", status: auth.status, ms: Date.now() - started }, { status: 502 });
    }
    const session = (await auth.json()) as { access_token?: string };
    if (!session.access_token) {
      return NextResponse.json({ ok: false, step: "auth", error: "no_token", ms: Date.now() - started }, { status: 502 });
    }

    const read = await call(`${base}/rest/v1/world_lobby?select=code&limit=1`, {
      headers: { apikey, Authorization: `Bearer ${session.access_token}` },
    });
    return NextResponse.json(
      { ok: read.ok, step: "read", status: read.status, ms: Date.now() - started },
      { status: read.ok ? 200 : 502 },
    );
  } catch (error) {
    const reason = error instanceof Error && error.name === "AbortError" ? "timeout" : "network";
    return NextResponse.json({ ok: false, error: reason, ms: Date.now() - started }, { status: 504 });
  }
}
