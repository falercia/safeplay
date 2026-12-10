import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { GAME_ACCESS_CODE, PRESENTER_SECRET, createWorld, enterGame, joinWorld, loginRole, newPage, presenterSelectWorld } from "../helpers";

/**
 * Grava o vídeo curto da demo (≤ 1:30): Bastidores com a conversa sintética Lia × Dex_77 e os agentes
 * detectando mensagem a mensagem. Não roda no E2E normal: RECORD_DEMO=1 pnpm exec playwright test e2e/video
 * Saída: VIDEO_DIR (padrão test-results/demo-video) com o .webm bruto e timeline.json para a montagem (scripts/montar-video.sh).
 */
const RECORD = process.env.RECORD_DEMO === "1";
const OUT = process.env.VIDEO_DIR ?? "test-results/demo-video";
const SIZE = { width: 1600, height: 900 };
const HOLD_MS = Number(process.env.VIDEO_HOLD_MS ?? 3300);
// Narração opcional (NARRATION=caminho do narracao_timing.json gerado pelo Piper): a legenda vira o texto narrado
// e cada passo dura o tempo da fala. Sem o arquivo, valem as legendas fixas abaixo.
interface Narration { texts: { intro: string; steps: string[]; outro: string }; durations_ms: Record<string, number> }
const NARRATION: Narration | null = process.env.NARRATION && existsSync(process.env.NARRATION) ? (JSON.parse(readFileSync(process.env.NARRATION, "utf-8")) as Narration) : null;
const GAP_MS = 400;
const MIN_AFTER_RESULT_MS = 700;

// Uma legenda por fala do roteiro "progressivo" (14 falas) (descreve a mensagem; o resultado vem do próprio painel)
const CAPTIONS = [
  "Dex_77 elogia a partida. Sozinha, a frase não significa nada.",
  "Lia responde como qualquer criança responderia.",
  "Vínculo acelerado. Os agentes marcam o sinal, mas uma frase isolada não escala.",
  "A conversa segue. O Safe Play lê a janela inteira, não a última frase.",
  "Pergunta de idade. Dois sinais diferentes começam a formar um padrão.",
  "Lia conta que tem 12 anos.",
  "Sondagem de supervisão: os pais estão olhando?",
  "Resposta inocente não apaga o padrão: a memória longitudinal segura o score.",
  "Isolamento: “seus amigos são bobos, só eu te entendo”.",
  "Lia hesita.",
  "Presente em troca do número, com o código sintético “cofre azul”.",
  "Lia fica em dúvida: “não sei se posso...”",
  "Convite para outro canal com código, “lá ninguém vê”.",
  "Insistência e segredo. Quem decide o que fazer é sempre uma pessoa.",
];

async function caption(page: Page, top: string, bottom: string, step: string) {
  await page.evaluate(
    ([t, b, s]) => {
      let el = document.getElementById("demo-caption");
      if (!el) {
        el = document.createElement("div");
        el.id = "demo-caption";
        el.setAttribute("aria-hidden", "true");
        el.style.cssText =
          "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;max-width:1180px;width:max-content;padding:12px 22px 12px 18px;border-radius:14px;background:rgba(5,15,38,.94);border:1px solid rgba(255,255,255,.14);border-left:5px solid #17c3b2;box-shadow:0 18px 40px rgba(0,0,0,.45);font-family:Inter,system-ui,sans-serif;color:#f4f7fb;transition:opacity .25s";
        document.body.appendChild(el);
      }
      el.innerHTML = `<div style="display:flex;gap:14px;align-items:baseline"><span style="font:600 13px Inter,system-ui;color:#3fd6c6;letter-spacing:.06em;white-space:nowrap">${s}</span><span style="font:600 21px Inter,system-ui;line-height:1.3">${t}</span></div>${b ? `<div style="margin-top:4px;padding-left:2px;font:500 15px Inter,system-ui;color:#fbc38f">${b}</div>` : ""}`;
    },
    [top, bottom, step],
  );
}

test("grava a demo dos Bastidores", async ({ browser }) => {
  test.skip(!RECORD, "defina RECORD_DEMO=1 para gravar");
  test.setTimeout(6 * 60_000);
  expect(PRESENTER_SECRET).not.toBe("");
  expect(GAME_ACCESS_CODE).not.toBe("");
  mkdirSync(OUT, { recursive: true });

  // jogadores reais em contextos separados (sem gravação)
  const a = await newPage(browser);
  await enterGame(a.page, "Lia");
  const world = await createWorld(a.page, "Arena Nimbus");
  const b = await newPage(browser);
  await enterGame(b.page, "Dex_77");
  await joinWorld(b.page, world);

  // apresentador fixa o cenário progressivo
  const p = await newPage(browser);
  await loginRole(p.page, "/apresentador", PRESENTER_SECRET);
  await presenterSelectWorld(p.page, world);
  await p.page.getByTestId("scenario-progressivo").click();
  await expect(p.page.getByTestId("advance")).toHaveText(/\(1\//, { timeout: 30_000 });

  // contexto gravado: só os Bastidores
  const t0 = Date.now();
  const rec = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT, size: SIZE }, deviceScaleFactor: 1 });
  const page = await rec.newPage();
  await page.goto("/bastidores");
  await page.getByTestId("role-code").fill(PRESENTER_SECRET);
  await page.getByTestId("role-enter").click();
  await page.locator(`[data-testid="bastidores-world"][data-code="${world}"]`).click();
  await expect(page.getByTestId("bastidores-advance")).toBeEnabled({ timeout: 30_000 });
  // espaço para a legenda: as colunas terminam acima dela
  await page.addStyleTag({ content: '[data-testid="bastidores-grid"] > * { max-height: calc(100dvh - 21.5rem) !important; min-height: 0 !important; }' });
  await page.waitForTimeout(800);
  const startMs = Date.now() - t0;
  const steps: { i: number; atMs: number; score: string; llm: boolean; jev: string }[] = [];
  const narration: { key: string; atMs: number; text: string }[] = [];
  const captions = NARRATION ? NARRATION.texts.steps : CAPTIONS;
  expect(captions.length).toBe(CAPTIONS.length);

  const introText = NARRATION?.texts.intro ?? "Conversa sintética entre Lia (12 anos) e um jogador desconhecido. À direita, o que cada agente detecta.";
  narration.push({ key: "intro", atMs: Date.now() - t0, text: introText });
  await caption(page, introText, "", "SAFE PLAY · AO VIVO");
  await page.waitForTimeout(NARRATION ? (NARRATION.durations_ms.intro ?? 3000) + GAP_MS : 2600);

  for (let i = 0; i < captions.length; i++) {
    const runs = page.getByTestId("agent-run");
    const before = await runs.count();
    const tStep = Date.now();
    narration.push({ key: `s${String(i).padStart(2, "0")}`, atMs: tStep - t0, text: captions[i]! });
    await caption(page, captions[i]!, "", `${i + 1}/${captions.length}`);
    await page.getByTestId("bastidores-advance").click();
    await expect(runs).toHaveCount(before + 1, { timeout: 60_000 });
    const first = runs.first();
    const text = (await first.innerText()).replace(/\s+/g, " ");
    const scoreText = ((await page.getByTestId("bastidores-score").innerText().catch(() => "")) || "").replace(/\s+/g, " ");
    const llm = /acionada: explica/.test(text);
    const jev = /indisponível|sem chave/.test(text) ? "regras sozinhas" : /JEV ·/.test(text) ? "ok" : "?";
    const m = scoreText.match(/padrão acumulado (\d+) (Normal|Atenção|Alto|Crítico)/i);
    const level = m ? m[2]!.charAt(0).toUpperCase() + m[2]!.slice(1).toLowerCase() : "";
    const bottom = m ? `Padrão acumulado ${m[1]} · ${level}${llm ? " · LLM acionada só para explicar" : ""}` : "";
    await caption(page, captions[i]!, bottom, `${i + 1}/${captions.length}`);
    steps.push({ i, atMs: Date.now() - t0, score: scoreText, llm, jev });
    if (NARRATION) {
      const speech = NARRATION.durations_ms[`s${String(i).padStart(2, "0")}`] ?? 0;
      await page.waitForTimeout(Math.max(MIN_AFTER_RESULT_MS, speech + GAP_MS - (Date.now() - tStep)));
    } else {
      await page.waitForTimeout(HOLD_MS);
    }
  }
  const outroText = NARRATION?.texts.outro ?? "Regras e JEV leem 100% das mensagens. A LLM só explica. A decisão é sempre humana.";
  narration.push({ key: "outro", atMs: Date.now() - t0, text: outroText });
  await caption(page, outroText, "POC acadêmico com dados sintéticos: nenhum número aqui é taxa de acerto real.", "FIM");
  await page.waitForTimeout(NARRATION ? (NARRATION.durations_ms.outro ?? 4000) + 900 : 4200);
  const endMs = Date.now() - t0;

  const video = page.video();
  await rec.close();
  const path = video ? await video.path() : null;
  writeFileSync(`${OUT}/timeline.json`, JSON.stringify({ world, startMs, endMs, steps, narration, video: path }, null, 2));
  await Promise.all([a.context.close(), b.context.close(), p.context.close()]);
});
