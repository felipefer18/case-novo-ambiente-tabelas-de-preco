"""Orquestra: ler PDF -> extrair (regras e/ou IA) -> validar -> tabela pronta para a planilha."""
from __future__ import annotations

import os
import re
from pathlib import Path

from . import regras
from .leitura import ler_pdf
from .modelos import Tabela
from .validacao import validar, comparar_extracoes

MODOS = ("auto", "regras", "ia", "hibrido")
RE_VALOR_EM_REAIS = re.compile(r"\d{1,3}(?:\.\d{3})*,\d{2}")


def ia_disponivel() -> bool:
    try:
        from dotenv import load_dotenv
        load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    except ImportError:
        pass
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"))


def processar(caminho_pdf: str, modo: str = "auto", progresso=print) -> Tabela:
    if modo == "auto":
        modo = "hibrido" if ia_disponivel() else "regras"
    tabela = Tabela(arquivo=Path(caminho_pdf).name)
    tabela.registrar("Início", f"Modo de extração: {modo}.")

    paginas = ler_pdf(caminho_pdf)
    tabela.paginas = len(paginas)
    for p in paginas:
        tabela.codigos_no_documento |= set(regras.RE_CODIGO.findall(p.texto))
        extra = f" (confiança média do OCR {p.confianca_media:.0%})" if p.metodo == "OCR" else ""
        tabela.registrar("Leitura", f"Página {p.numero}: {p.metodo}, {len(p.palavras)} palavras{extra}.")
        if p.metodo == "OCR indisponível":
            tabela.registrar("Aviso", f"A página {p.numero} é escaneada e o OCR não está instalado nesta versão: "
                                      "ela não foi lida. Rode localmente (com OCR) ou ative a IA para ler essa página.")
    progresso(f"PDF lido: {len(paginas)} páginas.")

    # capa e índice valem para os dois modos
    indice = regras.ler_capa(paginas[0], tabela)

    itens_regras, correcoes = [], []
    if True:  # as regras sempre rodam: custo zero, e servem de reserva se a IA falhar
        contexto: dict = {}
        # sem o índice "Nesta tabela" a primeira página não é uma capa conhecida: ela também pode ter preços
        paginas_de_dados = paginas[1:] if indice else paginas
        sem_leitura: list[tuple[int, int]] = []
        for p in paginas_de_dados:
            categoria = indice.get(p.numero) or regras.titulo_pagina(p) or "Sem categoria"
            achados = regras.ler_tabelas_em_grade(p, categoria, contexto)
            if not achados:
                achados, corr = regras.ler_cards(p, categoria)
                correcoes += corr
            else:
                _, corr = regras.ler_cards(p, categoria) if "correç" in p.texto.lower() else ([], [])
                correcoes += corr
            itens_regras += achados
            tabela.registrar("Regras", f"Página {p.numero} ({categoria}): {len(achados)} linhas.")
            valores = len(RE_VALOR_EM_REAIS.findall(p.texto))
            if not achados and valores >= 4:
                sem_leitura.append((p.numero, valores))
        progresso(f"Leitura por regras: {len(itens_regras)} linhas.")

    if modo in ("ia", "hibrido"):
        from .ia import extrair_com_ia
        progresso("Enviando o PDF para o Claude...")
        try:
            resultado = extrair_com_ia(caminho_pdf, indice)
        except Exception as erro:  # sem crédito, sem rede, chave inválida...
            resultado = None
            msg = f"IA indisponível ({type(erro).__name__}: {str(erro)[:160]}). Seguindo só com as regras."
            tabela.registrar("IA", msg)
            progresso(msg)
    else:
        resultado = None

    if resultado is not None:
        tabela.registrar("IA", f"Claude ({resultado.modelo}) leu {len(resultado.itens)} linhas e "
                               f"{len(resultado.correcoes)} correções; {resultado.tokens}.")
        progresso(f"Leitura pela IA: {len(resultado.itens)} linhas.")
        if modo == "ia":
            tabela.itens = resultado.itens
            correcoes = resultado.correcoes
        else:
            # a IA é a leitura principal; as regras são a segunda opinião
            tabela.itens = resultado.itens
            comparar_extracoes(tabela.itens, itens_regras, "Regras")
            correcoes = resultado.correcoes or correcoes
    else:
        tabela.itens = itens_regras

    tabela.erratas = regras.interpretar_correcoes(correcoes)
    faltando = validar(tabela)
    avisar_do_documento(tabela, paginas_sem_linhas(sem_leitura, tabela))
    # ordem do documento: página, depois a ordem em que os leitores encontraram (ordenação estável)
    tabela.itens.sort(key=lambda it: it.pagina)
    progresso(f"Validação concluída: {sum(it.revisar for it in tabela.itens)} linhas para revisar"
              + (f"; códigos não extraídos: {', '.join(faltando)}" if faltando else "."))
    return tabela


def paginas_sem_linhas(sem_leitura: list[tuple[int, int]], tabela: Tabela) -> list[tuple[int, int]]:
    """Páginas com valores em R$ mas sem nenhuma linha lida (a leitura por IA, quando houve, já preencheu a tabela)."""
    return [(n, v) for n, v in sem_leitura if not any(it.pagina == n for it in tabela.itens)]


def avisar_do_documento(tabela: Tabela, paginas_sem_leitura: list[tuple[int, int]]) -> None:
    """Avisos do documento inteiro: o que a máquina NÃO conseguiu ler também precisa aparecer, nunca falhar em silêncio."""
    if not tabela.itens:
        tabela.registrar("Aviso", "Nenhuma linha de preço foi lida deste PDF: o layout não é um dos que as regras conhecem. "
                                  "Nada foi extraído e nada deve ser considerado conferido. Rode o modo com IA ou digite à mão.")
        return
    for numero, valores in paginas_sem_leitura:
        tabela.registrar("Aviso", f"A página {numero} tem {valores} valores em R$, mas nenhuma linha foi lida dela. Confira no PDF.")
    faltam = [nome for nome, v in (("fornecedor", tabela.fornecedor), ("número da tabela", tabela.numero),
                                   ("vigência", tabela.vigencia)) if not v]
    if faltam:
        tabela.registrar("Aviso", "Não encontrei " + ", ".join(faltam) + " no PDF: confira antes de importar.")


def _ordem_codigo(c: str):
    m = re.match(r"([A-Z]+)-(\d+)", c)
    return (m.group(1), int(m.group(2))) if m else (c, 0)
