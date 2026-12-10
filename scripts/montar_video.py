#!/usr/bin/env python3
"""Monta o vídeo final (≤ 90 s) a partir da gravação dos Bastidores.

Uso: python3 scripts/montar_video.py [pasta_da_gravacao] [saida.mp4] [pasta_da_narracao]
Lê timeline.json (gerado por e2e/video/demo-video.spec.ts), corta o login, acelera levemente
se passar de 88 s, aplica fade e codifica em H.264 (preset veryfast).
Com a pasta da narração (WAVs do Piper: intro.wav, s00.wav… outro.wav), mixa cada fala no instante
em que a legenda correspondente apareceu e grava também um .srt ao lado do .mp4.
Sem narração, o áudio sai mudo.
"""
import json
import pathlib
import subprocess
import sys

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "test-results/demo-video")
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "Safe_Play_demo_bastidores.mp4")
narr_dir = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
tl = json.loads((src / "timeline.json").read_text())
video = tl.get("video") or str(sorted(src.glob("*.webm"))[-1])
start = max(0.0, tl["startMs"] / 1000 - 0.3)
end = tl["endMs"] / 1000
dur = end - start
speed = max(1.0, dur / 88.0)
final = dur / speed
fade_out = max(0.0, final - 0.8)
vf = f"[0:v]setpts=PTS/{speed:.4f},fade=t=in:st=0:d=0.6,fade=t=out:st={fade_out:.2f}:d=0.8,format=yuv420p[v]"

events = [e for e in tl.get("narration", []) if narr_dir and (narr_dir / f"{e['key']}.wav").exists()]
cmd = ["ffmpeg", "-y", "-ss", f"{start:.2f}", "-to", f"{end:.2f}", "-i", video]
filters = [vf]
if events:
    for e in events:
        cmd += ["-i", str(narr_dir / f"{e['key']}.wav")]
    labels = []
    for k, e in enumerate(events, start=1):
        delay = max(0, int(round((e["atMs"] / 1000 - start) * 1000)))
        filters.append(f"[{k}:a]aresample=48000,adelay={delay}|{delay},volume=1.3[a{k}]")
        labels.append(f"[a{k}]")
    tempo = f",atempo={speed:.4f}" if speed > 1.0001 else ""
    filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0,apad,atrim=0:{dur:.2f}{tempo},alimiter=limit=0.89,afade=t=out:st={fade_out:.2f}:d=0.8[a]")
    amap = ["-map", "[a]"]
else:
    cmd += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
    amap = ["-map", "1:a", "-shortest"]
cmd += ["-filter_complex", ";".join(filters), "-map", "[v]", *amap,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-r", "30", "-c:a", "aac", "-b:a", "160k",
        "-t", f"{final:.2f}", "-movflags", "+faststart", str(out)]
print(f"trecho {dur:.1f}s, velocidade {speed:.2f}x, final {final:.1f}s, falas {len(events)}")
subprocess.run(cmd, check=True)

if events:
    def ts(t: float) -> str:
        t = max(0.0, t)
        h, rem = divmod(t, 3600)
        m, s = divmod(rem, 60)
        return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s - int(s)) * 1000)):03d}"
    lines = []
    for n, e in enumerate(events):
        a = (e["atMs"] / 1000 - start) / speed
        b = (events[n + 1]["atMs"] / 1000 - start) / speed - 0.1 if n + 1 < len(events) else final - 0.2
        lines += [str(n + 1), f"{ts(a)} --> {ts(b)}", e["text"], ""]
    out.with_suffix(".srt").write_text("\n".join(lines), encoding="utf-8")
    print(f"legendas: {out.with_suffix('.srt')}")
