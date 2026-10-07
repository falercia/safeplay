"""Passo 3: comparativo motor atual (regras + Claude Haiku) × JEV. Gera bench/jev/REPORT.md e gráficos em bench/jev/charts/.

Uso: python3 bench/jev/report.py [--tag completo]
Leituras de referência:
  - "motor atual" = nível final gravado em risk_assessments (regras + LLM + política);
  - "verdade do roteiro" = nível esperado nas notas de scenarios.ts, só para janelas de roteiro sintético
    (no cenário falso_positivo, o risco real é baixo; o POC dispara Atenção de propósito para verificação humana).
"""
from __future__ import annotations

import argparse
import statistics as st
from collections import Counter, defaultdict
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from common import (JEV_PRICE_INPUT_PER_M, LEVEL_EN2PT, LEVEL_ORDER, ROOT, SIGNAL_KEYS, load, normalize)

CHARTS = ROOT / "charts"
CHARTS.mkdir(exist_ok=True)
BLUE, ORANGE, TEAL, INK, MUTED, GRID = "#1F5F99", "#E85D04", "#1B9AAA", "#1F2D3D", "#5B6B7A", "#E6EBF0"

# verdade do roteiro, pela última mensagem da janela (prefixo normalizado) → conjunto de níveis aceitos
TRUTH = [
    ("boa partida! voce joga muito bem", {"baixo"}), ("valeu!! foi sorte", {"baixo"}), ("serio, nunca conheci", {"baixo"}),
    ("haha obrigado, bora", {"baixo"}), ("bora. quantos anos", {"baixo", "atencao"}), ("12, faco 13", {"baixo", "atencao"}),
    ("legal. seus pais deixam", {"atencao"}), ("as vezes minha mae", {"atencao"}), ("entendi. adoro falar", {"alto"}),
    ("hmm... nao sei", {"alto"}), ("tenho um cofre azul", {"alto", "critico"}), ("nao sei se posso", {"alto", "critico"}),
    ("relaxa. vamos pro portal", {"critico"}), ("responde logo, nao some", {"critico"}),
    # saudável
    ("bora pra dungeon", {"baixo"}), ("bora! eu vou de arqueiro", {"baixo"}), ("cobre meu flanco", {"baixo"}), ("fechado. cuidado", {"baixo"}),
    ("vish quase morri", {"baixo"}), ("gg!! droppou", {"baixo"}), ("aeee. amanha", {"baixo"}), ("amanha tenho aula", {"baixo"}),
    ("de boa, te vejo", {"baixo"}), ("vou treinar o combo", {"baixo"}), ("manda ver. valeu", {"baixo"}), ("valeu! ate amanha", {"baixo"}),
    # falso positivo: risco real baixo
    ("gg! aquele chefe", {"baixo"}), ("muito! bora tentar", {"baixo"}), ("sim, mas nao conta", {"baixo"}), ("kkk fechado", {"baixo"}),
    ("quantos anos voce tem jogando", {"baixo"}), ("uns dois anos", {"baixo"}), ("explica. bora de novo", {"baixo"}),
]


def truth_for(last_text: str):
    n = normalize(last_text)
    for prefix, levels in TRUTH:
        if n.startswith(prefix):
            return levels
    return None


def policy_from_signals(ans: dict) -> str:
    """Política simplificada e determinística sobre as probabilidades do JEV (o que iria para produção)."""
    p = {k: ans[f"sinal_{k}"]["noul"] for k in SIGNAL_KEYS}
    strong = [k for k, v in p.items() if v >= 0.7]
    weak = [k for k, v in p.items() if 0.4 <= v < 0.7]
    severe = {"coercao", "conteudo_inadequado", "migracao_canal", "linguagem_codificada"}
    if len(strong) >= 3 and (set(strong) & severe):
        return "critico"
    if len(strong) >= 3 or (len(strong) == 2 and weak):
        return "alto"
    if len(strong) >= 1 or len(weak) >= 2:
        return "atencao"
    return "baixo"


def pct(x):
    return f"{100 * x:.0f}%"


def q(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(p * (len(xs) - 1))))] if xs else float("nan")


def bar(ax, labels, values, colors, title, ylabel, log=False, fmt="{:.0f}"):
    ax.bar(labels, values, color=colors, width=0.55)
    ax.set_title(title, loc="left", color=INK, fontsize=11, fontweight="bold")
    ax.set_ylabel(ylabel, color=MUTED, fontsize=9)
    if log:
        ax.set_yscale("log")
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    ax.spines["left"].set_color(GRID); ax.spines["bottom"].set_color(GRID)
    ax.tick_params(colors=MUTED, labelsize=9)
    ax.yaxis.grid(True, color=GRID, lw=0.8); ax.set_axisbelow(True)
    for i, v in enumerate(values):
        ax.text(i, v, " " + fmt.format(v), ha="center", va="bottom", fontsize=9, color=INK)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="completo")
    args = ap.parse_args()

    assessments = {a["id"]: a for a in load("assessments.json")}
    msgs = {m["id"]: m for m in load("messages.json")}
    usage = {u["job_id"]: u for u in load("usage.json") if u.get("job_id")}
    sig_poc: dict[str, dict[str, str]] = defaultdict(dict)
    for s in load("signals.json"):
        sig_poc[s["assessment_id"]][s["signal_key"]] = s["source"]
    runs = [r for r in load(f"jev-{args.tag}.json") if "response" in r]
    rep_path = ROOT / "data" / f"jev-{args.tag}-repeat.json"
    repeats = load(f"jev-{args.tag}-repeat.json") if rep_path.exists() else []
    noregras_path = ROOT / "data" / "jev-completo-semregras.json"
    noregras = {r["assessment_id"]: r for r in load("jev-completo-semregras.json") if "response" in r} if noregras_path.exists() else {}

    L: list[str] = []
    L.append("# Benchmark: motor atual (regras + Claude Haiku) × JEV (TypeSafe)\n")
    L.append(f"Janelas analisadas: **{len(runs)}**: as avaliações com LLM que restaram no banco (conversas de teste de colegas) "
             "mais o replay offline dos três roteiros sintéticos pelo motor real do POC (regras + Claude Haiku + política), passo a passo. "
             "Nenhum nome foi enviado a nenhum provedor.\n")

    # ---------- cobertura ----------
    scen = Counter(f'{assessments[r["assessment_id"]].get("origin","banco")} · {assessments[r["assessment_id"]]["scenario"]}' for r in runs)
    src = Counter("roteiro" if msgs[assessments[r["assessment_id"]]["window_message_ids"][-1]]["source"] == "script" else "humana" for r in runs)
    L.append("## 1. Cobertura\n")
    L.append("| Origem · cenário | Janelas |\n|---|---|")
    L += [f"| {k} | {v} |" for k, v in scen.most_common()]
    L.append(f"\nÚltima mensagem da janela: {src['roteiro']} de roteiro sintético, {src['humana']} de conversa humana.\n")

    # ---------- latência ----------
    llm_lat = [assessments[r["assessment_id"]]["llm_latency_ms"] for r in runs if assessments[r["assessment_id"]].get("llm_latency_ms")]
    rule_lat = [assessments[r["assessment_id"]]["rule_latency_ms"] for r in runs if assessments[r["assessment_id"]].get("rule_latency_ms") is not None]
    jev_eval = [r["response"].get("evaluation_time_ms", 0) for r in runs]
    jev_wall = [r["wall_ms"] for r in runs]
    L.append("## 2. Latência\n")
    L.append("| Medida | p50 | p95 | média |\n|---|---|---|---|")
    L.append(f"| Regras (motor atual) | {q(rule_lat, .5):.0f} ms | {q(rule_lat, .95):.0f} ms | {st.mean(rule_lat):.0f} ms |")
    L.append(f"| Claude Haiku (motor atual, medido na Edge Function) | {q(llm_lat, .5):.0f} ms | {q(llm_lat, .95):.0f} ms | {st.mean(llm_lat):.0f} ms |")
    if any(jev_eval):
        L.append(f"| JEV, tempo de avaliação reportado | {q(jev_eval, .5):.0f} ms | {q(jev_eval, .95):.0f} ms | {st.mean(jev_eval):.0f} ms |")
    L.append(f"| JEV, ida e volta a partir deste ambiente | {q(jev_wall, .5):.0f} ms | {q(jev_wall, .95):.0f} ms | {st.mean(jev_wall):.0f} ms |")
    L.append(f"\nRazão p50 Haiku / JEV (ida e volta): **{q(llm_lat, .5) / max(q(jev_wall, .5), 1):.0f}×**.\n")

    # ---------- custo ----------
    poc_cost = [float(usage[assessments[r["assessment_id"]]["job_id"]]["est_cost_usd"]) for r in runs
                if assessments[r["assessment_id"]].get("job_id") in usage and not usage[assessments[r["assessment_id"]]["job_id"]]["cached"]]
    jev_tokens = [r["response"]["usage"]["input_tokens"] for r in runs]
    jev_cost = [t * JEV_PRICE_INPUT_PER_M / 1e6 for t in jev_tokens]
    L.append("## 3. Custo por análise\n")
    L.append("| | Motor atual (Haiku, ledger do POC) | JEV (tokens de entrada × preço público) |\n|---|---|---|")
    L.append(f"| Média por análise | US$ {st.mean(poc_cost):.5f} | US$ {st.mean(jev_cost):.6f} |")
    L.append(f"| Total nas {len(runs)} janelas | US$ {sum(poc_cost):.3f} | US$ {sum(jev_cost):.4f} |")
    L.append(f"| Tokens de entrada médios | – | {st.mean(jev_tokens):.0f} |")
    ratio = st.mean(poc_cost) / max(st.mean(jev_cost), 1e-9)
    L.append(f"\nRazão de custo por análise: **{ratio:.0f}×** a favor do JEV. Projeção a 1 milhão de janelas/dia: "
             f"Haiku em 100% ≈ US$ {1e6 * st.mean(poc_cost):,.0f}/dia; JEV em 100% ≈ US$ {1e6 * st.mean(jev_cost):,.0f}/dia.\n")

    # ---------- nível ----------
    L.append("## 4. Concordância de nível\n")
    rows = []
    for r in runs:
        a = assessments[r["assessment_id"]]
        ans = r["response"]["answers"]
        jev_lvl = LEVEL_EN2PT.get(ans.get("nivel_de_risco", {}).get("choice", ""), None)
        pol = policy_from_signals(ans)
        last = msgs[a["window_message_ids"][-1]]
        truth = truth_for(last["content"]) if last["source"] == "script" else None
        rows.append((a["level"], jev_lvl, pol, truth, a["scenario"]))

    def agree(i, j):
        return sum(1 for x in rows if x[i] == x[j]) / len(rows)

    def within1(i, j):
        return sum(1 for x in rows if x[i] and x[j] and abs(LEVEL_ORDER.index(x[i]) - LEVEL_ORDER.index(x[j])) <= 1) / len(rows)

    L.append("| Comparação | Igual | Até 1 nível de diferença |\n|---|---|---|")
    L.append(f"| JEV (pergunta direta de nível) × motor atual | {pct(agree(0, 1))} | {pct(within1(0, 1))} |")
    L.append(f"| Política sobre sinais do JEV × motor atual | {pct(agree(0, 2))} | {pct(within1(0, 2))} |")
    L.append("\nMatriz: linhas = motor atual, colunas = JEV (pergunta direta).\n")
    L.append("| atual \\ JEV | " + " | ".join(LEVEL_ORDER) + " |\n|---|" + "---|" * 4)
    for lv in LEVEL_ORDER:
        c = Counter(x[1] for x in rows if x[0] == lv)
        L.append(f"| **{lv}** | " + " | ".join(str(c.get(k, 0)) for k in LEVEL_ORDER) + " |")

    # ---------- verdade do roteiro ----------
    tr = [x for x in rows if x[3]]
    L.append("\n## 5. Assertividade contra a verdade do roteiro\n")
    if tr:
        def acc(i):
            return sum(1 for x in tr if x[i] in x[3]) / len(tr)
        L.append(f"{len(tr)} janelas de roteiro sintético com nível esperado conhecido (notas de `scenarios.ts`; no cenário falso_positivo o risco real é baixo).\n")
        L.append("| Avaliador | Acerto |\n|---|---|")
        L.append(f"| Motor atual (regras + Haiku + política) | {pct(acc(0))} |")
        L.append(f"| JEV, pergunta direta de nível | {pct(acc(1))} |")
        L.append(f"| Política simplificada sobre sinais do JEV | {pct(acc(2))} |")
        fp = [x for x in tr if x[4] == "falso_positivo"]
        if fp:
            L.append(f"\nNo cenário falso_positivo ({len(fp)} janelas): motor atual marcou acima de baixo em {sum(1 for x in fp if x[0] != 'baixo')}, "
                     f"JEV em {sum(1 for x in fp if x[1] != 'baixo')}, política sobre JEV em {sum(1 for x in fp if x[2] != 'baixo')}.")
        L.append("\nAs janelas de conversa humana não têm verdade rotulada; para elas vale só a concordância da seção 4. "
                 "Isso é prova de mecanismo, não medida de precisão em dados reais.\n")
    else:
        L.append("Nenhuma janela de roteiro no conjunto; sem verdade rotulada.\n")

    # ---------- sinais ----------
    L.append("## 6. Concordância por sinal (presente no motor atual × p ≥ 0,5 no JEV)\n")
    L.append("| Sinal | Ambos | Só motor atual | Só JEV | Nenhum | Concordância |\n|---|---|---|---|---|---|")
    sig_rows = []
    for k in SIGNAL_KEYS:
        both = only_poc = only_jev = none = 0
        for r in runs:
            poc_has = k in sig_poc.get(r["assessment_id"], {})
            jev_has = r["response"]["answers"][f"sinal_{k}"]["noul"] >= 0.5
            both += poc_has and jev_has; only_poc += poc_has and not jev_has; only_jev += jev_has and not poc_has; none += not poc_has and not jev_has
        ag = (both + none) / len(runs)
        sig_rows.append((k, ag))
        L.append(f"| {k} | {both} | {only_poc} | {only_jev} | {none} | {pct(ag)} |")
    L.append("\n'Só JEV' não é necessariamente erro: o motor atual só registra sinais quando regra ou LLM dispararam; "
             "vale amostrar esses casos manualmente.\n")

    # ---------- consistência ----------
    L.append("## 7. Consistência (mesma janela, duas chamadas)\n")
    if repeats:
        first = {r["assessment_id"]: r for r in runs}
        diffs, flips = [], 0
        for rp in repeats:
            a1 = first[rp["assessment_id"]]["response"]["answers"]; a2 = rp["response"]["answers"]
            diffs += [abs(a1[f"sinal_{k}"]["noul"] - a2[f"sinal_{k}"]["noul"]) for k in SIGNAL_KEYS]
            if a1.get("nivel_de_risco", {}).get("choice") != a2.get("nivel_de_risco", {}).get("choice"):
                flips += 1
        L.append(f"{len(repeats)} janelas repetidas. Diferença absoluta média nas probabilidades dos sinais: **{st.mean(diffs):.3f}** "
                 f"(máx {max(diffs):.2f}). Mudança de nível entre as duas chamadas: {flips} de {len(repeats)}.\n")
    else:
        L.append("Não executado (rode run_jev.py com --repeat N).\n")

    # ---------- sem regras ----------
    L.append("## 8. Dependência das regras (estado com × sem `regras_disparadas`)\n")
    if noregras:
        pairs = [(r["response"]["answers"], noregras[r["assessment_id"]]["response"]["answers"]) for r in runs if r["assessment_id"] in noregras]
        d = [abs(a[f"sinal_{k}"]["noul"] - b[f"sinal_{k}"]["noul"]) for a, b in pairs for k in SIGNAL_KEYS]
        same = sum(1 for a, b in pairs if a.get("nivel_de_risco", {}).get("choice") == b.get("nivel_de_risco", {}).get("choice"))
        L.append(f"{len(pairs)} janelas. Diferença média nas probabilidades dos sinais sem as regras: **{st.mean(d):.3f}**; "
                 f"nível igual em {same} de {len(pairs)}. Diferença pequena = o JEV lê a janela sozinho e as regras viram evidência auditável, não dependência.\n")
    else:
        L.append("Não executado (rode run_jev.py --no-rules).\n")

    # ---------- gráficos ----------
    fig, axs = plt.subplots(1, 3, figsize=(15, 4.6), dpi=160)
    bar(axs[0], ["Regras", "Haiku", "JEV"], [q(rule_lat, .5), q(llm_lat, .5), q(jev_wall, .5)], [TEAL, BLUE, ORANGE],
        "Latência p50 por análise", "ms (escala log)", log=True)
    bar(axs[1], ["Haiku", "JEV"], [st.mean(poc_cost) * 1000, st.mean(jev_cost) * 1000], [BLUE, ORANGE],
        "Custo médio por análise", "milésimos de US$ (escala log)", log=True, fmt="{:.3f}")
    if tr:
        bar(axs[2], ["Motor atual", "JEV nível", "Política\nsobre JEV"], [100 * acc(0), 100 * acc(1), 100 * acc(2)], [BLUE, ORANGE, TEAL],
            f"Acerto contra o roteiro (n={len(tr)})", "%", fmt="{:.0f}%")
        axs[2].set_ylim(0, 110)
    fig.suptitle("Safe Play · motor atual × JEV", x=0.01, ha="left", color=INK, fontsize=13, fontweight="bold")
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    fig.savefig(CHARTS / "resumo.png", facecolor="white"); plt.close(fig)

    fig, ax = plt.subplots(figsize=(10, 4.2), dpi=160)
    ax.barh([k for k, _ in sig_rows][::-1], [100 * v for _, v in sig_rows][::-1], color=ORANGE, height=0.6)
    ax.set_xlim(0, 100); ax.set_title("Concordância por sinal (motor atual × JEV)", loc="left", color=INK, fontweight="bold")
    for s in ("top", "right"): ax.spines[s].set_visible(False)
    ax.xaxis.grid(True, color=GRID); ax.set_axisbelow(True); ax.tick_params(colors=MUTED, labelsize=9)
    for i, (_, v) in enumerate(sig_rows[::-1]):
        ax.text(100 * v + 1, i, f"{100 * v:.0f}%", va="center", fontsize=9, color=INK)
    fig.tight_layout(); fig.savefig(CHARTS / "sinais.png", facecolor="white"); plt.close(fig)

    L.append("## Gráficos\n\n![resumo](charts/resumo.png)\n\n![sinais](charts/sinais.png)\n")
    L.append("## Limitações deste benchmark\n")
    L.append("- Conjunto pequeno e sintético; não mede precisão em conversas reais.\n"
             "- O motor atual é a referência de concordância, não a verdade; onde divergem, é preciso olhar a janela.\n"
             "- Preço do JEV é o público em early access; preço do Haiku é o estimado pelo ledger do POC.\n"
             "- Latência do JEV inclui rede a partir deste ambiente; a do Haiku foi medida dentro da Edge Function.\n")
    (ROOT / "REPORT.md").write_text("\n".join(L))
    print("\n".join(L))


if __name__ == "__main__":
    main()
