"""A API da plataforma: extrai o PDF do case e gera a planilha com as decisões da fila."""
import io
import json

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from api.index import app

cliente = TestClient(app)


def test_extrair_exemplo():
    r = cliente.post("/api/extrair", data={"exemplo": "true", "modo": "regras"})
    assert r.status_code == 200
    d = r.json()
    assert d["resumo"]["linhas"] == 104
    assert d["resumo"]["casos"] == 6
    assert all(it["caixa"] for it in d["itens"]), "todo preço precisa da posição no PDF"
    jat = next(c for c in d["casos"] if c["codigo"] == "JAT-02")
    assert jat["severidade"] == "Alta" and jat["valor_sugerido"] == 13890.0


def test_planilha_aplica_decisao():
    decisoes = [{"caso": 1, "decisao": "Corrigir valor", "valor": 13890, "responsavel": "Teste"}]
    r = cliente.post("/api/planilha", data={"exemplo": "true", "modo": "regras", "decisoes": json.dumps(decisoes)})
    assert r.status_code == 200
    ws = load_workbook(io.BytesIO(r.content))["Preços"]
    cab = [c.value for c in ws[1]]
    linhas = [dict(zip(cab, [c.value for c in row])) for row in ws.iter_rows(min_row=2)]
    jat = next(l for l in linhas if l["Código"] == "JAT-02" and "Grade 2" in str(l["Variação"]) and "3 lugares" in str(l["Variação"]))
    assert jat["Preço (R$)"] == 13890


def test_rejeita_arquivo_que_nao_e_pdf():
    r = cliente.post("/api/extrair", files={"arquivo": ("x.pdf", b"ola", "application/pdf")})
    assert r.status_code == 400
