# Tabelas de preço de fornecedor → planilha conferida

Protótipo do case prático **Analista de IA e Automação de Processos – Novo Ambiente**.

Todo mês chegam tabelas de preço de fornecedores em PDF, cada uma num formato, e alguém confere e digita os preços.
Este protótipo lê o PDF, monta uma planilha com **produto, variação e preço** e manda para uma pessoa
**só as linhas que a máquina não consegue garantir**.

> **IA lê, regras conferem, pessoa decide.** O modelo de IA nunca "conserta" um preço sozinho: ele copia o que está
> impresso. Correções do fornecedor, erros de digitação e páginas escaneadas passam por regras explícitas, e o que
> sobra vai para uma fila de revisão com o motivo e uma sugestão.

## Resultado com o PDF do case

| | |
|---|---|
| Linhas extraídas (produto × variação) | **104** (24 códigos, 5 páginas, nenhum código perdido) |
| Aprovadas automaticamente | **90%** (94 linhas) |
| Fila de conferência humana | **6 casos** (1 bloqueante) |
| Correções do fornecedor aplicadas | 3 |

**Plataforma online:** https://case-novo-ambiente.vercel.app (abra e clique em "Testar com o PDF do case", ou envie outro PDF)

![Painel e fila de revisão com o caso JAT-02](docs/img/03_resultado.png)

Na plataforma: leitura ao vivo (os valores saem do PDF e entram na planilha), painel com rosca e categorias, fila de revisão com o PDF marcado na célula, correção que sobe a barra no lugar, comparação arrastável entre o PDF e o que a máquina entendeu, e um tour guiado de 30 s.

Vídeo (pouco mais de 1 min) do fluxo completo: [`docs/demo_plataforma.mp4`](docs/demo_plataforma.mp4)

Apresentação: [`docs/Apresentacao_Case_Novo_Ambiente.pptx`](docs/Apresentacao_Case_Novo_Ambiente.pptx) (gerada por `docs/gerar_apresentacao.js` + `docs/animar_apresentacao.py`, com notas do apresentador; as fotos de ambiente foram geradas por IA para o case, não são da Novo Ambiente)

Planilhas geradas:
[`saida/tabela_precos_oficina_modelo_moveis_n27.xlsx`](saida/tabela_precos_oficina_modelo_moveis_n27.xlsx) (como a máquina leu, antes da revisão: o preço bloqueado aparece com Status "Bloqueado") e
[`saida/tabela_precos_oficina_modelo_moveis_n27_conferida.xlsx`](saida/tabela_precos_oficina_modelo_moveis_n27_conferida.xlsx)
(com as decisões da fila de [`saida/decisoes_exemplo.json`](saida/decisoes_exemplo.json); o JAT-02 aparece corrigido para 13.890
supondo que o fornecedor confirmou, e os dois "sob consulta" ficam aguardando o fornecedor)

### As armadilhas do PDF e o que o protótipo faz com cada uma

| Armadilha | Tratamento |
|---|---|
| JAT-02 Grade 2 impresso como **R$ 1.389,00** (o resto da linha está em torno de R$ 13 mil) | Regra "escada de grades": o preço tem que subir da Grade 1 ao Couro. Vai para revisão com prioridade **Alta** e a sugestão "R$ 13.890,00 (provável dígito faltando)". Nada é alterado sem decisão humana. |
| Errata: CAM-01 couro passa de R$ 7.490 para **R$ 7.940** | Aplicada automaticamente. O valor impresso fica guardado numa coluna, para auditoria. |
| ALE-65 Freijó: preço riscado e **promoção até 31/01/2027** | Preço de tabela R$ 1.650, promocional R$ 1.390 e data-limite em colunas próprias. A errata confirma o valor cheio. |
| QUA-45 Travertino **sai de linha** em 31/03/2027 | Coluna "Disponível até". |
| `—` e **"sob consulta"** | Viram status (Indisponível / Sob consulta), nunca preço zero. "Sob consulta" vai para revisão: pedir cotação. |
| "R$ 2.350" **sem centavos** | Normalizado, com registro. |
| **Nome do produto só na 1ª linha**, inclusive com a tabela continuando na página seguinte (IPE-03) | O nome é repetido, e o prefixo do código confirma que a linha pertence ao produto. |
| **Três layouts**: grade, cards com pontilhado e **página escaneada** e torta (p. 5) | Um leitor por layout + OCR local com correção de inclinação. Toda linha lida por OCR passa por um humano, ou pela IA como segunda leitura. |
| Cadeira Sálvia: **variação em duas dimensões** (madeira × tecido) | Variação composta: "Nogueira, tecido Grade 2". |
| Condições gerais (sem IPI 5%, COM = Grade 1 + 8%, 3% à vista) | Aba "Condições". A coluna "Preço c/ IPI" é fórmula e usa a alíquota lida do PDF. |

## Como funciona

```mermaid
flowchart LR
    A[PDF do fornecedor] --> B{Página tem texto?}
    B -- sim --> C[Leitura do texto + posição]
    B -- não, escaneada --> D[OCR local + correção de inclinação]
    C --> E[Leitores por layout: grade, cards, capa, errata]
    D --> E
    A -. opcional .-> F[Claude lê o PDF inteiro<br/>saída em JSON Schema]
    E --> G[Dupla leitura: IA × regras]
    F --> G
    G --> H[Regras de conferência<br/>errata, escada de grades, faixa,<br/>duplicados, completude]
    H --> I{Confiança}
    I -- alta --> J[Aprovado automaticamente]
    I -- baixa ou alerta --> K[Fila de revisão humana<br/>motivo + sugestão + página do PDF]
    K --> L[Decisão registrada<br/>quem, quando, valor]
    J --> M[Planilha .xlsx / importação no ERP]
    L --> M
```

Três modos de leitura (`--modo`):

- `regras`: sem custo e sem internet. Leitores determinísticos + OCR local.
- `hibrido` (padrão quando há chave da API): o Claude lê o PDF e as regras dão uma segunda opinião. Onde as duas
  leituras concordam, a confiança sobe e o alerta de OCR é dispensado. Onde discordam, vai para revisão.
- `ia`: só o Claude.

Se a API falhar (sem crédito, sem rede), o sistema segue com as regras e registra isso no log.

## Rodar

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt

# linha de comando: gera a planilha em saida/ (com --decisoes arquivo.json, gera a versão já conferida)
python extrair.py entrada/Case_IA_Tabela_de_Precos_Exemplo.pdf

# plataforma de conferência em http://localhost:8000
uvicorn api.index:app --port 8000

# testes: cada armadilha do PDF é um teste
python -m pytest -q
```

Para ligar a IA (opcional), copie `.env.example` para `.env` e preencha `ANTHROPIC_API_KEY`.

## A plataforma

| Tela | O que faz |
|---|---|
| **Leitura** | Mostra as páginas sendo lidas; a escaneada vai para o OCR. |
| **Fila de revisão** | Um caso por vez: motivo, sugestão, o PDF original com zoom na célula, os valores da linha num gráfico (a barra que quebra a escada fica em vermelho). Decisão por botão ou tecla (A aprovar, C corrigir, F pedir ao fornecedor, X excluir), com desfazer e nome do responsável. |
| **Documento** | O PDF inteiro com uma caixa sobre cada preço lido, colorida pelo estado. Clique abre o caso. |
| **Planilha** | Filtros e busca; ao passar o mouse, aparece o trecho do PDF de onde saiu o valor. |
| **Condições e registro** | Condições gerais, grades, erratas (antes → depois) e o log. |

O download gera a planilha já com as decisões da fila. A versão online não tem OCR instalado (limite de tamanho
da Vercel): a página escaneada do PDF do case vem de um cache do OCR feito localmente; um PDF novo escaneado
mostra um aviso. Rodando localmente, o OCR funciona para qualquer PDF.

## A planilha

| Aba | O que tem |
|---|---|
| **Preços** | Uma linha por produto × variação: código, produto, variação, preço, status, revisar?, motivo, medidas, preço com IPI (fórmula), promoção, disponibilidade, valor antes da errata, confiança, página e método de leitura. Vermelho = bloqueado, amarelo = conferir. |
| **Revisão** | A fila do conferente: prioridade, o que foi encontrado, sugestão e colunas para decisão (lista), valor corrigido, responsável e data. |
| **Resumo** | Metadados da tabela e os números da extração. |
| **Condições** | Condições gerais, grades de tecido e erratas, com onde cada uma foi aplicada. |
| **Log** | Passo a passo do processamento, para auditoria. |

## Estrutura

```
extrator/
  leitura.py     PDF -> palavras com posição (texto do PDF ou OCR)
  regras.py      leitores de layout: tabela em grade, cards, capa, errata
  ia.py          leitura pelo Claude com saída em JSON Schema
  validacao.py   regras de conferência, fila de revisão, decisões humanas
  excel.py       planilha final
  pipeline.py    orquestração e modos
api/index.py     API (FastAPI): /api/extrair e /api/planilha
public/          plataforma web (HTML, CSS e JS, PDF desenhado com pdf.js)
extrair.py       linha de comando
tests/           um teste por armadilha do PDF de exemplo
```

## Limites e próximos passos

- **Layouts novos**: os leitores por regra cobrem padrões comuns (grade e lista com pontilhado) e códigos no
  formato `AAA-00`. Fornecedor com layout muito diferente depende da leitura pela IA, que é genérica. O ganho de
  escala vem de guardar, por fornecedor, o layout e as regras que funcionaram. O que as regras **não** conseguem
  ler nunca passa em silêncio: PDF sem nenhuma linha lida, página com valores em R$ sem linhas e capa sem
  fornecedor, número ou vigência geram um aviso vermelho na plataforma. E uma regra genérica ("preço fora da curva
  do mesmo código", maior/menor acima de 5×) pega erros como 198 ao lado de 1.320 mesmo sem a escada de grades
  (`tests/test_outros_layouts.py`).
- **IA ainda não medida**: a leitura pela IA (modo híbrido) está implementada, mas a versão publicada roda só com
  regras e OCR, e eu ainda não medi o quanto a IA acerta, quanto demora e quanto custa. O custo de "centavos de
  dólar por tabela" é estimativa. Essa medição é um dos primeiros passos do piloto.
- **OCR na versão online**: a Vercel não roda o OCR; a página escaneada do PDF do case vem de um cache gerado
  localmente (`extrator/cache_ocr/`). Com outro PDF escaneado, a página sai marcada como "OCR indisponível".
- **Comparar com a tabela anterior** (a nº 26): variação de preço acima de X% por item vira alerta. Isso pega
  erro de digitação mesmo quando a escada de grades não quebra.
- **Integração**: gerar o arquivo de importação do ERP/VTEX em vez de só o .xlsx, e receber o PDF direto do e-mail.
- **Métricas em produção**: tempo por tabela, % aprovado automaticamente, erros encontrados depois do cadastro.

## Ferramentas

Python 3.11 · pdfplumber (texto, posição e imagem das páginas) · RapidOCR (OCR local, ONNX) ·
Anthropic API / Claude (leitura com JSON Schema) · openpyxl (planilha) · FastAPI · HTML/CSS/JS com pdf.js ·
Vercel (hospedagem) · pytest · Playwright (vídeo e capturas).
Desenvolvido com apoio do Claude Code.

*O PDF de exemplo é fictício e foi fornecido pela Novo Ambiente para o case.*
