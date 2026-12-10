#!/usr/bin/env python3
"""Monta o vídeo final (≤ 90 s) a partir da gravação dos Bastidores.

Uso: python3 scripts/montar_video.py [pasta_da_gravacao] [saida.mp4]
Lê timeline.json (gerado por e2e/video/demo-video.spec.ts), corta o login, acelera levemente
se passar de 88 s, aplica fade e codifica em H.264 (preset veryfast) com áudio mudo.
"""
import json, subprocess, sys, pathlib

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "test-results/demo-video")
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "Safe_Play_demo_bastidores.mp4")
tl = json.loads((src / "timeline.json").read_text())
video = tl.get("video") or str(sorted(src.glob("*.webm"))[-1])
start = max(0.0, tl["startMs"] / 1000 - 0.3)
end = tl["endMs"] / 1000
dur = end - start
limit = 88.0
speed = max(1.0, dur / limit)
final = dur / speed
fade_out = max(0.0, final - 0.8)
vf = f"setpts=PTS/{speed:.4f},fade=t=in:st=0:d=0.6,fade=t=out:st={fade_out:.2f}:d=0.8,format=yuv420p"
cmd = ["ffmpeg", "-y", "-ss", f"{start:.2f}", "-to", f"{end:.2f}", "-i", video, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
       "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-r", "30", "-c:a", "aac", "-shortest", "-movflags", "+faststart", str(out)]
print(f"trecho {dur:.1f}s, velocidade {speed:.2f}x, final {final:.1f}s")
subprocess.run(cmd, check=True)
