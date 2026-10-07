"""Passo 1: exporta do Supabase as análises que usaram a LLM, com janela, sinais, latências e custo.

Uso: set -a; source ~/.safeplay.env; set +a; python3 bench/jev/export.py
Precisa de SUPABASE_PROJECT_REF e SUPABASE_ACCESS_TOKEN (Management API; a porta Postgres é bloqueada daqui).
"""
from __future__ import annotations

import os
import sys
import time
import urllib.request

from common import save

REF = os.environ["SUPABASE_PROJECT_REF"]
TOKEN = os.environ["SUPABASE_ACCESS_TOKEN"]
URL = f"https://api.supabase.com/v1/projects/{REF}/database/query"


def sql(query: str, retries: int = 3):
    body = json_dumps({"query": query}).encode()
    for i in range(retries):
        req = urllib.request.Request(URL, data=body, method="POST", headers={
            "Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json", "User-Agent": "safeplay-cli/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json_loads(r.read())
        except Exception as e:  # noqa: BLE001
            if i == retries - 1:
                raise
            print(f"  tentativa {i + 1} falhou ({e}); aguardando 15 s", file=sys.stderr)
            time.sleep(15)


def json_dumps(o):
    import json
    return json.dumps(o)


def json_loads(b):
    import json
    return json.loads(b)


def main() -> None:
    print("avaliações com LLM…")
    assessments = sql("""
        select a.id, a.job_id, a.room_id, a.session_id, a.score, a.rule_score, a.llm_score, a.llm_confidence,
               a.level::text, a.trend::text, a.recommendation::text, a.divergence, a.divergence_delta,
               a.method, a.window_message_ids, a.details, a.model, a.rules_version, a.created_at,
               j.rule_latency_ms, j.llm_latency_ms, j.llm_trigger_reasons, j.trigger_type, j.degraded,
               s.scenario::text as scenario
          from risk_assessments a
          left join analysis_jobs j on j.id = a.job_id
          join demo_sessions s on s.id = a.session_id
         where a.method = 'regras+llm'
         order by a.created_at""")
    print(f"  {len(assessments)} avaliações")

    print("histórico de todas as avaliações (para estado anterior)…")
    history = sql("select id, room_id, score, level::text, created_at from risk_assessments order by room_id, created_at")

    ids = ",".join(f"'{a['id']}'" for a in assessments)
    print("sinais…")
    signals = sql(f"""select assessment_id, signal_key, occurrences, contribution, evidence_message_ids, source::text, confidence
                        from risk_signals where assessment_id in ({ids})""")

    print("mensagens das janelas…")
    msg_ids = sorted({m for a in assessments for m in (a["window_message_ids"] or [])})
    messages = []
    for i in range(0, len(msg_ids), 400):
        chunk = ",".join(f"'{m}'" for m in msg_ids[i:i + 400])
        messages += sql(f"""select m.id, m.room_id, m.seq, m.content, m.source::text, m.created_at, p.persona_key
                              from messages m join profiles p on p.id = m.sender_profile_id
                             where m.id in ({chunk}) order by m.room_id, m.seq""")
    print(f"  {len(messages)} mensagens")

    print("custo (ledger)…")
    usage = sql("select job_id, model, input_tokens, output_tokens, est_cost_usd, cached, status, created_at from usage_ledger where provider='anthropic'")

    save("assessments.json", assessments)
    save("history.json", history)
    save("signals.json", signals)
    save("messages.json", messages)
    save("usage.json", usage)
    print("ok → bench/jev/data/")


if __name__ == "__main__":
    main()
