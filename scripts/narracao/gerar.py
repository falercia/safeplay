"""Gera a narração do vídeo da demo com Piper (voz pt_BR-faber-medium, offline).

Uso (dentro de uma pasta com pt_BR-faber-medium.onnx e .onnx.json do rhasspy/piper-voices):
  pip install piper-tts && python3 gerar.py 0.9
Saída: intro.wav, s00.wav… outro.wav e narracao_timing.json (textos + duração de cada fala).
A gravação usa NARRATION=narracao_timing.json e a montagem usa a pasta dos WAVs (scripts/montar_video.py).
FON troca nomes em inglês por grafias que a voz em português pronuncia bem; a legenda usa o texto original.
"""
import json, wave, sys
from piper import PiperVoice
from piper.config import SynthesisConfig
v = PiperVoice.load("pt_BR-faber-medium.onnx")
cfg = SynthesisConfig(length_scale=float(sys.argv[1]) if len(sys.argv) > 1 else 0.92, noise_scale=0.6, noise_w_scale=0.8)
n = json.load(open("narracao.json", encoding="utf-8"))
items = [("intro", n["intro"])] + [(f"s{i:02d}", t) for i, t in enumerate(n["steps"])] + [("outro", n["outro"])]
out = {}
FON = [("Safe Play", "Sêif Plêi"), ("Só agora a LLM", "Só agora, a éle éle ême"), ("LLM", "éle éle ême"), ("JEV", "Jévi"), ("score", "escore")]
def fala(t):
    for a, b in FON: t = t.replace(a, b)
    return t
for key, text in items:
    with wave.open(f"{key}.wav", "wb") as w:
        v.synthesize_wav(fala(text), w, syn_config=cfg)
    with wave.open(f"{key}.wav") as w:
        out[key] = round(w.getnframes() / w.getframerate() * 1000)
json.dump({"texts": n, "durations_ms": out}, open("narracao_timing.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(out, "total", sum(out.values()) / 1000)
