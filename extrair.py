"""Linha de comando: python extrair.py entrada/tabela.pdf [--modo auto|regras|ia|hibrido] [--saida pasta]"""
import argparse
import sys
from pathlib import Path

from extrator.excel import gerar_planilha
from extrator.pipeline import MODOS, processar


def main() -> int:
    ap = argparse.ArgumentParser(description="Lê uma tabela de preços em PDF e gera a planilha conferida.")
    ap.add_argument("pdf")
    ap.add_argument("--modo", choices=MODOS, default="auto",
                    help="auto = híbrido se houver chave da API, senão só regras")
    ap.add_argument("--saida", default="saida")
    args = ap.parse_args()

    tabela = processar(args.pdf, args.modo)
    Path(args.saida).mkdir(exist_ok=True)
    nome = f"tabela_precos_{_slug(tabela.fornecedor)}_n{tabela.numero or 'x'}.xlsx"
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
