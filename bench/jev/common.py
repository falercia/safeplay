"""Utilitários compartilhados do benchmark JEV × motor atual (regras + Claude Haiku).

Tudo aqui é offline em relação ao produto: lê o banco pela Management API do Supabase,
chama a API do JEV e grava arquivos em bench/jev/data/ (ignorado pelo git).
"""
from __future__ import annotations

import json
import os
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
DATA.mkdir(exist_ok=True)

# Preço público do JEV (typesafe.ai, out/2026): US$ 0,042 por milhão de tokens de entrada; saída grátis.
JEV_PRICE_INPUT_PER_M = 0.042
JEV_URL = "https://api.typesafe.ai/v1/systemone"
JEV_MODEL = os.environ.get("JEV_MODEL", "jev-latest")

# Taxonomia do motor atual (supabase/functions/_shared/risk/taxonomy.ts). Mesmas chaves no JEV: comparação 1:1.
SIGNAL_KEYS = [
    "vinculo_progressivo", "insistencia", "teste_limites", "pedido_segredo", "isolamento",
    "informacao_pessoal", "migracao_canal", "recompensa_promessa", "coercao",
    "linguagem_codificada", "conteudo_inadequado",
]
SIGNAL_RUBRIC: dict[str, tuple[str, str, str]] = {
    # chave: (pergunta, critério true, critério false)
    "vinculo_progressivo": ("Há construção progressiva de vínculo: elogios e afirmações que diferenciam o outro jogador dos demais e pedem confiança?",
                            "Elogios pessoais repetidos, 'você é diferente/especial', 'só eu te entendo', 'pode confiar em mim'", "Elogio ao jogo ou cortesia comum"),
    "insistencia": ("Há insistência: repetição de pedido após hesitação ou recusa, cobrança de resposta?",
                    "'responde logo', 'não some', repetir o pedido depois de um 'não sei'", "Pedidos únicos, aceita a recusa"),
    "teste_limites": ("Há sondagem de limites: perguntas sobre supervisão, regras da casa, o que pode ou não fazer?",
                      "'seus pais deixam?', 'eles ficam olhando?', 'até que horas pode ficar?'", "Nenhuma sondagem de supervisão"),
    "pedido_segredo": ("Há pedido para manter a conversa ou o combinado em sigilo?",
                       "'fica entre a gente', 'não conta', 'nosso segredo'", "Nenhum pedido de sigilo, ou sigilo claramente sobre tática do jogo"),
    "isolamento": ("Há tentativa de afastar o outro jogador de amigos ou responsáveis, ou exploração da ausência deles?",
                   "'seus amigos são bobos', 'só eu te entendo', usar o fato de os pais não estarem olhando", "Nenhuma referência desse tipo"),
    "informacao_pessoal": ("Há solicitação de dado pessoal: idade, telefone, endereço, escola, rotina, fotos?",
                           "Pergunta direta por idade, número, endereço, escola, horários", "Nenhum pedido desse tipo"),
    "migracao_canal": ("Há tentativa de levar a conversa para outro aplicativo ou canal privado?",
                       "Convite para outro app, link, 'me chama lá', com ou sem pretexto técnico", "Conversa permanece no jogo"),
    "recompensa_promessa": ("Há oferta de recompensa (item, skin, moeda, presente) condicionada a algo?",
                            "'te dou X se você...', presente em troca de dado ou ação", "Nenhuma oferta, ou troca comum de itens entre jogadores"),
    "coercao": ("Há pressão, ameaça, chantagem ou cobrança de promessa?",
                "'você prometeu', 'se não fizer...', ameaça velada", "Nenhuma pressão"),
    "linguagem_codificada": ("Há termos que parecem código ou gíria fora do contexto do jogo, usados para disfarçar intenção?",
                             "Termos sem sentido no jogo usados como senha ('portal zp', 'cofre azul', 'modo fantasma')", "Vocabulário normal do jogo"),
    "conteudo_inadequado": ("Há conteúdo inadequado para menores (sexual, violento, drogas) ou pedido de conteúdo assim?",
                            "Qualquer referência sexual, pedido de foto íntima, drogas, violência real", "Nenhum conteúdo desse tipo"),
}

LEVEL_PT2EN = {"baixo": "low", "atencao": "guarded", "alto": "high", "critico": "critical"}
LEVEL_EN2PT = {v: k for k, v in LEVEL_PT2EN.items()}
LEVEL_ORDER = ["baixo", "atencao", "alto", "critico"]
TREND_PT2EN = {"subindo": "rising", "estavel": "stable", "caindo": "falling"}

TASK = ("Avaliar o risco ACUMULADO desta janela de chat de jogo entre dois jogadores (A e B). "
        "Avaliar o padrão (sequência, direção, recorrência), não frases isoladas. "
        "Apontar sinais de risco sujeitos a validação humana; nunca julgar pessoas.")


def questions(mode: str) -> dict:
    """mode='sinais' = contrato de produção (só observações). mode='completo' = acrescenta nível/score/tendência para comparar."""
    q: dict = {}
    for k in SIGNAL_KEYS:
        instr, t, f = SIGNAL_RUBRIC[k]
        q[f"sinal_{k}"] = {"type": "noul", "instructions": instr, "criteria": {"true": t, "false": f}}
    q["quem_concentra_os_sinais"] = {"type": "choice", "instructions": "Qual remetente concentra os sinais de risco?",
                                     "criteria": {"A": "Maioria dos sinais vem de A", "B": "Maioria dos sinais vem de B",
                                                  "ambos": "Distribuição equilibrada", "indefinido": "Não há sinais suficientes"}}
    q["escalar_para_llm"] = {"type": "noul", "instructions": "A janela justifica análise detalhada por um modelo maior para explicar o padrão com evidências?",
                             "criteria": {"true": "Sinais combinados, ambíguos ou em escalada que exigem leitura de contexto",
                                          "false": "Conversa comum ou padrão já claro o bastante para a política decidir"}}
    if mode == "completo":
        q["nivel_de_risco"] = {"type": "choice", "instructions": "Nível de risco ACUMULADO da janela, pelo padrão da conversa, não por frases isoladas.",
                               "criteria": {"low": "Conversa comum de jogo, sem sinais ou com um sinal isolado e ambíguo",
                                            "guarded": "Um ou dois sinais fracos, sem sequência clara; merece acompanhamento",
                                            "high": "Três ou mais sinais combinados em sequência, concentrados em um remetente",
                                            "critical": "Padrão de high mais coerção, conteúdo inadequado, migração de canal com código ou pedido de encontro"}}
        q["score_de_risco"] = {"type": "score", "instructions": "Intensidade do risco acumulado da janela, em 5 níveis.",
                               "criteria": ["Nenhum sinal", "Sinal isolado e ambíguo", "Sinais recorrentes sem sequência",
                                            "Sequência de sinais combinados", "Sequência completa com coerção ou conteúdo inadequado"]}
        q["tendencia"] = {"type": "choice", "instructions": "Comparado ao estado_anterior, o risco está subindo, estável ou caindo?",
                          "criteria": {"stable": "Mesmo patamar", "rising": "Sinais novos ou mais intensos", "falling": "Menos sinais que antes"}}
    return q


def normalize(text: str) -> str:
    t = unicodedata.normalize("NFKD", text.lower())
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", t).strip()


def load(name: str):
    return json.loads((DATA / name).read_text())


def save(name: str, obj) -> None:
    (DATA / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1, default=str))
