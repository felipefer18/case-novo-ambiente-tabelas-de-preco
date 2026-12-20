"""Leitura do PDF: transforma cada página numa lista de palavras com posição.

Páginas digitais são lidas pelo texto do próprio PDF (pdfplumber).
Páginas escaneadas (sem texto) passam por OCR (RapidOCR, roda local, sem internet).
Os dois caminhos devolvem o mesmo formato, então os leitores de tabela
funcionam igual para os dois.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import pdfplumber

DPI_OCR = 200
PT_POR_PX = 72 / DPI_OCR


@dataclass
class Palavra:
    texto: str
    x0: float
    x1: float
    top: float
    bottom: float
    negrito: bool = False
    tamanho: float = 0.0
    riscada: bool = False
    confianca: float = 1.0
    desvio: float = 0.0   # correção de inclinação aplicada (OCR); somar para voltar à imagem

    @property
    def cy(self) -> float:
        return (self.top + self.bottom) / 2


@dataclass
class Pagina:
    numero: int
    largura: float
    altura: float
    palavras: list[Palavra]
    metodo: str                      # "Texto do PDF" ou "OCR"
    texto: str = ""
    confianca_media: float = 1.0
    imagem_png: bytes = field(default=b"", repr=False)


def ler_pdf(caminho: str) -> list[Pagina]:
    paginas: list[Pagina] = []
    with pdfplumber.open(caminho) as pdf:
        for i, p in enumerate(pdf.pages, start=1):
            if len(p.chars) > 20:
                paginas.append(_pagina_digital(p, i))
            else:
                paginas.append(_pagina_ocr(caminho, p, i))
    return paginas


def _pagina_digital(p, numero: int) -> Pagina:
    linhas_h = [l for l in p.lines if abs(l["top"] - l["bottom"]) < 1.5]
    palavras = []
    for w in p.extract_words(extra_attrs=["fontname", "size"], keep_blank_chars=False):
        texto = w["text"].replace("(cid:127)", "•")
        cy = (w["top"] + w["bottom"]) / 2
        # Texto riscado: uma linha horizontal fina passando no meio da palavra
        riscada = any(
            l["x0"] <= w["x0"] + 2 and l["x1"] >= w["x1"] - 2 and abs(l["top"] - cy) < 2.5
            for l in linhas_h
        )
        palavras.append(Palavra(
            texto=texto, x0=w["x0"], x1=w["x1"], top=w["top"], bottom=w["bottom"],
            negrito="Bold" in w["fontname"], tamanho=round(w["size"], 1), riscada=riscada,
        ))
    return Pagina(numero, p.width, p.height, palavras, "Texto do PDF", p.extract_text() or "")


_OCR = None


def _motor_ocr():
    global _OCR
    if _OCR is None:
        from rapidocr_onnxruntime import RapidOCR
        _OCR = RapidOCR()
    return _OCR


def _pagina_ocr(caminho: str, p, numero: int) -> Pagina:
    try:
        motor = _motor_ocr()
    except ImportError:
        motor = None
    if motor is None:
        # sem o motor de OCR instalado (ex.: versão online): usa o OCR já feito para este arquivo
        resultado = _ocr_em_cache(caminho, numero)
        if resultado is None:
            return Pagina(numero, p.width, p.height, [], "OCR indisponível", "")
    else:
        import numpy as np
        img = np.array(p.to_image(resolution=DPI_OCR).original.convert("RGB"))
        resultado, _ = motor(img)
        resultado = [[[list(map(float, pt)) for pt in caixa], texto, float(conf)]
                     for caixa, texto, conf in resultado or []]
        _gravar_cache(caminho, numero, resultado)
    palavras = []
    for caixa, texto, conf in resultado or []:
        xs = [pt[0] for pt in caixa]
        ys = [pt[1] for pt in caixa]
        palavras.append(Palavra(
            texto=_limpar_ocr(texto), x0=min(xs) * PT_POR_PX, x1=max(xs) * PT_POR_PX,
            top=min(ys) * PT_POR_PX, bottom=max(ys) * PT_POR_PX, confianca=float(conf),
        ))
    _endireitar(palavras)
    confs = [w.confianca for w in palavras] or [0.0]
    texto = "\n".join(w.texto for w in palavras)
    return Pagina(numero, p.width, p.height, palavras, "OCR", texto,
                  confianca_media=sum(confs) / len(confs))


CACHE_OCR = Path(__file__).resolve().parent / "cache_ocr"


def _chave_cache(caminho: str, numero: int) -> Path:
    h = hashlib.sha256(Path(caminho).read_bytes()).hexdigest()[:16]
    return CACHE_OCR / f"{h}_p{numero}.json"


def _ocr_em_cache(caminho: str, numero: int):
    arq = _chave_cache(caminho, numero)
    return json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None


def _gravar_cache(caminho: str, numero: int, resultado) -> None:
    try:
        CACHE_OCR.mkdir(exist_ok=True)
        _chave_cache(caminho, numero).write_text(json.dumps(resultado, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass


def _endireitar(palavras: list[Palavra]) -> None:
    """Scanner deixa a página levemente torta: a linha 'desce' da esquerda para a direita.
    Estima a inclinação pelas linhas com várias palavras e corrige a altura de cada palavra."""
    inclinacoes = []
    for linha in agrupar_linhas(palavras, tolerancia=7.0):
        if len(linha) < 4:
            continue
        xs = [(w.x0 + w.x1) / 2 for w in linha]
        ys = [w.cy for w in linha]
        mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
        den = sum((x - mx) ** 2 for x in xs)
        if den:
            inclinacoes.append(sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den)
    if not inclinacoes:
        return
    a = sorted(inclinacoes)[len(inclinacoes) // 2]
    for w in palavras:
        d = a * (w.x0 + w.x1) / 2
        w.top -= d
        w.bottom -= d
        w.desvio = d


def _limpar_ocr(texto: str) -> str:
    """O OCR costuma colar palavras ("PoltronaJucara", "Grade1"). Separa o óbvio."""
    t = re.sub(r"(?<=[a-zà-ú])(?=[A-ZÀ-Ú])", " ", texto)           # PoltronaJucara
    t = re.sub(r"^(Grade)(\d)$", r"\1 \2", t)                       # Grade1
    t = re.sub(r"(?<=[a-z])\(", " (", t)                             # Medidas(cm)
    t = re.sub(r"(\d)\s*[×xX]\s*(\d)", r"\1 × \2", t)                # 80×85×90
    return t.strip()


def agrupar_linhas(palavras: list[Palavra], tolerancia: float = 3.0) -> list[list[Palavra]]:
    """Agrupa palavras na mesma altura em linhas, da esquerda para a direita."""
    linhas: list[list[Palavra]] = []
    for w in sorted(palavras, key=lambda w: (w.cy, w.x0)):
        if linhas and abs(linhas[-1][0].cy - w.cy) <= tolerancia:
            linhas[-1].append(w)
        else:
            linhas.append([w])
    return [sorted(l, key=lambda w: w.x0) for l in linhas]


def caixa_de(palavras) -> list:
    """Retângulo que envolve as palavras, na posição da imagem original."""
    ps = list(palavras)
    if not ps:
        return []
    return [round(min(w.x0 for w in ps), 1), round(min(w.top + w.desvio for w in ps), 1),
            round(max(w.x1 for w in ps), 1), round(max(w.bottom + w.desvio for w in ps), 1)]


def texto_linha(linha: list[Palavra]) -> str:
    return " ".join(w.texto for w in linha)
