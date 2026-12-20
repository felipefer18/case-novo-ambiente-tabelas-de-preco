"""Gera a planilha final: Preços, Revisão, Resumo, Condições e Log."""
from __future__ import annotations

import re
from datetime import datetime
from io import BytesIO

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from .modelos import Tabela, ALTA, MEDIA, INFO, OK
from .validacao import casos_de_revisao, DECISOES

PRETO = "1A1A1A"
CINZA = "F2F2F0"
AMARELO = "FFF4D6"
VERMELHO = "FBE1DE"
VERDE = "E6F2EA"
FONTE = "Calibri"
MOEDA = '"R$" #,##0.00'

CAB = Font(name=FONTE, bold=True, color="FFFFFF", size=10)
CAB_FILL = PatternFill("solid", fgColor=PRETO)
NORMAL = Font(name=FONTE, size=10)
NEGRITO = Font(name=FONTE, size=10, bold=True)
TITULO = Font(name=FONTE, size=16, bold=True)
SUB = Font(name=FONTE, size=10, color="6B6B6B")
LINHA = Border(bottom=Side(style="thin", color="E0E0E0"))


def _ipi(tabela: Tabela) -> float:
    for c in tabela.condicoes:
        if m := re.search(r"IPI[^%]*?(\d+(?:,\d+)?)\s*%", c):
            return float(m.group(1).replace(",", ".")) / 100
    return 0.0


def _cabecalho(ws, colunas: list[tuple[str, int]], linha: int = 1) -> None:
    for i, (nome, largura) in enumerate(colunas, start=1):
        c = ws.cell(row=linha, column=i, value=nome)
        c.font, c.fill = CAB, CAB_FILL
        c.alignment = Alignment(vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(i)].width = largura
    ws.row_dimensions[linha].height = 30


def gerar_planilha(tabela: Tabela, caminho: str | None = None) -> bytes:
    wb = Workbook()
    _aba_precos(wb.active, tabela)
    _aba_revisao(wb.create_sheet("Revisão"), tabela)
    _aba_resumo(wb.create_sheet("Resumo"), tabela)
    _aba_condicoes(wb.create_sheet("Condições"), tabela)
    _aba_log(wb.create_sheet("Log"), tabela)
    buf = BytesIO()
    wb.save(buf)
    dados = buf.getvalue()
    if caminho:
        with open(caminho, "wb") as f:
            f.write(dados)
    return dados


def _status(it) -> str:
    """Quem importa filtrando Status = OK não pode cadastrar um preço que a revisão ainda bloqueia."""
    if it.status == OK and any(a.severidade == ALTA for a in it.alertas):
        return "Bloqueado"
    return it.status


def _motivo(it) -> str:
    return " | ".join(a.mensagem for a in it.alertas if a.severidade in (ALTA, MEDIA))


def _aba_precos(ws, tabela: Tabela) -> None:
    ws.title = "Preços"
    ipi = _ipi(tabela)
    colunas = [
        ("Código", 10), ("Produto", 26), ("Variação", 34), ("Preço (R$)", 13), ("Status", 13),
        ("Revisar?", 9), ("Motivo da revisão", 60), ("Categoria", 24), ("Configuração", 22),
        ("Revestimento / acabamento", 24), ("Medidas (cm) L × P × A", 20),
        (f"Preço c/ IPI {ipi:.0%} (R$)", 15), ("Preço promocional (R$)", 14), ("Promoção até", 12),
        ("Disponível até", 12), ("Valor impresso antes da errata (R$)", 16), ("Confiança", 10),
        ("Página", 8), ("Método de leitura", 28), ("Descrição", 40), ("Fornecedor", 20),
        ("Tabela nº", 9), ("Vigência", 11),
    ]
    _cabecalho(ws, colunas)
    for r, it in enumerate(tabela.itens, start=2):
        valores = [
            it.codigo, it.produto, it.variacao, it.preco, _status(it), "Sim" if it.revisar else "Não",
            _motivo(it), it.categoria, it.configuracao, it.revestimento, it.medidas,
            f'=IF(ISNUMBER(D{r}),ROUND(D{r}*{1 + ipi},2),"")', it.preco_promocional, it.promocao_ate,
            it.disponivel_ate, it.preco_impresso, it.confianca, it.pagina, it.metodo, it.descricao,
            tabela.fornecedor, tabela.numero, tabela.vigencia,
        ]
        for c, v in enumerate(valores, start=1):
            cel = ws.cell(row=r, column=c, value=v)
            cel.font, cel.border = NORMAL, LINHA
            cel.alignment = Alignment(vertical="top", wrap_text=c in (7, 20))
        for c in (4, 12, 13, 16):
            ws.cell(row=r, column=c).number_format = MOEDA
        ws.cell(row=r, column=17).number_format = "0%"
    n = len(tabela.itens) + 1
    ultima = get_column_letter(len(colunas))
    ws.freeze_panes = "D2"
    ws.auto_filter.ref = f"A1:{ultima}{n}"
    # cores: vermelho = bloqueia, amarelo = conferir
    tem_alta = {i for i, it in enumerate(tabela.itens, start=2) if any(a.severidade == ALTA for a in it.alertas)}
    for r in range(2, n + 1):
        if r in tem_alta:
            fill = PatternFill("solid", fgColor=VERMELHO)
        elif tabela.itens[r - 2].revisar:
            fill = PatternFill("solid", fgColor=AMARELO)
        else:
            continue
        for c in range(1, 8):
            ws.cell(row=r, column=c).fill = fill
    ws.conditional_formatting.add(f"F2:F{n}", FormulaRule(formula=[f'$F2="Não"'], font=Font(color="2E7D32")))


def _aba_revisao(ws, tabela: Tabela) -> None:
    ws.sheet_properties.tabColor = "C0392B"
    colunas = [("Prioridade", 10), ("Código", 10), ("Produto", 24), ("Variação", 30), ("Valor lido", 13),
               ("Página", 8), ("O que foi encontrado", 64), ("Sugestão", 40), ("Decisão", 16),
               ("Valor corrigido (R$)", 14), ("Responsável", 14), ("Data", 11)]
    ws["A1"] = "Fila de conferência humana"
    ws["A1"].font = TITULO
    ws["A2"] = ("Só entram aqui as linhas que as regras não conseguiram aprovar sozinhas. "
                "Alta = bloqueia o cadastro até alguém decidir. Média = conferir no PDF.")
    ws["A2"].font = SUB
    _cabecalho(ws, colunas, linha=4)
    r = 5
    for caso in casos_de_revisao(tabela):
        vals = [caso.severidade, caso.codigo, caso.produto, caso.variacoes,
                caso.itens[0].preco if len(caso.itens) == 1 and caso.itens[0].preco is not None else caso.valores,
                caso.pagina, caso.mensagem, caso.sugestao, None, None, None, None]
        for c, v in enumerate(vals, start=1):
            cel = ws.cell(row=r, column=c, value=v)
            cel.font, cel.border = NORMAL, LINHA
            cel.alignment = Alignment(vertical="top", wrap_text=c in (4, 5, 7, 8))
        ws.cell(row=r, column=5).number_format = MOEDA
        ws.cell(row=r, column=10).number_format = MOEDA
        cor = VERMELHO if caso.severidade == ALTA else AMARELO
        ws.cell(row=r, column=1).fill = PatternFill("solid", fgColor=cor)
        for c in (9, 10, 11, 12):
            ws.cell(row=r, column=c).fill = PatternFill("solid", fgColor=CINZA)
        r += 1
    if r > 5:
        dv = DataValidation(type="list", formula1='"' + ",".join(DECISOES) + '"',
                            allow_blank=True)
        ws.add_data_validation(dv)
        dv.add(f"I5:I{r - 1}")
        ws.auto_filter.ref = f"A4:L{r - 1}"
    ws.freeze_panes = "A5"


def _aba_resumo(ws, tabela: Tabela) -> None:
    ws.sheet_properties.tabColor = PRETO
    ws.column_dimensions["A"].width = 38
    ws.column_dimensions["B"].width = 70
    itens = tabela.itens
    total = len(itens)
    revisar = sum(it.revisar for it in itens)
    altas = sum(any(a.severidade == ALTA for a in it.alertas) for it in itens)
    com_preco = sum(it.status == OK for it in itens)
    ws["A1"] = "Tabela de preços extraída do PDF"
    ws["A1"].font = TITULO
    ws["A2"] = f"Gerado em {datetime.now():%d/%m/%Y %H:%M} pelo extrator de tabelas de fornecedor"
    ws["A2"].font = SUB
    linhas = [
        ("Fornecedor", tabela.fornecedor), ("Tabela nº", tabela.numero), ("Vigência a partir de", tabela.vigencia),
        ("Substitui a tabela nº", tabela.substitui), ("Arquivo", tabela.arquivo), ("Páginas", tabela.paginas),
        None,
        ("Linhas extraídas (produto × variação)", total),
        ("Produtos (códigos)", len({it.codigo for it in itens})),
        ("Linhas com preço", com_preco),
        ("Sob consulta / indisponível", total - com_preco),
        ("Aprovadas automaticamente", f"{total - revisar} ({(total - revisar) / max(total, 1):.0%})"),
        ("Linhas para conferência humana", f"{revisar} ({revisar / max(total, 1):.0%})"),
        ("Casos na fila de revisão", len(casos_de_revisao(tabela))),
        ("…das quais bloqueiam o cadastro (Alta)", altas),
        ("Correções do fornecedor aplicadas", len(tabela.erratas)),
        None,
        ("Como ler", "Aba Preços: uma linha por produto e variação. Vermelho = bloqueado até decisão; "
                     "amarelo = conferir; sem cor = aprovado pelas regras."),
        ("", "Aba Revisão: a fila de trabalho do conferente, com o motivo e uma sugestão para cada caso."),
        ("", "Preços sem IPI, como no PDF. A coluna 'Preço c/ IPI' é fórmula e usa a alíquota das condições gerais."),
        ("", "Promoção: 'Preço' é o preço de tabela; o valor promocional e a data-limite ficam nas colunas próprias."),
    ]
    r = 4
    for l in linhas:
        if l is None:
            r += 1
            continue
        ws.cell(row=r, column=1, value=l[0]).font = NEGRITO
        c = ws.cell(row=r, column=2, value=l[1])
        c.font = NORMAL
        c.alignment = Alignment(wrap_text=True, vertical="top", horizontal="left")
        r += 1


def _aba_condicoes(ws, tabela: Tabela) -> None:
    ws.column_dimensions["A"].width = 18
    ws.column_dimensions["B"].width = 100
    ws.column_dimensions["C"].width = 40
    ws["A1"] = "Condições comerciais da tabela"
    ws["A1"].font = TITULO
    r = 3
    _cabecalho(ws, [("Item", 18), ("Condição (texto do fornecedor)", 100)], linha=r)
    for c in tabela.condicoes:
        r += 1
        num, _, texto = c.partition(". ")
        ws.cell(row=r, column=1, value=num).font = NORMAL
        ws.cell(row=r, column=2, value=texto).font = NORMAL
    r += 2
    _cabecalho(ws, [("Grade", 18), ("Revestimento", 100)], linha=r)
    for g, d in tabela.grades:
        r += 1
        ws.cell(row=r, column=1, value=g).font = NORMAL
        ws.cell(row=r, column=2, value=d).font = NORMAL
    r += 2
    _cabecalho(ws, [("Correção", 18), ("Texto da errata", 100), ("Aplicada em", 40)], linha=r)
    for e in tabela.erratas:
        r += 1
        ws.cell(row=r, column=1, value=e.tipo).font = NORMAL
        ws.cell(row=r, column=2, value=e.texto).font = NORMAL
        ws.cell(row=r, column=3, value=", ".join(e.aplicada_em) or "não aplicada").font = NORMAL


def _aba_log(ws, tabela: Tabela) -> None:
    _cabecalho(ws, [("Etapa", 16), ("O que aconteceu", 120)])
    for r, (etapa, msg) in enumerate(tabela.log, start=2):
        ws.cell(row=r, column=1, value=etapa).font = NORMAL
        ws.cell(row=r, column=2, value=msg).font = NORMAL
