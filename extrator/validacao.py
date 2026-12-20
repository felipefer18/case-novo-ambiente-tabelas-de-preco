"""Regras de conferência. A IA (ou o leitor de regras) só lê; quem decide é aqui.

Cada regra marca o item com um alerta. Severidade Alta ou Média manda o item
para a fila de revisão humana. Info só registra o que foi feito.
"""
from __future__ import annotations

import re
from collections import defaultdict
from typing import Optional

from .modelos import (ItemPreco, Tabela, Errata, OK, SOB_CONSULTA, INDISPONIVEL,
                      ALTA, MEDIA, INFO, normalizar)

ORDEM_GRADES = ["grade 1", "grade 2", "grade 3", "grade 4", "couro"]
PRECO_MIN, PRECO_MAX = 50.0, 500_000.0
FATOR_FORA_DA_CURVA = 5.0  # maior/menor preço do mesmo código acima disso é suspeito


def brl(v: Optional[float]) -> str:
    if v is None:
        return "—"
    return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def aplicar_erratas(tabela: Tabela) -> None:
    for e in tabela.erratas:
        alvo = [it for it in tabela.itens if it.codigo == e.codigo]
        texto_n = normalizar(e.texto)
        # se a correção cita uma variação ("couro", "Travertino"), aplica só nela
        especificos = [it for it in alvo if it.revestimento and normalizar(it.revestimento) in texto_n]
        alvo = especificos or alvo
        if not alvo:
            tabela.registrar("Correções", f"Não encontrei o item da correção: {e.texto}")
            continue
        for it in alvo:
            if e.tipo == "preco" and e.valor is not None:
                if it.preco != e.valor:
                    it.preco_impresso, it.preco, it.status = it.preco, e.valor, OK
                    it.alertar("errata", INFO, f"Corrigido pela errata do fornecedor: "
                                               f"{brl(it.preco_impresso)} → {brl(e.valor)}.")
            elif e.tipo == "descontinuado":
                it.disponivel_ate = e.data
                it.alertar("descontinuado", INFO, f"Sai de linha: pedidos aceitos até {e.data}.")
            elif e.tipo == "fim_promocao":
                it.promocao_ate = it.promocao_ate or e.data
                if e.valor is not None and it.preco is not None and abs(it.preco - e.valor) > 0.01:
                    it.alertar("errata-promocao", ALTA,
                               f"Errata diz que após {e.data} o preço volta a {brl(e.valor)}, "
                               f"mas o preço de tabela lido é {brl(it.preco)}.")
                else:
                    it.alertar("promocao-confirmada", INFO,
                               f"Errata confirma: promoção até {e.data}, depois volta a {brl(e.valor)}.")
            else:
                it.alertar("errata-nao-interpretada", MEDIA, f"Correção não interpretada automaticamente: {e.texto}")
            e.aplicada_em.append(f"{it.codigo} {it.variacao}")
        tabela.registrar("Correções", f"Aplicada em {len(alvo)} item(ns): {e.texto}")


def escada_de_grades(itens: list[ItemPreco]) -> None:
    """Em tabela de estofado, o preço sobe da Grade 1 até o Couro. Quem quebra a escada é suspeito."""
    por_codigo: dict[str, list[ItemPreco]] = defaultdict(list)
    for it in itens:
        if normalizar(it.revestimento) in ORDEM_GRADES and it.status == OK and it.preco:
            por_codigo[it.codigo].append(it)
    for codigo, lista in por_codigo.items():
        lista.sort(key=lambda it: ORDEM_GRADES.index(normalizar(it.revestimento)))
        valores = [it.preco for it in lista]
        if _crescente(valores):
            continue
        # culpado = o valor que, se removido, deixa a escada em ordem (o mais fora da curva, se houver vários)
        candidatos = [i for i in range(len(lista)) if _crescente(valores[:i] + valores[i + 1:])]
        if not candidatos:
            for it in lista:
                it.alertar("escada-de-grades", ALTA, "Preços desta linha não sobem da Grade 1 até o Couro.",
                           "Conferir a linha inteira no PDF.")
            continue
        def desvio(i):
            # quanto o valor fica fora da faixa formada pelos outros preços da mesma linha
            resto = valores[:i] + valores[i + 1:]
            lo, hi, v = min(resto), max(resto), valores[i]
            return max(lo / v, v / hi, 1.0)
        i = max(candidatos, key=desvio)
        it = lista[i]
        ant = valores[i - 1] if i > 0 else None
        prox = valores[i + 1] if i + 1 < len(valores) else None
        sugestao = _sugerir_digito(it.preco, ant, prox)
        it.alertar("escada-de-grades", ALTA,
                   f"{brl(it.preco)} quebra a ordem de preço entre as grades "
                   f"(vizinhos: {brl(ant)} e {brl(prox)}). Provável erro de digitação no PDF.",
                   f"Confirmar com o fornecedor. Valor plausível: {brl(sugestao)}." if sugestao
                   else "Confirmar com o fornecedor.")


def preco_fora_da_curva(itens: list[ItemPreco]) -> None:
    """Regra genérica (vale para qualquer layout): no mesmo código, os preços ficam na mesma ordem de grandeza.

    Um valor muito abaixo dos outros do mesmo produto (ex.: 198 ao lado de 1.320) costuma ser dígito faltando.
    Quem já foi apontado pela escada de grades não é repetido aqui.
    """
    por_codigo: dict[str, list[ItemPreco]] = defaultdict(list)
    for it in itens:
        if it.status == OK and it.preco and not any(a.regra == "escada-de-grades" for a in it.alertas):
            por_codigo[it.codigo].append(it)
    for lista in por_codigo.values():
        if len(lista) < 2:
            continue
        menor = min(lista, key=lambda it: it.preco)
        maior = max(lista, key=lambda it: it.preco)
        if maior.preco / menor.preco <= FATOR_FORA_DA_CURVA:
            continue
        mediana = sorted(it.preco for it in lista)[len(lista) // 2]
        suspeitos = [menor] if len(lista) == 2 else [it for it in lista if it.preco < mediana / 3 or it.preco > mediana * 3]
        for it in suspeitos:
            it.alertar("fora-da-curva", ALTA,
                       f"{brl(it.preco)} está muito longe dos outros preços de {it.codigo} "
                       f"(faixa lida: {brl(menor.preco)} a {brl(maior.preco)}). Pode ser dígito faltando ou sobrando.",
                       "Conferir no PDF e confirmar com o fornecedor.")


def _crescente(v: list[float]) -> bool:
    return all(a < b for a, b in zip(v, v[1:]))


def _sugerir_digito(v, ant, prox) -> Optional[float]:
    for fator in (10, 100, 0.1, 0.01):
        c = round(v * fator, 2)
        if (ant is None or c > ant) and (prox is None or c < prox):
            return c
    return None


def checar_itens(tabela: Tabela) -> None:
    vistos: dict = {}
    for it in tabela.itens:
        if it.status == SOB_CONSULTA:
            it.alertar("sob-consulta", MEDIA, "Preço 'sob consulta' no PDF: não há valor para cadastrar.",
                       "Pedir cotação ao fornecedor ou manter fora do cadastro.")
        elif it.status == INDISPONIVEL and not any(a.regra.startswith("ocr") for a in it.alertas):
            it.alertar("indisponivel", INFO, "Combinação não oferecida pelo fornecedor ('—' no PDF).")
        if it.preco is not None and not (PRECO_MIN <= it.preco <= PRECO_MAX):
            it.alertar("faixa", ALTA, f"Preço {brl(it.preco)} fora da faixa esperada.")
        if not re.fullmatch(r"[A-Z]{3}-\d{2,3}", it.codigo):
            it.alertar("codigo", ALTA, f"Código '{it.codigo}' fora do padrão do fornecedor.")
        if not it.produto:
            it.alertar("produto", ALTA, "Produto sem nome.")
        if it.chave in vistos:
            it.alertar("duplicado", ALTA, f"Mesma variação aparece duas vezes (página {vistos[it.chave]}).")
        vistos[it.chave] = it.pagina


def completude(tabela: Tabela) -> list[str]:
    """Todo código que aparece no documento precisa ter virado linha na planilha."""
    lidos = {it.codigo for it in tabela.itens}
    faltando = sorted(tabela.codigos_no_documento - lidos)
    for c in faltando:
        tabela.registrar("Completude", f"Código {c} aparece no PDF mas não foi extraído.")
    return faltando


def comparar_extracoes(principal: list[ItemPreco], outra: list[ItemPreco], nome_outra: str) -> None:
    """Dupla checagem: duas leituras independentes do mesmo PDF. Onde discordam, um humano olha."""
    mapa = {it.chave: it for it in outra}
    for it in principal:
        o = mapa.get(it.chave)
        if o is None:
            it.alertar("dupla-leitura", MEDIA, f"Linha não encontrada pela leitura '{nome_outra}'.")
            continue
        mesmo_preco = (it.preco is None and o.preco is None) or (
            it.preco is not None and o.preco is not None and abs(it.preco - o.preco) < 0.01)
        if not mesmo_preco or it.status != o.status:
            it.alertar("dupla-leitura", ALTA,
                       f"Leituras divergem: {it.metodo} leu {brl(it.preco)} ({it.status}), "
                       f"{nome_outra} leu {brl(o.preco)} ({o.status}).")
        else:
            it.confianca = max(it.confianca, 0.995 if it.metodo != "OCR" else 0.97)
            it.metodo = f"{it.metodo} + {nome_outra} (concordam)"
            # quando a segunda leitura confirma o que o OCR leu, o alerta de OCR vira informativo
            for a in it.alertas:
                if a.regra in ("ocr", "ocr-celula-vazia"):
                    a.severidade = INFO
                    a.mensagem += f" Confirmado pela leitura '{nome_outra}'."
    chaves = {it.chave for it in principal}
    for o in outra:
        if o.chave not in chaves:
            o.alertar("dupla-leitura", ALTA, f"Linha encontrada só pela leitura '{nome_outra}'.")
            principal.append(o)


def ajustar_confianca(itens: list[ItemPreco]) -> None:
    for it in itens:
        pen = sum(0.3 if a.severidade == ALTA else 0.1 if a.severidade == MEDIA else 0 for a in it.alertas)
        it.confianca = round(max(0.0, min(it.confianca, 1.0) - pen), 3)


def validar(tabela: Tabela) -> list[str]:
    aplicar_erratas(tabela)
    escada_de_grades(tabela.itens)
    preco_fora_da_curva(tabela.itens)
    checar_itens(tabela)
    faltando = completude(tabela)
    ajustar_confianca(tabela.itens)
    return faltando


# ---------------------------------------------------------------- fila de revisão humana

from dataclasses import dataclass, field as _field


@dataclass
class Caso:
    """Um caso da fila: um problema num código. 5 grades com o mesmo alerta viram um caso só."""
    id: int
    severidade: str
    codigo: str
    produto: str
    regra: str
    mensagem: str
    sugestao: str
    pagina: int
    itens: list = _field(default_factory=list)

    @property
    def variacoes(self) -> str:
        return ", ".join(it.variacao for it in self.itens)

    @property
    def valores(self) -> str:
        return " / ".join(brl(it.preco) if it.preco is not None else it.status for it in self.itens)


def casos_de_revisao(tabela: Tabela) -> list[Caso]:
    grupos: dict = {}
    for it in tabela.itens:
        for a in it.alertas:
            if a.severidade not in (ALTA, MEDIA):
                continue
            chave = (a.severidade, it.codigo, a.regra, a.mensagem if a.regra != "ocr" else "")
            grupos.setdefault(chave, []).append((it, a))
    ordenados = sorted(grupos.items(), key=lambda kv: (0 if kv[0][0] == ALTA else 1, kv[1][0][0].pagina, kv[0][1]))
    casos = []
    for i, ((sev, codigo, regra, _), lista) in enumerate(ordenados, start=1):
        it, a = lista[0]
        casos.append(Caso(i, sev, codigo, it.produto, regra, a.mensagem, a.sugestao, it.pagina,
                          [x for x, _ in lista]))
    return casos


DECISOES = ["Aprovar como lido", "Corrigir valor", "Pedir ao fornecedor", "Excluir linha"]


def aplicar_decisao(tabela: Tabela, caso: Caso, decisao: str, valor: Optional[float] = None,
                    responsavel: str = "", nome_produto: str = "") -> None:
    """Registra a decisão humana. Nada é apagado: o alerta vira histórico (Info) com quem decidiu."""
    quem = responsavel or "conferente"
    for it in caso.itens:
        for a in it.alertas:
            if a.regra == caso.regra and a.severidade in (ALTA, MEDIA):
                a.severidade = INFO
                a.mensagem += f" → Revisão: {decisao.lower()} ({quem})."
        if nome_produto:
            it.produto = nome_produto
        if decisao == "Corrigir valor" and valor is not None and len(caso.itens) == 1:
            it.preco_impresso = it.preco_impresso if it.preco_impresso is not None else it.preco
            it.preco, it.status = valor, OK
        elif decisao == "Pedir ao fornecedor":
            it.alertar("aguardando-fornecedor", ALTA, f"Aguardando resposta do fornecedor ({quem}).")
        it.confianca = max(it.confianca, 0.99) if decisao != "Pedir ao fornecedor" else it.confianca
    if decisao == "Excluir linha":
        ids = {id(x) for x in caso.itens}
        tabela.itens = [x for x in tabela.itens if id(x) not in ids]
    tabela.registrar("Revisão", f"Caso {caso.id} ({caso.codigo}, {caso.regra}): {decisao}"
                                + (f" para {brl(valor)}" if valor is not None and decisao == "Corrigir valor" else "")
                                + (f"; nome ajustado para '{nome_produto}'" if nome_produto else "")
                                + f" — {quem}.")
