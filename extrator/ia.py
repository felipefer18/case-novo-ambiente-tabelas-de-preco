"""Leitura do PDF pelo Claude (texto + imagem de cada página, inclusive as escaneadas).

Princípio: a IA LÊ, não DECIDE. Ela devolve exatamente o que está impresso
(sem aplicar correções, sem "consertar" valores estranhos) num formato fixo (JSON Schema).
As correções do fornecedor voltam separadas e quem aplica e confere é validacao.py,
com regras auditáveis. Assim um erro da IA aparece na fila de revisão em vez de sumir.
"""
from __future__ import annotations

import base64
import json
import os
from dataclasses import dataclass

from .modelos import ItemPreco, OK, SOB_CONSULTA, INDISPONIVEL, INFO

MODELO_PADRAO = "claude-opus-5-5"

_num = {"anyOf": [{"type": "number"}, {"type": "null"}]}
ESQUEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["itens", "correcoes"],
    "properties": {
        "itens": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["codigo", "produto", "descricao", "categoria", "configuracao", "revestimento",
                             "medidas", "preco", "status", "preco_promocional", "promocao_ate", "pagina"],
                "properties": {
                    "codigo": {"type": "string"},
                    "produto": {"type": "string", "description": "Nome do produto, com acentos, repetido em toda linha"},
                    "descricao": {"type": "string"},
                    "categoria": {"type": "string", "description": "Seção do catálogo onde o item está"},
                    "configuracao": {"type": "string", "description": "Ex.: 2 lugares, Módulo de canto, Assento a 65 cm (balcão). Vazio se não houver"},
                    "revestimento": {"type": "string", "description": "Coluna de preço ou acabamento: Grade 1, Couro, Freijó, 'Freijó, tecido Grade 1'"},
                    "medidas": {"type": "string", "description": "Como impresso, sem 'cm'. Ex.: 180 × 95 × 80"},
                    "preco": {**_num, "description": "Preço de tabela EXATAMENTE como impresso. Se houver valor riscado, é o riscado."},
                    "status": {"type": "string", "enum": [OK, SOB_CONSULTA, INDISPONIVEL]},
                    "preco_promocional": {**_num, "description": "Valor promocional quando há preço riscado; senão null"},
                    "promocao_ate": {"type": "string", "description": "dd/mm/aaaa ou vazio"},
                    "pagina": {"type": "integer"},
                },
            },
        },
        "correcoes": {
            "type": "array",
            "description": "Cada correção/errata do fornecedor, com o texto literal",
            "items": {"type": "string"},
        },
    },
}

INSTRUCOES = """Você recebe a tabela de preços de um fornecedor de móveis em PDF. Extraia TODAS as combinações
de produto × variação × preço, uma linha por combinação.

Regras:
- Leia todas as páginas, inclusive páginas escaneadas.
- Copie os valores EXATAMENTE como impressos. Não aplique as correções da errata e não corrija valores
  que pareçam errados: um sistema de regras faz isso depois. As correções vão no campo "correcoes".
- Tabela em grade (Grade 1..4, Couro): uma linha por célula. "—" vira status "Indisponível" com preco null;
  "sob consulta" vira status "Sob consulta" com preco null.
- Quando o nome do produto aparece só na primeira linha de um grupo, repita-o nas linhas seguintes,
  inclusive quando a tabela continua na página seguinte.
- Preço riscado seguido de outro valor: preco = valor riscado, preco_promocional = o outro valor e
  promocao_ate = a data da nota de rodapé ligada ao asterisco.
- Valores em reais como número (9.870,00 -> 9870.0). Não invente linhas que não estão no PDF."""


@dataclass
class ResultadoIA:
    itens: list[ItemPreco]
    correcoes: list[str]
    modelo: str
    tokens: str


def extrair_com_ia(caminho_pdf: str, indice: dict[int, str] | None = None) -> ResultadoIA:
    import anthropic

    modelo = os.environ.get("CLAUDE_MODELO", MODELO_PADRAO)
    with open(caminho_pdf, "rb") as f:
        pdf_b64 = base64.standard_b64encode(f.read()).decode()

    client = anthropic.Anthropic()
    # fallbacks="default": se o modelo recusar por engano, o servidor tenta outro modelo na mesma chamada
    with client.beta.messages.stream(
        model=modelo,
        max_tokens=64000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "high", "format": {"type": "json_schema", "schema": ESQUEMA}},
        system=INSTRUCOES,
        messages=[{
            "role": "user",
            "content": [
                {"type": "document", "source": {"type": "base64", "media_type": "application/pdf", "data": pdf_b64}},
                {"type": "text", "text": "Extraia a tabela de preços deste PDF."},
            ],
        }],
    ) as stream:
        resposta = stream.get_final_message()

    if resposta.stop_reason == "refusal":
        raise RuntimeError("O modelo recusou a requisição.")
    if resposta.stop_reason == "max_tokens":
        raise RuntimeError("A resposta da IA foi cortada (max_tokens). Divida o PDF em partes.")
    texto = next(b.text for b in resposta.content if b.type == "text")
    dados = json.loads(texto)

    itens = []
    for d in dados["itens"]:
        partes = [p for p in (d["configuracao"], d["revestimento"]) if p and p.lower() not in ("única", "unica")]
        it = ItemPreco(
            codigo=d["codigo"].strip(), produto=d["produto"].strip(), variacao=" · ".join(partes) or "Única",
            preco=d["preco"], status=d["status"], categoria=(indice or {}).get(d["pagina"]) or d["categoria"],
            descricao=d["descricao"], configuracao=d["configuracao"], revestimento=d["revestimento"],
            medidas=d["medidas"].replace(" cm", ""), preco_promocional=d["preco_promocional"],
            promocao_ate=d["promocao_ate"], pagina=d["pagina"], metodo="IA (Claude)", confianca=0.95,
        )
        if it.preco_promocional is not None:
            it.alertar("promocao", INFO, f"Preço promocional {it.preco_promocional:,.2f} até {it.promocao_ate or '?'}.")
        itens.append(it)

    u = resposta.usage
    tokens = f"{u.input_tokens} tokens de entrada, {u.output_tokens} de saída"
    return ResultadoIA(itens, dados["correcoes"], resposta.model, tokens)
