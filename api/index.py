"""API da plataforma de conferência (FastAPI). Roda na Vercel (/api/*) e localmente:

    uvicorn api.index:app --reload      ->  http://localhost:8000
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import time
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse, Response

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

from extrator.excel import gerar_planilha  # noqa: E402
from extrator.modelos import ALTA, MEDIA  # noqa: E402
from extrator.pipeline import ia_disponivel, processar  # noqa: E402
from extrator.validacao import DECISOES, aplicar_decisao, casos_de_revisao  # noqa: E402

EXEMPLO = RAIZ / "entrada" / "Case_IA_Tabela_de_Precos_Exemplo.pdf"
LIMITE = 4 * 1024 * 1024

app = FastAPI(title="Conferência de tabelas de preço")


async def _pdf_temporario(arquivo: Optional[UploadFile], exemplo: bool) -> tuple[str, str, bool]:
    """Devolve (caminho, nome, apagar_depois)."""
    if exemplo or arquivo is None:
        return str(EXEMPLO), EXEMPLO.name, False
    dados = await arquivo.read()
    if len(dados) > LIMITE:
        raise HTTPException(413, "O PDF passa de 4 MB, o limite da versão online.")
    if not dados.startswith(b"%PDF"):
        raise HTTPException(400, "O arquivo enviado não parece ser um PDF.")
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf", dir=tempfile.gettempdir())
    tmp.write(dados)
    tmp.close()
    return tmp.name, arquivo.filename or "tabela.pdf", True


def _rodar(caminho: str, nome: str, modo: str):
    log: list[str] = []
    t0 = time.perf_counter()
    tabela = processar(caminho, modo, progresso=log.append)
    tabela.arquivo = nome
    tabela.segundos = round(time.perf_counter() - t0, 1)
    return tabela


def _serializar(tabela) -> dict:
    itens = []
    ids = {}
    for n, it in enumerate(tabela.itens):
        ids[id(it)] = n
        itens.append({
            "id": n, "codigo": it.codigo, "produto": it.produto, "variacao": it.variacao,
            "preco": it.preco, "status": it.status, "categoria": it.categoria,
            "medidas": it.medidas, "configuracao": it.configuracao, "revestimento": it.revestimento,
            "preco_impresso": it.preco_impresso,
            "preco_promocional": it.preco_promocional, "promocao_ate": it.promocao_ate,
            "disponivel_ate": it.disponivel_ate, "pagina": it.pagina, "metodo": it.metodo,
            "confianca": it.confianca, "revisar": it.revisar, "caixa": it.caixa,
            "caixa_linha": it.caixa_linha,
            "alertas": [a.__dict__ for a in it.alertas],
        })
    casos = []
    for c in casos_de_revisao(tabela):
        sugerido = None
        if c.sugestao:
            import re
            m = re.search(r"R\$\s*([\d.]+,\d{2})", c.sugestao)
            if m:
                sugerido = float(m.group(1).replace(".", "").replace(",", "."))
        casos.append({
            "id": c.id, "severidade": c.severidade, "codigo": c.codigo, "produto": c.produto,
            "regra": c.regra, "mensagem": c.mensagem, "sugestao": c.sugestao, "pagina": c.pagina,
            "itens": [ids[id(i)] for i in c.itens], "valor_sugerido": sugerido,
        })
    total = len(tabela.itens)
    auto = sum(1 for it in tabela.itens if not it.revisar)
    return {
        "arquivo": tabela.arquivo, "fornecedor": tabela.fornecedor, "numero": tabela.numero,
        "vigencia": tabela.vigencia, "substitui": tabela.substitui, "paginas": tabela.paginas,
        "condicoes": tabela.condicoes, "grades": tabela.grades,
        "erratas": [e.__dict__ for e in tabela.erratas],
        "log": [{"etapa": e, "mensagem": m} for e, m in tabela.log],
        "itens": itens, "casos": casos, "decisoes": DECISOES,
        "avisos": [m for e, m in tabela.log if e == "Aviso"],
        "ia": ia_disponivel(),
        "segundos": getattr(tabela, "segundos", None),
        "resumo": {
            "linhas": total, "automaticas": auto, "pct": round(100 * auto / total) if total else 0,
            "revisar": total - auto, "casos": len(casos),
            "alta": sum(1 for c in casos if c["severidade"] == ALTA),
            "media": sum(1 for c in casos if c["severidade"] == MEDIA),
            "correcoes": len(tabela.erratas), "codigos": len({it.codigo for it in tabela.itens}),
            "codigos_documento": len(tabela.codigos_no_documento),
        },
    }


@app.get("/api/status")
def status():
    return {"ok": True, "ia": ia_disponivel()}


@app.post("/api/extrair")
async def extrair(arquivo: Optional[UploadFile] = File(None), exemplo: bool = Form(False),
                  modo: str = Form("auto")):
    caminho, nome, apagar = await _pdf_temporario(arquivo, exemplo)
    try:
        return JSONResponse(_serializar(_rodar(caminho, nome, modo)))
    except HTTPException:
        raise
    except Exception as erro:  # o PDF pode ter um layout que os leitores não conhecem
        raise HTTPException(422, f"Não consegui ler este PDF ({type(erro).__name__}: {erro}).")
    finally:
        if apagar:
            os.unlink(caminho)


@app.post("/api/planilha")
async def planilha(arquivo: Optional[UploadFile] = File(None), exemplo: bool = Form(False),
                   modo: str = Form("auto"), decisoes: str = Form("[]")):
    """Refaz a extração (é determinística), aplica as decisões da fila e devolve o .xlsx."""
    caminho, nome, apagar = await _pdf_temporario(arquivo, exemplo)
    try:
        tabela = _rodar(caminho, nome, modo)
        casos = {c.id: c for c in casos_de_revisao(tabela)}
        for d in json.loads(decisoes):
            caso = casos.get(int(d.get("caso", -1)))
            if caso and d.get("decisao") in DECISOES:
                valor = d.get("valor")
                aplicar_decisao(tabela, caso, d["decisao"], float(valor) if valor not in (None, "") else None,
                                d.get("responsavel", ""), d.get("nome_produto", ""))
        dados = gerar_planilha(tabela)
    finally:
        if apagar:
            os.unlink(caminho)
    base = Path(nome).stem.replace(" ", "_")
    return Response(dados, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="conferida_{base}.xlsx"'})


# localmente, a mesma app também serve o front-end (na Vercel quem serve é a CDN)
_PUBLIC = RAIZ / "public"
if _PUBLIC.is_dir() and not os.environ.get("VERCEL"):
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=_PUBLIC, html=True), name="public")
