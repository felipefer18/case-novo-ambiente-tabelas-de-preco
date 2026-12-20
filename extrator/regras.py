"""Leitores determinísticos (sem IA) para os layouts mais comuns de tabela de preço.

- Tabela em grade: uma linha por código, colunas de preço (Grade 1..4, Couro, Preço).
- Lista em cards: título do produto, linha de código e linhas "Acabamento ...... R$ x".
- Capa: fornecedor, número, vigência, condições gerais, grades de tecido, índice.
- Correções (errata).

Eles servem de linha de base sem custo e de segunda opinião para a IA.
"""
from __future__ import annotations

import re
from typing import Optional

from .leitura import Pagina, Palavra, agrupar_linhas, caixa_de, texto_linha
from .modelos import (ItemPreco, Errata, Tabela, OK, SOB_CONSULTA, INDISPONIVEL,
                      MEDIA, INFO, normalizar)

RE_CODIGO = re.compile(r"\b([A-Z]{3}-\d{2,3})\b")
RE_DINHEIRO = re.compile(r"(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{2}|\d{3,})")
RE_DATA = re.compile(r"\d{2}/\d{2}/\d{4}")
PALAVRAS_CABECALHO = {"codigo", "produto", "configuracao", "medidas", "grade", "couro",
                      "acabamento", "preco", "valor", "variacao", "modelo", "descricao"}
VAZIO = {"—", "–", "-", "--", "n/d", "nd"}


# ---------------------------------------------------------------- dinheiro

def ler_valor(texto: str) -> tuple[Optional[float], bool]:
    """Converte '9.870,00' em 9870.0. Devolve (valor, formato_incompleto)."""
    m = RE_DINHEIRO.search(texto or "")
    if not m:
        return None, False
    bruto = m.group(1)
    incompleto = "," not in bruto
    valor = float(bruto.replace(".", "").replace(",", "."))
    return valor, incompleto


def interpretar_celula(texto: str) -> tuple[Optional[float], str, bool]:
    t = (texto or "").strip()
    n = normalizar(t)
    if "consulta" in n:
        return None, SOB_CONSULTA, False
    if not t or n in VAZIO:
        return None, INDISPONIVEL, False
    valor, incompleto = ler_valor(t)
    if valor is None:
        return None, INDISPONIVEL, False
    return valor, OK, incompleto


# ---------------------------------------------------------------- capa

def ler_capa(pagina: Pagina, tabela: Tabela) -> dict[int, str]:
    """Lê metadados, condições e grades. Devolve o índice {página: seção}."""
    texto = pagina.texto
    maiores = sorted(pagina.palavras, key=lambda w: -w.tamanho)
    if maiores:
        tam = maiores[0].tamanho
        tabela.fornecedor = " ".join(w.texto for w in sorted(
            [w for w in pagina.palavras if w.tamanho == tam], key=lambda w: (w.top, w.x0)))
    if m := re.search(r"TABELA DE PRE[ÇC]OS\s*N[º°o]\s*(\d+)", texto, re.I):
        tabela.numero = m.group(1)
    if m := re.search(r"vig[êe]ncia a partir de (\d{2}/\d{2}/\d{4})", texto, re.I):
        tabela.vigencia = m.group(1)
    if m := re.search(r"substitui a tabela n[º°o]\s*(\d+)", texto, re.I):
        tabela.substitui = m.group(1)

    linhas = [texto_linha(l) for l in agrupar_linhas(pagina.palavras)]
    secao = ""
    indice: dict[int, str] = {}
    for linha in linhas:
        n = normalizar(linha)
        if n.startswith("condicoes gerais"):
            secao = "condicoes"; continue
        if n.startswith("grades de tecido") or n.startswith("grades de revestimento"):
            secao = "grades"; continue
        if n.startswith("nesta tabela") or n.startswith("indice"):
            secao = "indice"; continue
        if n.startswith("atendimento"):
            secao = ""; continue
        if secao == "condicoes" and re.match(r"^\d+\.\s", linha):
            tabela.condicoes.append(linha)
        elif secao == "grades":
            if m := re.match(r"^(Grade \d+|Couro)\s+(.+)$", linha):
                tabela.grades.append((m.group(1), m.group(2)))
        elif secao == "indice":
            if m := re.match(r"^(.+?)\s*\.{3,}\s*p[áa]ginas?\s+([\d\s,e]+)$", linha):
                nome = m.group(1).strip()
                for num in re.findall(r"\d+", m.group(2)):
                    indice.setdefault(int(num), nome)
    tabela.registrar("Capa", f"Fornecedor '{tabela.fornecedor}', tabela nº {tabela.numero}, "
                             f"vigência {tabela.vigencia}, substitui nº {tabela.substitui}; "
                             f"{len(tabela.condicoes)} condições, {len(tabela.grades)} grades.")
    return indice


def titulo_pagina(pagina: Pagina) -> str:
    candidatas = [w for w in pagina.palavras if w.tamanho >= 14]
    if not candidatas:
        return ""
    linha = agrupar_linhas(candidatas)[0]
    return re.sub(r"\s*\(continua[çc][ãa]o\)", "", texto_linha(linha), flags=re.I).strip()


# ---------------------------------------------------------------- tabela em grade

def _juntar_cabecalho(linha: list[Palavra], folga: float) -> list[Palavra]:
    """'Grade' + '1' viram uma coluna só; 'Medidas' + '(cm)' também."""
    colunas: list[Palavra] = []
    for w in linha:
        if colunas and w.x0 - colunas[-1].x1 < folga:
            c = colunas[-1]
            colunas[-1] = Palavra(f"{c.texto} {w.texto}", c.x0, w.x1, c.top, c.bottom, c.negrito, c.tamanho)
        else:
            colunas.append(Palavra(w.texto, w.x0, w.x1, w.top, w.bottom, w.negrito, w.tamanho))
    return colunas


def _eh_cabecalho(linha: list[Palavra]) -> bool:
    palavras = {normalizar(re.sub(r"[^\wÀ-ú]", " ", w.texto)).split(" ")[0] for w in linha}
    return len(palavras & PALAVRAS_CABECALHO) >= 3


def _tipo_coluna(nome: str) -> str:
    n = normalizar(nome)
    if n.startswith("codigo") or n.startswith("ref"):
        return "codigo"
    if n.startswith("produto") or n.startswith("modelo") or n.startswith("descricao"):
        return "produto"
    if n.startswith("configuracao") or n.startswith("versao"):
        return "configuracao"
    if n.startswith("medida"):
        return "medidas"
    if n.startswith("acabamento") or n.startswith("variacao") or n.startswith("cor"):
        return "acabamento"
    if re.match(r"^(grade \d+|couro|preco|valor)", n):
        return "preco"
    return "outro"


def _coluna_da_palavra(w: Palavra, colunas: list[dict]) -> Optional[dict]:
    melhor, sobreposicao = None, 0.0
    for c in colunas:
        s = min(w.x1, c["x1"]) - max(w.x0, c["x0"])
        if s > sobreposicao:
            melhor, sobreposicao = c, s
    if melhor:
        return melhor
    anteriores = [c for c in colunas if c["x0"] <= w.x0 + 1]
    return anteriores[-1] if anteriores else (colunas[0] if colunas else None)


def ler_tabelas_em_grade(pagina: Pagina, categoria: str, contexto: Optional[dict] = None) -> list[ItemPreco]:
    """contexto guarda o último produto lido, porque uma tabela pode continuar na página seguinte
    sem repetir o nome (IPE-03 é continuação do Sofá Ipê da página anterior)."""
    contexto = contexto if contexto is not None else {}
    ocr = pagina.metodo == "OCR"
    linhas = agrupar_linhas(pagina.palavras, tolerancia=7.0 if ocr else 3.0)
    itens: list[ItemPreco] = []
    colunas: Optional[list[dict]] = None
    atual: dict = {}
    mesma_secao = contexto.get("categoria") == categoria
    produto_ant = contexto.get("produto", "") if mesma_secao else ""
    descricao_ant = contexto.get("descricao", "") if mesma_secao else ""

    for linha in linhas:
        if _eh_cabecalho(linha):
            cab = _juntar_cabecalho(linha, folga=8.0)
            colunas = [{"nome": c.texto, "tipo": _tipo_coluna(c.texto), "x0": c.x0, "x1": c.x1}
                       for c in cab]
            if not any(c["tipo"] == "codigo" for c in colunas):
                # o OCR às vezes perde a palavra "Código": a coluna fica à esquerda de "Produto"
                prod = next((c for c in colunas if c["tipo"] == "produto"), None)
                if prod:
                    colunas.insert(0, {"nome": "Código", "tipo": "codigo", "x0": 0, "x1": prod["x0"] - 2})
            if colunas_anteriores_eram_outras(colunas, contexto):
                produto_ant, descricao_ant = "", ""
            atual = {}
            continue
        if colunas is None:
            continue

        celulas: dict[str, list[Palavra]] = {}
        for w in linha:
            c = _coluna_da_palavra(w, colunas)
            if c:
                celulas.setdefault(c["nome"], []).append(w)
        tipo_de = {c["nome"]: c["tipo"] for c in colunas}
        texto_de = {nome: " ".join(w.texto for w in ws) for nome, ws in celulas.items()}
        conf_linha = min((w.confianca for w in linha), default=1.0)

        cod_txt = next((texto_de[n] for n in texto_de if tipo_de[n] == "codigo"), "")
        m = RE_CODIGO.search(cod_txt) or RE_CODIGO.search(texto_linha(linha)[:12])
        if m:
            produto = next((texto_de[n] for n in texto_de if tipo_de[n] == "produto"), "").strip()
            if produto:
                produto_ant, descricao_ant = produto, ""
            atual = {
                "codigo": m.group(1),
                "produto": produto or produto_ant,
                "configuracao": next((texto_de[n] for n in texto_de if tipo_de[n] == "configuracao"), ""),
                "medidas": next((texto_de[n] for n in texto_de if tipo_de[n] == "medidas"), ""),
                "linha": texto_linha(linha),
                "conf": conf_linha,
                "herdou_nome": not produto,
                "pagina_nome": contexto.get("pagina") if not produto and contexto.get("pagina") != pagina.numero else None,
                "codigo_nome": contexto.get("codigo") if not produto else m.group(1),
            }
            if produto:
                contexto.update(pagina=pagina.numero, codigo=m.group(1))
            contexto.update(categoria=categoria, produto=atual["produto"], descricao=descricao_ant)
            _emitir_linha(atual, colunas, texto_de, itens, pagina, categoria, descricao_ant, celulas, linha)
            continue

        if not atual:
            continue
        tipos_presentes = {tipo_de[n] for n in texto_de}
        if tipos_presentes == {"produto"}:
            # linha de descrição embaixo do nome do produto
            descricao_ant = (descricao_ant + " " + texto_de[next(iter(texto_de))]).strip()
            contexto["descricao"] = descricao_ant
            for it in itens:
                if it.produto == produto_ant and not it.descricao:
                    it.descricao = descricao_ant
            continue
        tem_valor = any(tipo_de[n] == "preco" and (RE_DINHEIRO.search(t) or "consulta" in normalizar(t))
                        for n, t in texto_de.items())
        if tem_valor and tipos_presentes <= {"acabamento", "preco", "medidas"}:
            # continuação: outro acabamento do mesmo código (ex.: Travertino embaixo de Freijó)
            atual = dict(atual, linha=texto_linha(linha), conf=conf_linha)
            _emitir_linha(atual, colunas, texto_de, itens, pagina, categoria, descricao_ant, celulas, linha)
            continue
        # qualquer outra coisa (nota de rodapé, "continua na próxima página") encerra a tabela
        atual = {}
    return itens


def colunas_anteriores_eram_outras(colunas: list[dict], contexto: dict) -> bool:
    assinatura = tuple(c["tipo"] for c in colunas if c["tipo"] != "codigo")
    mudou = contexto.get("assinatura") not in (None, assinatura)
    contexto["assinatura"] = assinatura
    return mudou


def _emitir_linha(atual, colunas, texto_de, itens, pagina, categoria, descricao, celulas=None, linha=None):
    precos = [c for c in colunas if c["tipo"] == "preco"]
    acab = next((texto_de[c["nome"]] for c in colunas if c["tipo"] == "acabamento" and c["nome"] in texto_de), "")
    ocr = pagina.metodo == "OCR"
    for c in precos:
        if len(precos) == 1 and c["nome"] not in texto_de and not acab:
            continue
        bruto = texto_de.get(c["nome"], "")
        valor, status, incompleto = interpretar_celula(bruto)
        revest = acab if len(precos) == 1 else c["nome"]
        partes = [p for p in (atual["configuracao"], revest) if p and normalizar(p) != "unica"]
        item = ItemPreco(
            codigo=atual["codigo"], produto=atual["produto"], variacao=" · ".join(partes) or "Única",
            preco=valor, status=status, categoria=categoria, descricao=descricao,
            configuracao=atual["configuracao"], revestimento=revest, medidas=_medidas(atual["medidas"]),
            pagina=pagina.numero, metodo=pagina.metodo, texto_origem=atual["linha"],
            confianca=round(0.99 if not ocr else 0.9 * atual["conf"], 3),
        )
        if linha:
            item.caixa_linha = caixa_de(linha)
            palavras_cel = (celulas or {}).get(c["nome"], [])
            item.caixa = caixa_de(palavras_cel) or [round(c["x0"], 1), item.caixa_linha[1],
                                                     round(c["x1"], 1), item.caixa_linha[3]]
        if incompleto:
            item.alertar("formato", INFO, f"Valor impresso sem centavos ('{bruto.strip()}'); normalizado para {valor:,.2f}.")
        if ocr:
            item.alertar("ocr", MEDIA, "Página escaneada lida por OCR: confirmar nome (acentos) e valor no PDF.")
            if status == INDISPONIVEL and not bruto:
                item.alertar("ocr-celula-vazia", MEDIA,
                             f"Célula de {c['nome']} vazia na página escaneada: confirmar se é '—' (não disponível).")
        if atual.get("pagina_nome"):
            prefixo_ok = atual["codigo"].split("-")[0] == (atual.get("codigo_nome") or "").split("-")[0]
            if prefixo_ok:
                item.alertar("nome-herdado", INFO, f"Nome '{atual['produto']}' vem da página {atual['pagina_nome']} "
                                                   f"(tabela continua); confirmado pelo prefixo do código.")
            else:
                item.alertar("nome-herdado", MEDIA, f"Nome '{atual['produto']}' herdado da tabela da página "
                                                    f"{atual['pagina_nome']} (a linha não repete o nome).",
                             "Confirmar que o código pertence a esse produto.")
        elif atual.get("herdou_nome"):
            item.alertar("nome-herdado", INFO, f"Nome do produto herdado da linha de cima ('{atual['produto']}').")
        itens.append(item)


def _medidas(texto: str) -> str:
    t = re.sub(r"\s*[×xX]\s*", " × ", texto or "").strip()
    return re.sub(r"\s*cm$", "", t)


# ---------------------------------------------------------------- lista em cards

def ler_cards(pagina: Pagina, categoria: str) -> tuple[list[ItemPreco], list[str]]:
    """Layout de cards em duas colunas, com linhas 'Acabamento ....... R$ 0,00'.
    Devolve os itens e as linhas da seção de correções (se houver)."""
    palavras = pagina.palavras
    corte = next((w.top for w in palavras if normalizar(w.texto).startswith("correc") and w.negrito), pagina.altura)
    rodape = pagina.altura - 45
    corpo = [w for w in palavras if 95 < w.top < corte - 2 and w.tamanho < 14]
    meio = pagina.largura / 2
    itens: list[ItemPreco] = []
    for lado in ([w for w in corpo if w.x0 < meio], [w for w in corpo if w.x0 >= meio]):
        itens += _ler_coluna_de_cards(agrupar_linhas(lado), pagina, categoria)

    correcoes: list[str] = []
    for linha in agrupar_linhas([w for w in palavras if corte <= w.top < rodape]):
        t = texto_linha(linha)
        if normalizar(t).startswith("correc"):
            continue
        if t.startswith("•") or not correcoes:
            correcoes.append(t.lstrip("• ").strip())
        else:
            correcoes[-1] += " " + t
    return itens, correcoes


def _ler_coluna_de_cards(linhas, pagina, categoria) -> list[ItemPreco]:
    itens: list[ItemPreco] = []
    produto, descricao, codigo, config, medidas = "", "", "", "", ""
    estrelas: list[ItemPreco] = []
    for linha in linhas:
        t = texto_linha(linha)
        primeira = linha[0]
        if primeira.negrito and primeira.tamanho >= 10.5:
            produto, descricao, codigo, config, medidas = t, "", "", "", ""
            continue
        if primeira.negrito and RE_CODIGO.match(t):
            codigo = RE_CODIGO.match(t).group(1)
            resto = t[len(codigo):].strip(" ·-")
            if re.search(r"\d\s*×|Ø", resto):
                medidas, config = _medidas(resto), ""
            else:
                medidas, config = "", resto
            continue
        if t.startswith("*"):
            data = RE_DATA.search(t)
            for it in estrelas:
                if data and "promo" in normalizar(t):
                    it.promocao_ate = data.group(0)
                it.alertar("nota", INFO, f"Nota do fornecedor: {t}")
            continue
        if ("R$" in t or "consulta" in normalizar(t)) and codigo:
            rotulo = re.split(r"\s*\.{2,}", t)[0].strip()
            precos = [w for w in linha if RE_DINHEIRO.fullmatch(w.texto.replace("R$", "")) and w.texto != "R$"]
            riscados = [w for w in precos if w.riscada]
            vigentes = [w for w in precos if not w.riscada]
            if "consulta" in normalizar(t) and not precos:
                valor, status, incompleto = None, SOB_CONSULTA, False
            else:
                valor, status, incompleto = interpretar_celula(vigentes[-1].texto if vigentes else "")
            estrela = rotulo.endswith("*")
            rotulo = rotulo.rstrip("*").strip()
            partes = [p for p in (config, rotulo) if p]
            item = ItemPreco(
                codigo=codigo, produto=produto, variacao=" · ".join(partes), preco=valor, status=status,
                categoria=categoria, descricao=descricao, configuracao=config, revestimento=rotulo,
                medidas=medidas, pagina=pagina.numero, metodo=pagina.metodo, texto_origem=t, confianca=0.99,
                caixa=caixa_de(precos) or caixa_de(linha), caixa_linha=caixa_de(linha),
            )
            if incompleto:
                item.alertar("formato", INFO, f"Valor impresso sem centavos ('{vigentes[-1].texto}'); "
                                              f"normalizado para {valor:,.2f}.")
            if riscados:
                original, _ = ler_valor(riscados[0].texto)
                # preço cheio fica como preço de tabela; o valor com desconto vira promocional
                item.preco_promocional, item.preco = item.preco, original
                item.alertar("promocao", INFO, f"Preço riscado R$ {original:,.2f} e preço promocional "
                                               f"R$ {item.preco_promocional:,.2f} no PDF.")
            itens.append(item)
            if estrela:
                estrelas.append(item)
            continue
        if not codigo and produto and not primeira.negrito:
            descricao = (descricao + " " + t).strip()
            for it in itens:
                if it.produto == produto:
                    it.descricao = descricao
    return itens


# ---------------------------------------------------------------- correções

def interpretar_correcoes(linhas: list[str]) -> list[Errata]:
    erratas = []
    for t in linhas:
        e = Errata(texto=t)
        if m := RE_CODIGO.search(t):
            e.codigo = m.group(1)
        n = normalizar(t)
        datas = RE_DATA.findall(t)
        if "sai de linha" in n or "descontinuad" in n or "fora de linha" in n:
            e.tipo, e.data = "descontinuado", datas[0] if datas else ""
        elif "volta a valer" in n or "depois de" in n:
            e.tipo, e.data = "fim_promocao", datas[0] if datas else ""
            e.valor, _ = ler_valor(t.split("valer", 1)[-1])
        elif "R$" in t:
            e.tipo = "preco"
            e.valor, _ = ler_valor(t.split("R$", 1)[1])
        else:
            e.tipo = "outro"
        erratas.append(e)
    return erratas
