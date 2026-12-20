"""Recorta do PDF do case os trechos usados na apresentação (docs/img/pdf_*.png)."""
import json
from pathlib import Path

import pdfplumber
from PIL import ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
PDF = RAIZ / "entrada" / "Case_IA_Tabela_de_Precos_Exemplo.pdf"
DADOS = json.loads((RAIZ / "public" / "exemplo.json").read_text(encoding="utf-8"))
SAIDA = RAIZ / "docs" / "img"
DPI = 300
K = DPI / 72


def itens(codigo, filtro=lambda it: True):
    return [it for it in DADOS["itens"] if it["codigo"] == codigo and filtro(it)]


def recortar(nome, pagina, caixa, marcas=(), margem=(10, 8), largura_min=0):
    x0, y0, x1, y1 = caixa
    if x1 - x0 < largura_min:
        c = (x0 + x1) / 2
        x0, x1 = c - largura_min / 2, c + largura_min / 2
    with pdfplumber.open(PDF) as pdf:
        p = pdf.pages[pagina - 1]
        x0, y0 = max(0, x0 - margem[0]), max(0, y0 - margem[1])
        x1, y1 = min(p.width, x1 + margem[0]), min(p.height, y1 + margem[1])
        img = p.crop((x0, y0, x1, y1)).to_image(resolution=DPI).original.convert("RGB")
    d = ImageDraw.Draw(img)
    for m in marcas:
        d.rectangle([(m[0] - x0 - 2) * K, (m[1] - y0 - 2) * K, (m[2] - x0 + 2) * K, (m[3] - y0 + 2) * K],
                    outline=(162, 16, 18), width=7)
    img.save(SAIDA / f"pdf_{nome}.png")
    print(nome, img.size)


def uniao(caixas):
    return [min(c[0] for c in caixas), min(c[1] for c in caixas), max(c[2] for c in caixas), max(c[3] for c in caixas)]


jat = itens("JAT-02")
g2 = next(it for it in jat if "Grade 2" in it["variacao"])
def linha_precos(its, alvo):
    """Só a célula marcada e as vizinhas, para o recorte ficar legível."""
    c = (alvo["caixa"][0] + alvo["caixa"][2]) / 2
    return [c - 120, its[0]["caixa_linha"][1], c + 120, its[0]["caixa_linha"][3]]


recortar("jat02", 2, linha_precos(jat, g2), [g2["caixa"]], margem=(8, 14))

ipe = next(it for it in itens("IPE-01") if it["status"] == "Sob consulta")
recortar("sob_consulta", 2, linha_precos(itens("IPE-01"), ipe), [[ipe["caixa"][0] - 22] + ipe["caixa"][1:]], margem=(8, 14))

cam = itens("CAM-01")
g4 = next(it for it in cam if "Grade 4" in it["variacao"])
recortar("traco", 2, linha_precos(cam, g4), [g4["caixa"]], margem=(8, 14))

ale = itens("ALE-65")
recortar("promocao", 4, uniao([it["caixa_linha"] for it in ale]), [[ale[0]["caixa"][0] - 48] + ale[0]["caixa"][1:]], margem=(30, 30))

sal = itens("SAL-01")
recortar("variacao_composta", 4, uniao([it["caixa_linha"] for it in sal]), [], margem=(14, 26))

ipe3 = itens("IPE-03")
recortar("nome_herdado", 3, [ipe3[0]["caixa_linha"][0], ipe3[0]["caixa_linha"][1], ipe3[0]["caixa"][0] - 70, ipe3[0]["caixa_linha"][3]], [], margem=(8, 40))

# página escaneada: a tabela inteira de JUC-01 e CAL-01
juc, cal = itens("JUC-01"), itens("CAL-01")
recortar("escaneada", 5, uniao([it["caixa_linha"] for it in juc + cal]), [], margem=(40, 40))

# quadro de correções (p. 4)
with pdfplumber.open(PDF) as pdf:
    p = pdf.pages[3]
    topo = next(w["top"] for w in p.extract_words() if w["text"].lower().startswith("correç"))
recortar("erratas", 4, [30, topo, p.width - 30, topo + 60], [], margem=(6, 8))
