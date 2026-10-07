# Benchmark JEV × motor atual

Compara o motor de risco do POC (regras + Claude Haiku + política) com o JEV (TypeSafe AI, modelo de decisão tipado)
nas mesmas janelas de conversa já analisadas, em latência, custo, concordância de nível e de sinais, assertividade
contra o roteiro sintético, consistência e dependência das regras.

```bash
set -a; source ~/.safeplay.env; set +a          # SUPABASE_PROJECT_REF, SUPABASE_ACCESS_TOKEN, JEV_API_KEY
python3 bench/jev/export.py                      # 1. exporta janelas, sinais, latências e custo → data/
python3 bench/jev/run_jev.py --repeat 20          # 2. consulta o JEV (modo completo) + 20 repetições
python3 bench/jev/run_jev.py --no-rules           # 3. (opcional) estado sem regras_disparadas
python3 bench/jev/report.py                       # 4. gera REPORT.md e charts/
```

`data/` fica fora do git (contém texto das conversas). Nenhum nome é enviado ao JEV: remetentes viram A/B.
