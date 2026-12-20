"""Um PDF que as regras não conhecem nunca pode sair como "tabela vazia e conferida": tem que avisar."""
from pathlib import Path

from extrator.pipeline import processar
from extrator.validacao import casos_de_revisao

FIXTURES = Path(__file__).parent / "fixtures"


def _avisos(tabela):
    return [m for e, m in tabela.log if e == "Aviso"]


def test_layout_desconhecido_avisa_que_nada_foi_lido():
    t = processar(str(FIXTURES / "layout_desconhecido.pdf"), "regras", progresso=lambda *_: None)
    assert t.itens == []
    assert any("Nenhuma linha de preço" in a for a in _avisos(t))


def test_preco_fora_da_curva_vai_para_revisao_em_qualquer_layout():
    t = processar(str(FIXTURES / "grade_simples_com_erro.pdf"), "regras", progresso=lambda *_: None)
    casos = casos_de_revisao(t)
    suspeito = next(c for c in casos if c.regra == "fora-da-curva")
    assert suspeito.codigo == "CAD-02" and suspeito.severidade == "Alta"
    assert any("vigência" in a for a in _avisos(t)), "capa sem número/vigência também tem que avisar"


def test_pdf_do_case_nao_ganha_avisos_nem_casos_novos():
    t = processar(str(Path(__file__).parent.parent / "entrada" / "Case_IA_Tabela_de_Precos_Exemplo.pdf"), "regras",
                  progresso=lambda *_: None)
    assert _avisos(t) == []
    assert len(casos_de_revisao(t)) == 6
