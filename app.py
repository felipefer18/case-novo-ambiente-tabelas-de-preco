"""Telinha do conferente: sobe o PDF, a máquina extrai e valida, a pessoa revisa só as exceções.

Rodar:  streamlit run app.py
"""
from __future__ import annotations

import tempfile
from pathlib import Path

import pandas as pd
import pymupdf
import streamlit as st

from extrator.excel import gerar_planilha
from extrator.modelos import ALTA
from extrator.pipeline import ia_disponivel, processar
from extrator.validacao import DECISOES, aplicar_decisao, casos_de_revisao

EXEMPLO = Path(__file__).parent / "entrada" / "Case_IA_Tabela_de_Precos_Exemplo.pdf"

st.set_page_config(page_title="Tabelas de fornecedor · conferência", page_icon="▪", layout="wide")
st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700;900&display=swap');
html, body, [class*="css"], .stMarkdown, .stButton button, .stDownloadButton button { font-family: 'Lato', sans-serif; }
h1, h2, h3 { font-weight: 300 !important; letter-spacing: .04em; text-transform: uppercase; }
.marca { font-weight: 700; letter-spacing: .25em; font-size: .7rem; color:#545454; border-bottom:2px solid #A21012; display:inline-block; padding-bottom:.2rem; }
.kpi { border-top: 2px solid #000; padding-top: .4rem; }
.kpi .v { font-size: 2.1rem; font-weight: 300; }
.kpi .r { font-size: .78rem; color:#545454; text-transform: uppercase; letter-spacing:.08em; }
.alta { color:#A21012; font-weight:700; }
.stButton button[kind="primary"], .stDownloadButton button { background:#000; border-color:#000; color:#fff; border-radius:0; }
.stButton button { border-radius:0; }
</style>""", unsafe_allow_html=True)

st.markdown('<div class="marca">CASE · NOVO AMBIENTE</div>', unsafe_allow_html=True)
st.markdown("## Tabelas de preço de fornecedor")
st.caption("A IA lê o PDF, regras conferem, uma pessoa decide só as exceções.")

with st.sidebar:
    st.markdown("### Entrada")
    arquivo = st.file_uploader("PDF da tabela de preços", type=["pdf"])
    usar_exemplo = st.checkbox("Usar o PDF de exemplo do case", value=arquivo is None)
    tem_ia = ia_disponivel()
    opcoes = {"Automático": "auto", "Só regras (sem custo, sem internet)": "regras",
              "Híbrido: IA + regras como segunda opinião": "hibrido", "Só IA": "ia"}
    modo_label = st.radio("Como ler", list(opcoes), index=0)
    st.caption("IA disponível ✓ (chave encontrada)" if tem_ia else
               "Sem chave da API: o modo automático usa só regras. Veja o README para ligar a IA.")
    rodar = st.button("Extrair e validar", type="primary", use_container_width=True)

if rodar:
    origem = None
    if arquivo is not None:
        tmp = Path(tempfile.gettempdir()) / arquivo.name
        tmp.write_bytes(arquivo.getvalue())
        origem = tmp
    elif usar_exemplo:
        origem = EXEMPLO
    if origem is None:
        st.warning("Envie um PDF ou marque o exemplo.")
        st.stop()
    with st.status("Processando…", expanded=True) as status:
        tabela = processar(str(origem), opcoes[modo_label], progresso=st.write)
        status.update(label="Pronto", state="complete", expanded=False)
    st.session_state.update(tabela=tabela, pdf=str(origem), decididos=set())

tabela = st.session_state.get("tabela")
if tabela is None:
    st.info("Escolha o PDF na barra lateral e clique em **Extrair e validar**.")
    st.stop()

# ------------------------------------------------------------------ indicadores
itens = tabela.itens
casos = casos_de_revisao(tabela)
total = len(itens)
auto = sum(not it.revisar for it in itens)
st.markdown(f"**{tabela.fornecedor}** · tabela nº {tabela.numero} · vigência a partir de {tabela.vigencia} "
            f"· substitui a nº {tabela.substitui} · {tabela.paginas} páginas")
k = st.columns(4)
for col, (v, r) in zip(k, [
    (total, "linhas produto × variação"),
    (f"{auto / max(total, 1):.0%}", "aprovadas automaticamente"),
    (len(casos), "casos para conferir"),
    (len(tabela.erratas), "correções do fornecedor aplicadas"),
]):
    col.markdown(f'<div class="kpi"><div class="v">{v}</div><div class="r">{r}</div></div>', unsafe_allow_html=True)
st.write("")

aba_rev, aba_precos, aba_cond, aba_log = st.tabs(["Fila de revisão", "Planilha de preços", "Condições e erratas", "Log"])

# ------------------------------------------------------------------ revisão
with aba_rev:
    if not casos:
        st.success("Nada pendente. A planilha está pronta para importar.")
    for caso in casos:
        cor = "alta" if caso.severidade == ALTA else ""
        with st.expander(f"{caso.severidade.upper()} · {caso.codigo} · {caso.produto} — {caso.variacoes}",
                         expanded=caso.severidade == ALTA):
            esq, dir_ = st.columns([3, 2])
            with esq:
                st.markdown(f'<span class="{cor}">{caso.mensagem}</span>', unsafe_allow_html=True)
                if caso.sugestao:
                    st.caption(f"Sugestão: {caso.sugestao}")
                st.write(f"Valor lido: **{caso.valores}** · página {caso.pagina}")
                with st.form(f"f{caso.id}-{caso.codigo}-{caso.regra}"):
                    decisao = st.selectbox("Decisão", DECISOES, key=f"d{caso.id}")
                    valor = None
                    if len(caso.itens) == 1:
                        sug = caso.itens[0].preco or 0.0
                        valor = st.number_input("Valor correto (se for corrigir)", value=float(sug), step=10.0,
                                                key=f"v{caso.id}")
                    nome = st.text_input("Nome do produto (ajuste se o OCR errou)", value=caso.produto,
                                         key=f"n{caso.id}")
                    quem = st.text_input("Responsável", key=f"q{caso.id}")
                    if st.form_submit_button("Registrar decisão"):
                        aplicar_decisao(tabela, caso, decisao, valor if decisao == "Corrigir valor" else None,
                                        quem, nome if nome != caso.produto else "")
                        st.rerun()
            with dir_:
                # mostra o trecho da página do PDF para conferir sem abrir o arquivo
                doc = pymupdf.open(st.session_state["pdf"])
                pix = doc[caso.pagina - 1].get_pixmap(dpi=90)
                st.image(pix.tobytes("png"), caption=f"Página {caso.pagina} do PDF", use_container_width=True)

# ------------------------------------------------------------------ planilha
with aba_precos:
    df = pd.DataFrame([{
        "Código": it.codigo, "Produto": it.produto, "Variação": it.variacao,
        "Preço (R$)": it.preco, "Status": it.status, "Revisar?": "Sim" if it.revisar else "Não",
        "Promocional": it.preco_promocional, "Promoção até": it.promocao_ate,
        "Disponível até": it.disponivel_ate, "Medidas": it.medidas, "Categoria": it.categoria,
        "Confiança": it.confianca, "Página": it.pagina, "Método": it.metodo,
    } for it in itens])
    so_rev = st.toggle("Mostrar só o que precisa de revisão")
    if so_rev:
        df = df[df["Revisar?"] == "Sim"]
    st.dataframe(df, use_container_width=True, hide_index=True, height=520,
                 column_config={"Preço (R$)": st.column_config.NumberColumn(format="R$ %.2f"),
                                "Promocional": st.column_config.NumberColumn(format="R$ %.2f"),
                                "Confiança": st.column_config.ProgressColumn(min_value=0, max_value=1)})

with aba_cond:
    st.markdown("#### Condições gerais")
    for c in tabela.condicoes:
        st.write(c)
    st.markdown("#### Grades")
    st.table(pd.DataFrame(tabela.grades, columns=["Grade", "Revestimento"]))
    st.markdown("#### Correções do fornecedor")
    for e in tabela.erratas:
        st.write(f"• {e.texto}  \n  ↳ aplicada em: {', '.join(e.aplicada_em) or 'nenhum item'}")

with aba_log:
    st.dataframe(pd.DataFrame(tabela.log, columns=["Etapa", "O que aconteceu"]), use_container_width=True,
                 hide_index=True)

st.divider()
pendentes = sum(c.severidade == ALTA for c in casos)
st.download_button(
    "Baixar planilha (.xlsx)", data=gerar_planilha(tabela),
    file_name=f"tabela_precos_n{tabela.numero or 'x'}.xlsx",
    mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
)
if pendentes:
    st.caption(f"{pendentes} caso(s) de prioridade Alta ainda abertos: a planilha sai com eles marcados em vermelho.")
