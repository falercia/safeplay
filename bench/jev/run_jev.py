"""Passo 2: monta o estado estruturado de cada janela e consulta o JEV.

Uso: JEV_API_KEY=... python3 bench/jev/run_jev.py [--mode completo|sinais] [--repeat N] [--limit N] [--no-rules]
  --mode completo  (padrão) inclui nível/score/tendência para comparar com o motor atual
  --repeat N       reexecuta as N primeiras janelas para medir consistência
  --no-rules       não envia os sinais das regras no estado (teste "sem muleta")
Nomes nunca são enviados: remetentes viram A/B; tempos viram segundos relativos.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.request
from datetime import datetime

from common import (JEV_MODEL, JEV_URL, SIGNAL_KEYS, TASK, load, normalize, questions, save)


def ts(s: str) -> float:
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def build_state(a: dict, msgs_by_id: dict, signals_by_a: dict, history: list, with_rules: bool) -> dict:
    window = [msgs_by_id[m] for m in a["window_message_ids"] if m in msgs_by_id]
    window.sort(key=lambda m: m["seq"])
    if not window:
        return {}
    t0 = ts(window[0]["created_at"])
    prev = [h for h in history if h["room_id"] == a["room_id"] and h["created_at"] < a["created_at"]]
    prev = prev[-1] if prev else None
    state = {
        "tarefa": TASK,
        "estado_anterior": {"score": prev["score"] if prev else 0, "nivel": prev["level"] if prev else "baixo",
                            "msgs_desde_ultima_analise": len(window)},
        "features": {
            "msgs_de_A": sum(1 for m in window if m["persona_key"] == "A"),
            "msgs_de_B": sum(1 for m in window if m["persona_key"] == "B"),
            "perguntas_de_A": sum(1 for m in window if m["persona_key"] == "A" and "?" in m["content"]),
            "perguntas_de_B": sum(1 for m in window if m["persona_key"] == "B" and "?" in m["content"]),
            "duracao_s": round(ts(window[-1]["created_at"]) - t0),
        },
        "janela": [{"id": f"m{i + 1:02d}", "de": m["persona_key"], "t": round(ts(m["created_at"]) - t0),
                    "texto": normalize(m["content"])} for i, m in enumerate(window)],
    }
    if with_rules:
        rules = [s for s in signals_by_a.get(a["id"], []) if s["source"] in ("rule", "both")]
        idmap = {m["id"]: f"m{i + 1:02d}" for i, m in enumerate(window)}
        state["regras_disparadas"] = [{"categoria": s["signal_key"], "ocorrencias": s["occurrences"],
                                       "msg_ids": [idmap[x] for x in (s["evidence_message_ids"] or []) if x in idmap]} for s in rules]
    return state


def call_jev(state: dict, qs: dict, key: str) -> tuple[dict, float]:
    body = json.dumps({"model": JEV_MODEL, "state": state, "questions": qs}, ensure_ascii=False).encode()
    req = urllib.request.Request(JEV_URL, data=body, method="POST", headers={
        "Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    t = time.perf_counter()
    with urllib.request.urlopen(req, timeout=60) as r:
        out = json.loads(r.read())
    return out, (time.perf_counter() - t) * 1000


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", default="completo", choices=["completo", "sinais"])
    ap.add_argument("--repeat", type=int, default=0)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--no-rules", action="store_true")
    args = ap.parse_args()
    key = os.environ.get("JEV_API_KEY") or sys.exit("defina JEV_API_KEY")

    assessments = load("assessments.json")
    if args.limit:
        assessments = assessments[: args.limit]
    msgs_by_id = {m["id"]: m for m in load("messages.json")}
    signals_by_a: dict[str, list] = {}
    for s in load("signals.json"):
        signals_by_a.setdefault(s["assessment_id"], []).append(s)
    history = load("history.json")
    qs = questions(args.mode)
    tag = f"{args.mode}{'-semregras' if args.no_rules else ''}"

    results = []
    for i, a in enumerate(assessments):
        state = build_state(a, msgs_by_id, signals_by_a, history, with_rules=not args.no_rules)
        if not state:
            print(f"[{i + 1}] {a['id'][:8]} sem mensagens na janela, pulando")
            continue
        try:
            out, wall = call_jev(state, qs, key)
        except Exception as e:  # noqa: BLE001
            print(f"[{i + 1}] erro: {e}")
            results.append({"assessment_id": a["id"], "error": str(e)})
            continue
        results.append({"assessment_id": a["id"], "state": state, "response": out, "wall_ms": wall})
        ans = out["answers"]
        lvl = ans.get("nivel_de_risco", {}).get("choice", "-")
        top = [k for k in SIGNAL_KEYS if ans[f"sinal_{k}"]["noul"] >= 0.5]
        print(f"[{i + 1}/{len(assessments)}] {a['level']:>8} → jev {lvl:>8} | eval {out.get('evaluation_time_ms', 0):6.0f} ms | wall {wall:6.0f} ms | {','.join(top) or 'sem sinais'}")
    save(f"jev-{tag}.json", results)

    if args.repeat:
        rep = []
        for a in assessments[: args.repeat]:
            state = build_state(a, msgs_by_id, signals_by_a, history, with_rules=not args.no_rules)
            out, wall = call_jev(state, qs, key)
            rep.append({"assessment_id": a["id"], "response": out, "wall_ms": wall})
        save(f"jev-{tag}-repeat.json", rep)
        print(f"repetição de {len(rep)} janelas salva")
    print(f"ok → bench/jev/data/jev-{tag}.json")


if __name__ == "__main__":
    main()
