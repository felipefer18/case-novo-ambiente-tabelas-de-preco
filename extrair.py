"""Linha de comando: python extrair.py entrada/tabela.pdf [--modo auto|regras|ia|hibrido] [--saida pasta]"""
import argparse
import json
import sys
from pathlib import Path

from extrator.excel import gerar_planilha
from extrator.pipeline import MODOS, processar
from extrator.validacao import aplicar_decisao, casos_de_revisao


def main() -> int:
    ap = argparse.ArgumentParser(description="Lê uma tabela de preços em PDF e gera a planilha conferida.")
    ap.add_argument("pdf")
    ap.add_argument("--modo", choices=MODOS, default="auto",
                    help="auto = híbrido se houver chave da API, senão só regras")
    ap.add_argument("--saida", default="saida")
    ap.add_argument("--decisoes", help="JSON com as decisões da fila de revisão; gera a planilha já conferida")
    args = ap.parse_args()

    tabela = processar(args.pdf, args.modo)
    Path(args.saida).mkdir(exist_ok=True)
    sufixo = ""
    if args.decisoes:
        casos = {c.id: c for c in casos_de_revisao(tabela)}
        for d in json.loads(Path(args.decisoes).read_text(encoding="utf-8")):
            caso = casos.get(int(d["caso"]))
            if caso:
                aplicar_decisao(tabela, caso, d["decisao"], d.get("valor"), d.get("responsavel", ""), d.get("nome_produto", ""))
        sufixo = "_conferida"
    nome = f"tabela_precos_{_slug(tabela.fornecedor)}_n{tabela.numero or 'x'}{sufixo}.xlsx"
    destino = Path(args.saida) / nome
    gerar_planilha(tabela, str(destino))
    print(f"Planilha gerada: {destino}")
    return 0


def _slug(t: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    return "_".join(t.lower().split()) or "fornecedor"


if __name__ == "__main__":
    sys.exit(main())
