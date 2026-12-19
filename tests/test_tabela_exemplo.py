"""Testes com o PDF do case: cada armadilha do documento vira uma verificação.

Rodar: python -m pytest -q
"""
from pathlib import Path

import pytest

from extrator.modelos import ALTA, OK, SOB_CONSULTA, INDISPONIVEL
from extrator.pipeline import processar
from extrator.validacao import casos_de_revisao

PDF = Path(__file__).resolve().parent.parent / "entrada" / "Case_IA_Tabela_de_Precos_Exemplo.pdf"


@pytest.fixture(scope="module")
def tabela():
    return processar(str(PDF), modo="regras", progresso=lambda *_: None)


def item(tabela, codigo, variacao_contem):
    achados = [it for it in tabela.itens if it.codigo == codigo and variacao_contem.lower() in it.variacao.lower()]
    assert len(achados) == 1, f"{codigo} / {variacao_contem}: {[i.variacao for i in achados]}"
    return achados[0]


def test_capa(tabela):
    assert tabela.fornecedor == "Oficina Modelo Móveis"
    assert (tabela.numero, tabela.vigencia, tabela.substitui) == ("27", "04/01/2027", "26")
    assert len(tabela.condicoes) == 7 and len(tabela.grades) == 5


def test_todos_os_codigos_extraidos(tabela):
    assert tabela.codigos_no_documento == {it.codigo for it in tabela.itens}
    assert len(tabela.itens) == 104


def test_erro_de_digitacao_vai_para_revisao(tabela):
    it = item(tabela, "JAT-02", "Grade 2")
    assert it.preco == 1389.0  # a máquina não corrige sozinha...
    alerta = next(a for a in it.alertas if a.regra == "escada-de-grades")
    assert alerta.severidade == ALTA and "13.890,00" in alerta.sugestao  # ...mas sugere e bloqueia


def test_errata_corrige_preco_impresso(tabela):
    it = item(tabela, "CAM-01", "Couro")
    assert (it.preco, it.preco_impresso) == (7940.0, 7490.0)


def test_sem_preco_nao_vira_zero(tabela):
    assert item(tabela, "CAM-01", "Grade 4").status == INDISPONIVEL
    assert item(tabela, "IPE-01", "Couro").status == SOB_CONSULTA
    assert item(tabela, "ARD-160", "Laca").status == SOB_CONSULTA


def test_promocao_com_validade(tabela):
    it = item(tabela, "ALE-65", "Freijó")
    assert (it.preco, it.preco_promocional, it.promocao_ate) == (1650.0, 1390.0, "31/01/2027")


def test_item_saindo_de_linha(tabela):
    it = item(tabela, "QUA-45", "Travertino")
    assert it.preco == 2350.0 and it.disponivel_ate == "31/03/2027"


def test_nome_repetido_nas_linhas_e_entre_paginas(tabela):
    assert item(tabela, "JAT-03", "Grade 1").produto == "Sofá Jatobá"
    assert item(tabela, "IPE-03", "Grade 1").produto == "Sofá Ipê"  # continua da página 2


def test_variacao_em_duas_dimensoes(tabela):
    assert item(tabela, "SAL-01", "Nogueira, tecido Grade 2").preco == 2140.0


def test_pagina_escaneada(tabela):
    assert item(tabela, "JUC-01", "Couro").preco == 7350.0
    assert item(tabela, "CAL-01", "Travertino").preco == 4250.0
    assert item(tabela, "JUC-01", "Couro").revisar  # OCR sempre passa por um humano


def test_fila_de_revisao_enxuta(tabela):
    casos = casos_de_revisao(tabela)
    assert len(casos) == 6
    assert sum(c.severidade == ALTA for c in casos) == 1
    assert sum(it.status == OK and not it.revisar for it in tabela.itens) >= 80
