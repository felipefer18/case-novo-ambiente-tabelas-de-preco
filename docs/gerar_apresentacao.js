// Gera docs/Apresentacao_Case_Novo_Ambiente.pptx (20 min, com notas do apresentador).
// Rodar:  node docs/gerar_apresentacao.js   e depois   python docs/animar_apresentacao.py
// Precisa de: npm install pptxgenjs react react-dom react-icons sharp. URL da plataforma: variável de ambiente URL_APP.
// Fotos de ambiente (docs/img/foto_*.jpg) geradas por IA (SDXL) para este case; não são fotos da Novo Ambiente.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const React = require("react");
const RDS = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa6");

const D = __dirname;
const OUT = path.join(D, "Apresentacao_Case_Novo_Ambiente.pptx");
const IMG = (n) => path.join(D, "img", n);
const URL_APP = process.env.URL_APP || "";
const URL_GIT = "github.com/felipefer18/case-novo-ambiente-tabelas-de-preco";

const THEME = {
  name: "Case Novo Ambiente",
  headFontFace: "Arial",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "111111", lt1: "FFFFFF", dk2: "545454", lt2: "F3F3F3",
    accent1: "A21012", accent2: "1A1A1A", accent3: "8E8E8E", accent4: "D9D9D9",
    accent5: "A86B00", accent6: "2E7D32", hlink: "A21012", folHlink: "545454",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.author = "Felipe";
pres.title = "Case: tabelas de preço de fornecedor";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const W = 13.333, H = 7.5, M = 0.6;

// ---------------------------------------------------------------- layouts
pres.defineSlideMaster({ title: "ESCURO", background: { color: HEX.dk1 }, objects: [] });
pres.defineSlideMaster({
  title: "CONTEUDO",
  background: { color: HEX.lt1 },
  objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.42, w: 9, h: 0.3, fontSize: 10, bold: true,
        color: C.accent1, charSpacing: 3, margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.74, w: W - 2 * M - 0.6, h: 0.95, fontSize: 28,
        color: C.text1, valign: "top", align: "left", margin: 0, fontFace: "Arial" }, text: "" } },
    { text: { text: "Case · Analista de IA e Automação de Processos · Novo Ambiente", options: { x: M, y: 7.05, w: 8, h: 0.25,
        fontSize: 9, color: C.accent3, margin: 0 } } },
  ],
  slideNumber: { x: W - M - 0.5, y: 7.05, w: 0.5, h: 0.25, fontSize: 9, color: C.accent3, align: "right" },
});

// ---------------------------------------------------------------- ícones (react-icons → PNG)
const ICONES = {};
async function prepararIcones(lista) {
  for (const [nome, cor] of lista) {
    const svg = RDS.renderToStaticMarkup(React.createElement(fa[nome], { color: "#" + cor, size: 256 }));
    const buf = await sharp(Buffer.from(svg)).resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    ICONES[nome + cor] = "image/png;base64," + buf.toString("base64");
  }
}

// ---------------------------------------------------------------- helpers
// objectName "aN ..." = entra no grupo de animação N (ver animar_apresentacao.py); "!!..." = Morph entre slides
function txt(s, t, o) { s.addText(t, Object.assign({ isTextBox: true, margin: 0, valign: "top" }, o)); }
function ret(s, x, y, w, h, cor, nome, extra = {}) {
  s.addShape(pres.shapes.RECTANGLE, Object.assign({ x, y, w, h, fill: { color: cor }, line: { color: cor, width: 0 }, objectName: nome }, extra));
}
function marca(s, x, y, t, escuro = false) {
  ret(s, x, y, t, t, escuro ? HEX.lt1 : HEX.dk1, "!!marca");
  ret(s, x + t * 0.62, y + t * 0.62, t * 0.38, t * 0.38, HEX.accent1, "!!marca-canto");
}
function num(s, x, y, n, nome, cor = HEX.dk1, t = 0.42) {
  s.addShape(pres.shapes.OVAL, { x, y, w: t, h: t, fill: { color: cor }, line: { color: HEX.lt1, width: 1.5 }, objectName: nome });
  txt(s, String(n), { x, y, w: t, h: t, fontSize: t > 0.38 ? 12 : 11, bold: true, color: C.background1, align: "center", valign: "middle", objectName: nome, fontFace: "Arial" });
}
function icone(s, x, y, d, nome, fundo, cor, objeto) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fundo }, line: { color: fundo, width: 0 }, objectName: objeto });
  const p = d * 0.27;
  s.addImage({ data: ICONES[nome + cor], x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, objectName: objeto + " ic", altText: "" });
}
function sombra() { return { type: "outer", blur: 16, offset: 5, angle: 90, color: "000000", opacity: 0.22 }; }
function navegador(s, arquivo, x, y, w, nome, alt) {
  // janela de navegador desenhada: barra escura com três pontos e a captura embaixo
  const h = w * 900 / 1440, b = 0.26;
  ret(s, x, y, w, h + b, HEX.dk1, nome + " janela", { shadow: sombra() });
  [HEX.accent1, HEX.accent3, HEX.accent3].forEach((c, i) =>
    s.addShape(pres.shapes.OVAL, { x: x + 0.12 + i * 0.16, y: y + 0.085, w: 0.09, h: 0.09, fill: { color: c }, line: { color: c, width: 0 }, objectName: nome + " janela p" + i }));
  s.addImage({ path: arquivo, x, y: y + b, w, h, objectName: nome, altText: alt });
}
function foto(s, arquivo, nome, escurecer = 35) {
  const h = W * 768 / 1344;
  s.addImage({ path: arquivo, x: 0, y: (H - h) / 2, w: W, h, objectName: nome, altText: "Ambiente de móveis (imagem gerada por IA)" });
  ret(s, 0, 0, W, H, "000000", nome + " véu", { fill: { color: "000000", transparency: escurecer } });
}
function conteudo(kicker, titulo, secao) {
  const s = pres.addSlide({ masterName: "CONTEUDO", sectionTitle: secao });
  s.addText(kicker, { placeholder: "kicker" });
  s.addText(titulo, { placeholder: "title" });
  marca(s, W - M - 0.32, 0.42, 0.32);
  return s;
}
function seta(s, x1, y1, x2, y2, cor, nome, largura = 1.5) {
  s.addShape(pres.shapes.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1),
    flipH: x2 < x1, flipV: y2 < y1, objectName: nome, line: { color: cor, width: largura, endArrowType: "triangle" } });
}
function divisoria(arquivo, numero, titulo, frase, itens, secao, notas) {
  const s = pres.addSlide({ masterName: "ESCURO", sectionTitle: secao });
  foto(s, arquivo, "foto " + numero, 30);
  ret(s, 0, 0, 7.4, H, "000000", "painel " + numero, { fill: { color: "000000", transparency: 25 } });
  marca(s, M, 0.7, 0.32, true);
  txt(s, numero, { x: M, y: 1.7, w: 4, h: 1.6, fontSize: 110, bold: true, color: C.accent1, fontFace: "Arial", objectName: "a1 num" });
  txt(s, titulo, { x: M, y: 3.35, w: 6.5, h: 0.95, fontSize: 48, color: C.background1, fontFace: "Arial", objectName: "a2 titulo" });
  txt(s, frase, { x: M, y: 4.35, w: 6.2, h: 0.8, fontSize: 18, italic: true, color: C.accent4, objectName: "a3 frase" });
  itens.forEach((t, i) => {
    ret(s, M, 5.47 + i * 0.42, 0.14, 0.14, HEX.accent1, `a4 it${i} m`);
    txt(s, t, { x: M + 0.32, y: 5.37 + i * 0.42, w: 6, h: 0.34, fontSize: 14, color: C.background1, valign: "middle", objectName: `a4 it${i}` });
  });
  s.addNotes(notas);
  return s;
}

function montar() {
  let s;
  // ============================================================ 1. capa
  pres.addSection({ title: "Abertura" });
  s = pres.addSlide({ masterName: "ESCURO", sectionTitle: "Abertura" });
  foto(s, IMG("foto_sala.jpg"), "foto capa", 40);
  ret(s, 0, 0, 7.6, H, "000000", "painel capa", { fill: { color: "000000", transparency: 20 } });
  marca(s, M, 0.7, 0.32, true);
  txt(s, "CASE PRÁTICO · ANALISTA DE IA E AUTOMAÇÃO DE PROCESSOS", { x: M + 0.5, y: 0.74, w: 8, h: 0.3, fontSize: 10.5, bold: true, color: C.accent4, charSpacing: 3 });
  txt(s, "Da tabela em PDF\nao preço no sistema", { x: M, y: 2.0, w: 6.8, h: 2.3, fontSize: 50, color: C.background1, fontFace: "Arial", objectName: "a1 titulo" });
  ret(s, M, 4.5, 0.9, 0.06, HEX.accent1, "a2 traço");
  txt(s, "A IA lê, as regras conferem, a pessoa decide só as exceções.", { x: M, y: 4.75, w: 6.2, h: 0.9, fontSize: 20, color: C.accent4, italic: true, objectName: "a2 frase" });
  txt(s, "Felipe  ·  case para a Novo Ambiente  ·  dezembro de 2026", { x: M, y: 6.55, w: 6, h: 0.35, fontSize: 12, color: C.accent4, objectName: "a3 autor" });
  s.addNotes("Abertura (30 s). O e-mail pediu três coisas: como eu faria o discovery, o desenho da solução mostrando onde entra a IA " +
    "e onde entra a conferência humana, e um protótipo que lê o PDF e gera a planilha. Vou mostrar as três, e o protótipo está " +
    "publicado: dá para testar pelo link no fim. A ideia cabe numa frase: a IA lê, as regras conferem, a pessoa decide só as exceções. " +
    "ROTEIRO: cerca de 13 minutos de fala, sobram uns 7 para perguntas. Comece pelo risco: o preço da tabela é custo, e um zero a menos " +
    "vira preço de venda errado na loja e no site.");

  // ============================================================ 2. resumo
  s = conteudo("RESUMO", "De 104 linhas digitadas à mão para 6 casos decididos", "Abertura");
  txt(s, "HOJE", { x: M, y: 1.8, w: 2, h: 0.3, fontSize: 10, bold: true, color: C.accent3, charSpacing: 3 });
  const hoje = [["FaFilePdf", "Recebe o PDF"], ["FaMagnifyingGlass", "Lê e interpreta"], ["FaKeyboard", "Digita linha a linha"], ["FaEye", "Confere no olho"], ["FaStore", "Cadastra no ERP e na VTEX"]];
  hoje.forEach(([ic, t], i) => {
    const x = M + i * 2.46;
    s.addShape(pres.shapes.HEXAGON, { x, y: 2.15, w: 2.25, h: 1.15, fill: { color: HEX.lt2 }, line: { color: HEX.accent4, width: 0.75 }, objectName: `a1 hoje ${i}` });
    s.addImage({ data: ICONES[ic + HEX.dk2], x: x + 0.42, y: 2.5, w: 0.42, h: 0.42, objectName: `a1 hoje ic${i}` });
    txt(s, t, { x: x + 0.95, y: 2.15, w: 1.15, h: 1.15, fontSize: 12.5, color: C.text1, valign: "middle", objectName: `a1 hoje t${i}` });
    if (i < 4) seta(s, x + 2.27, 2.725, x + 2.44, 2.725, HEX.accent3, `a1 hoje s${i}`);
  });
  txt(s, "COM O PROTÓTIPO (PDF DO CASE)", { x: M, y: 3.55, w: 6, h: 0.3, fontSize: 10, bold: true, color: C.accent1, charSpacing: 3 });
  const cards = [
    ["104", "linhas produto × variação lidas em segundos, de 24 códigos e 5 páginas"],
    [null, "aprovadas pelas regras, sem toque humano"],
    ["6", "casos para a pessoa, com o motivo, a sugestão e o PDF marcado"],
    ["0", "preços alterados pela máquina sem uma regra ou decisão registrada"],
  ];
  cards.forEach(([n, d], i) => {
    const x = M + i * 3.07, g = i + 2;
    ret(s, x, 3.95, 2.85, 2.75, i === 3 ? HEX.dk1 : HEX.lt2, `a${g} card ${i}`);
    if (n) txt(s, n, { x: x + 0.3, y: 4.1, w: 2.4, h: 1.2, fontSize: 60, color: i === 3 ? C.accent1 : C.text1, fontFace: "Arial", objectName: `a${g} card n${i}` });
    else {
      s.addChart(pres.charts.DOUGHNUT, [{ name: "Linhas", labels: ["Regras", "Pessoa"], values: [94, 10] }], {
        x: x + 0.2, y: 4.05, w: 1.35, h: 1.35, holeSize: 68, chartColors: [HEX.dk1, HEX.accent1], showLegend: false,
        showValue: false, showLabel: false, showPercent: false, showTitle: false, dataBorder: { pt: 1, color: HEX.lt2 }, objectName: `a${g} rosca` });
      txt(s, "90%", { x: x + 1.6, y: 4.3, w: 1.2, h: 0.85, fontSize: 36, color: C.text1, fontFace: "Arial", valign: "middle", objectName: `a${g} card n${i}` });
    }
    txt(s, d, { x: x + 0.3, y: 5.5, w: 2.3, h: 1.05, fontSize: 14, color: i === 3 ? C.accent4 : C.text2, objectName: `a${g} card d${i}` });
  });
  s.addNotes("Resumo (1 min). Em cima, o processo de hoje: alguém recebe o PDF, interpreta grades, erratas e promoções, digita linha " +
    "a linha, confere no olho e cadastra. O preço da tabela é custo: vira markup e preço de venda na loja e no e-commerce, então " +
    "o risco maior não é o tempo, é o erro silencioso. Embaixo, o protótipo com o PDF do case: 104 linhas, 90% aprovadas pelas " +
    "regras, 6 casos para uma pessoa. O número que eu mais gosto é o zero: nenhum preço muda sem uma regra explícita ou uma " +
    "decisão de alguém, registrada.");

  // ============================================================ 3. divisória discovery
  pres.addSection({ title: "Discovery" });
  divisoria(IMG("foto_tecidos.jpg"), "01", "Discovery", "Entender o processo real e medir antes de automatizar.",
    ["Quem entrevistar", "O que medir", "O que o próprio PDF ensina"], "Discovery",
    "Transição (15 s). Primeira parte: o discovery. Antes de automatizar, quero ver o processo de perto e ter números de hoje para comparar.");

  // ============================================================ 4. quem entrevistar
  s = conteudo("01 · DISCOVERY", "Quem eu entrevistaria, e o que quero ouvir de cada um", "Discovery");
  const pessoas = [
    ["FaKeyboard", "Quem digita hoje", "Acompanho 2 ou 3 tabelas ao vivo (shadowing): onde trava, o que consulta, o que já deu errado."],
    ["FaCartShopping", "Comprador / gestor de compras", "Quantos fornecedores e tabelas por mês, quem manda errata, o que é negociado fora da tabela."],
    ["FaTags", "Precificação / comercial", "Como o custo vira preço de venda e qual erro custa mais caro."],
    ["FaDatabase", "Cadastro ERP / VTEX", "Formato de importação, código interno × do fornecedor, como variação vira SKU."],
    ["FaStore", "Vendedor de loja", "Quando o preço errado aparece na venda e quanto tempo leva para corrigir."],
    ["FaFileInvoiceDollar", "Financeiro / fiscal", "IPI, frete, prazo e desconto: o que precisa sair da tabela junto com o preço."],
  ];
  pessoas.forEach(([ic, t, d], i) => {
    const col = i % 3, lin = Math.floor(i / 3);
    const x = M + col * 4.1, y = 1.95 + lin * 2.5;
    ret(s, x, y, 3.85, 2.25, HEX.lt2, `a${i + 1} p${i}`);
    icone(s, x + 0.3, y + 0.3, 0.72, ic, i === 0 ? HEX.accent1 : HEX.dk1, HEX.lt1, `a${i + 1} p${i} c`);
    txt(s, t, { x: x + 1.2, y: y + 0.3, w: 2.5, h: 0.72, fontSize: 16, bold: true, color: C.text1, valign: "middle", objectName: `a${i + 1} p${i} t` });
    txt(s, d, { x: x + 0.3, y: y + 1.17, w: 3.3, h: 1.0, fontSize: 14, color: C.text2, objectName: `a${i + 1} p${i} d` });
  });
  s.addNotes("Quem entrevistar (1 min). Começo pela pessoa que digita, sentado ao lado, vendo o processo real: o que as pessoas " +
    "contam e o que fazem costuma ser diferente. Depois quem decide com o preço (compras e precificação) e quem recebe o " +
    "resultado (cadastro e loja). O financeiro entra porque a tabela não traz só preço: traz IPI, frete e condições.");

  // ============================================================ 5. o que medir
  s = conteudo("01 · DISCOVERY", "O que medir antes de automatizar: a linha de base", "Discovery");
  const linhasMet = [
    ["FaLayerGroup", "Volume", "Tabelas por mês, fornecedores ativos, itens por tabela, % PDF digital × escaneado × Excel"],
    ["FaClock", "Tempo", "Minutos por tabela (ler, digitar, conferir) e prazo entre receber e o preço estar no sistema"],
    ["FaBullseye", "Qualidade", "Erros por 100 linhas, erros achados só depois do cadastro e o custo de cada um"],
    ["FaShuffle", "Complexidade", "Frequência de erratas, promoções com data, “sob consulta”, variações compostas"],
    ["FaRotate", "Retrabalho", "Quantas vezes uma tabela volta e quantas perguntas vão ao fornecedor"],
  ];
  linhasMet.forEach(([ic, t, d], i) => {
    const y = 1.95 + i * 0.98, g = i + 1;
    icone(s, M, y, 0.62, ic, i === 2 ? HEX.accent1 : HEX.dk1, HEX.lt1, `a${g} m${i} c`);
    txt(s, t, { x: M + 0.85, y, w: 1.7, h: 0.62, fontSize: 17, bold: true, color: C.text1, valign: "middle", objectName: `a${g} m${i} t` });
    txt(s, d, { x: M + 2.6, y, w: 5.4, h: 0.62, fontSize: 14, color: C.text2, valign: "middle", objectName: `a${g} m${i} d` });
    if (i < 4) s.addShape(pres.shapes.LINE, { x: M + 0.85, y: y + 0.8, w: 7.2, h: 0, line: { color: HEX.accent4, width: 0.75 }, objectName: `a${g} m${i} l` });
  });
  ret(s, 9.0, 1.95, 3.73, 4.75, HEX.dk1, "a6 coleta", { shadow: sombra() });
  icone(s, 9.3, 2.2, 0.62, "FaCalendarCheck", HEX.accent1, HEX.lt1, "a6 coleta c");
  txt(s, "Como coletar em 2 semanas", { x: 9.3, y: 3.0, w: 3.2, h: 0.4, fontSize: 16, bold: true, color: C.background1, objectName: "a6 coleta t" });
  txt(s, [
    { text: "Registro simples por tabela: fornecedor, início, fim, erros", options: { bullet: true, breakLine: true } },
    { text: "Reconferir uma amostra de 20 tabelas já cadastradas", options: { bullet: true, breakLine: true } },
    { text: "Juntar 1 PDF de cada fornecedor para mapear layouts", options: { bullet: true } },
  ], { x: 9.3, y: 3.5, w: 3.2, h: 2.2, fontSize: 14, color: C.accent4, paraSpaceAfter: 8, objectName: "a6 coleta l" });
  txt(s, "Sem linha de base, não dá para provar o ganho do piloto.", { x: 9.3, y: 5.75, w: 3.2, h: 0.8, fontSize: 14, italic: true, color: C.background1, objectName: "a7 coleta f" });
  s.addNotes("O que medir (1 min). Cinco dimensões. A mais importante é qualidade: erros por 100 linhas e, principalmente, os que só " +
    "aparecem depois do cadastro, porque esses custam dinheiro. A coleta é barata: duas semanas de registro e uma amostra " +
    "reconferida. Esses números viram a meta do piloto.");

  // ============================================================ 6. o PDF mostra os riscos
  s = conteudo("01 · DISCOVERY", "O PDF do case mostra onde uma automação ingênua erraria", "Discovery");
  const recortes = [
    ["pdf_jat02.png", "Erro de digitação", "JAT-02 Grade 2 = 1.389,00 no meio de valores de R$ 13 mil"],
    ["pdf_erratas.png", "Errata no fim do documento", "vale sobre o valor impresso na página 2"],
    ["pdf_promocao.png", "Promoção com data", "preço riscado e promocional até 31/01"],
    ["pdf_sob_consulta.png", "Sem preço", "“sob consulta” e “—” não podem virar zero"],
    ["pdf_escaneada.png", "Página escaneada e torta", "precisa de OCR e conferência"],
    ["pdf_nome_herdado.png", "Nome só na 1ª linha", "a tabela continua na página seguinte"],
  ];
  recortes.forEach(([arq, t, d], i) => {
    const col = i % 3, lin = Math.floor(i / 3);
    const x = M + col * 4.1, y = 1.9 + lin * 2.55, cw = 3.85, ch = 1.5;
    ret(s, x, y, cw, ch, HEX.lt2, `a${i + 1} r${i} fundo`);
    const png = fs.readFileSync(IMG(arq)), pw = png.readUInt32BE(16), ph = png.readUInt32BE(20);
    let w = cw - 0.2, h = (w * ph) / pw;
    if (h > ch - 0.2) { h = ch - 0.2; w = (h * pw) / ph; }
    s.addImage({ path: IMG(arq), x: x + (cw - w) / 2, y: y + (ch - h) / 2, w, h, objectName: `a${i + 1} r${i} img`, altText: t });
    num(s, x - 0.12, y - 0.12, i + 1, `a${i + 1} r${i} n`, i === 0 ? HEX.accent1 : HEX.dk1, 0.36);
    txt(s, t, { x, y: y + ch + 0.12, w: cw, h: 0.35, fontSize: 15, bold: true, color: i === 0 ? C.accent1 : C.text1, objectName: `a${i + 1} r${i} t` });
    txt(s, d, { x, y: y + ch + 0.47, w: cw, h: 0.4, fontSize: 13, color: C.text2, objectName: `a${i + 1} r${i} d` });
  });
  s.addNotes("O que o PDF ensina (1,5 min). Tratei o PDF como parte do discovery. Ele tem dez armadilhas, seis aqui, e cada uma é " +
    "um tipo de erro que acontece com tabela real. Uma extração ingênua cadastraria R$ 1.389, ignoraria a errata que está no fim " +
    "do documento e trataria “sob consulta” como vazio. Fora essas seis, ainda tem o traço em Grade 4, a variação composta " +
    "(madeira × tecido), um item que sai de linha e a tabela que continua na página seguinte. Cada uma virou uma regra e um teste automatizado.");

  // ============================================================ 7. divisória solução
  pres.addSection({ title: "Solução" });
  divisoria(IMG("foto_jantar.jpg"), "02", "Desenho da solução", "A IA onde a variedade exige; regras e pessoa onde o preço exige.",
    ["O fluxo de ponta a ponta", "O papel da IA, das regras e da pessoa"], "Solução",
    "Transição (15 s). Segunda parte: onde a IA entra, onde as regras entram e onde a pessoa entra.");

  // ============================================================ 8. fluxo
  s = conteudo("02 · DESENHO DA SOLUÇÃO", "A máquina lê e confere; a pessoa só entra nas exceções", "Solução");
  txt(s, "MÁQUINA", { x: M, y: 1.85, w: 1.5, h: 0.3, fontSize: 10, bold: true, color: C.accent3, charSpacing: 3 });
  txt(s, "PESSOA", { x: M, y: 5.05, w: 1.5, h: 0.3, fontSize: 10, bold: true, color: C.accent1, charSpacing: 3 });
  s.addShape(pres.shapes.LINE, { x: M, y: 4.85, w: W - 2 * M, h: 0, line: { color: HEX.accent4, width: 1, dashType: "dash" } });
  const nos = [
    ["FaFilePdf", "PDF do fornecedor", "e-mail ou upload", HEX.lt2, HEX.dk1, C.text1],
    ["FaMagnifyingGlass", "Leitura", "texto do PDF + OCR na página escaneada", HEX.lt2, HEX.dk1, C.text1],
    ["FaWandMagicSparkles", "IA (Claude)", "lê layouts novos, devolve JSON fixo", HEX.accent1, HEX.lt1, C.background1],
    ["FaListCheck", "Regras", "errata, escada, faixa, duplicados", HEX.dk1, HEX.lt1, C.background1],
    ["FaTableCells", "Planilha / ERP", "o aprovado segue direto", HEX.lt2, HEX.dk1, C.text1],
  ];
  nos.forEach(([ic, t, d, f, ci, ct], i) => {
    const x = M + i * 2.42;
    s.addShape(pres.shapes.HEXAGON, { x, y: 2.2, w: 2.25, h: 2.3, fill: { color: f }, line: { color: f === HEX.lt2 ? HEX.accent4 : f, width: 0.75 },
      objectName: `a${i + 1} no${i}`, shadow: f === HEX.lt2 ? undefined : sombra() });
    s.addImage({ data: ICONES[ic + ci], x: x + 0.9, y: 2.45, w: 0.45, h: 0.45, objectName: `a${i + 1} no${i} ic` });
    txt(s, t, { x: x + 0.4, y: 3.0, w: 1.45, h: 0.5, fontSize: 14, bold: true, color: ct, align: "center", valign: "middle", objectName: `a${i + 1} no${i} t` });
    txt(s, d, { x: x + 0.42, y: 3.5, w: 1.41, h: 0.8, fontSize: 11.5, color: ct, align: "center", objectName: `a${i + 1} no${i} d` });
    if (i < 4) seta(s, x + 2.22, 3.35, x + 2.45, 3.35, HEX.dk1, `a${i + 2} no${i} s`);
  });
  ret(s, 7.86, 5.1, 4.6, 1.6, HEX.lt2, "a6 fila");
  icone(s, 8.06, 5.28, 0.55, "FaUserCheck", HEX.accent1, HEX.lt1, "a6 fila c");
  txt(s, "Fila de revisão", { x: 8.76, y: 5.28, w: 3.5, h: 0.55, fontSize: 16, bold: true, color: C.text1, valign: "middle", objectName: "a6 fila t" });
  txt(s, "motivo + sugestão + trecho do PDF marcado; decisão registrada com quem e quando", { x: 8.06, y: 5.95, w: 4.2, h: 0.7, fontSize: 13, color: C.text2, objectName: "a6 fila d" });
  seta(s, 9.4, 4.45, 9.4, 5.08, HEX.accent1, "a6 seta desce", 2);
  seta(s, 11.55, 5.08, 11.55, 4.45, HEX.dk1, "a7 seta sobe", 2);
  txt(s, "Dupla leitura: onde IA e regras concordam, a confiança sobe; onde discordam, vira caso na fila.",
    { x: M, y: 5.45, w: 6.7, h: 0.9, fontSize: 15, italic: true, color: C.text2, objectName: "a7 dupla" });
  s.addNotes("Desenho (1,5 min, junto com o próximo slide). Em cima a máquina, embaixo a pessoa. A IA entra num ponto só: ler o documento, porque é ali que " +
    "a variedade de layouts derruba qualquer regra fixa. Ela devolve um JSON num formato fixo e não corrige nada. Quem confere são " +
    "regras explícitas e auditáveis. O que as regras não aprovam vai para a fila da pessoa, com motivo e o trecho do PDF. Quando " +
    "tenho as duas leituras, comparo: concordância aumenta a confiança, divergência vira caso. Sem chave de API o protótipo " +
    "roda só com regras e OCR, de graça. HONESTIDADE: a versão publicada roda sem chave; a leitura pela IA está implementada " +
    "no modo híbrido, mas ainda não medi quanto ela acerta, quanto demora e quanto custa. Essa medição é um dos primeiros passos do piloto.");

  // ============================================================ 9. IA x regras x pessoa
  s = conteudo("02 · DESENHO DA SOLUÇÃO", "Onde entra a IA, onde entram as regras e onde entra a pessoa", "Solução");
  const colunas = [
    ["FaWandMagicSparkles", "IA", HEX.accent1, ["Ler tabelas de layout novo", "Ler página escaneada", "Repetir o nome do produto nas linhas", "Separar errata, promoção e “sob consulta”"]],
    ["FaScaleBalanced", "Regras", HEX.dk1, ["Aplicar errata e guardar o valor original", "Checar a escada Grade 1 → Couro", "Garantir que todo código do PDF virou linha", "Recusar zero, duplicado e preço fora da faixa"]],
    ["FaUserCheck", "Pessoa", HEX.dk2, ["Decidir os casos Alta (bloqueiam o cadastro)", "Conferir OCR e “sob consulta”", "Falar com o fornecedor quando precisa", "Aprovar o fornecedor novo na 1ª vez"]],
  ];
  colunas.forEach(([ic, t, cor, itens], i) => {
    const x = M + i * 4.1;
    ret(s, x, 2.3, 3.85, 3.45, HEX.lt2, `a${i + 1} col${i} f`);
    icone(s, x + 0.3, 1.85, 0.95, ic, cor, HEX.lt1, `a${i + 1} col${i} c`);
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: 1.85, w: 0.95, h: 0.95, fill: { type: "none" }, line: { color: HEX.lt1, width: 3 }, objectName: `a${i + 1} col${i} anel` });
    txt(s, t, { x: x + 1.45, y: 2.38, w: 2.2, h: 0.5, fontSize: 22, bold: true, color: i === 0 ? C.accent1 : C.text1, valign: "middle", objectName: `a${i + 1} col${i} t` });
    txt(s, itens.map((it, j) => ({ text: it, options: { bullet: true, breakLine: j < itens.length - 1 } })), {
      x: x + 0.3, y: 3.1, w: 3.35, h: 2.5, fontSize: 15, color: C.text1, paraSpaceAfter: 8, objectName: `a${i + 1} col${i} l` });
  });
  ret(s, M, 6.0, W - 2 * M, 0.78, HEX.dk1, "a4 regra f");
  txt(s, [
    { text: "Regra de ouro: ", options: { bold: true, color: "FF5A5C" } },
    { text: "a IA copia o que está impresso e nunca “conserta” um preço. Se ela errar, o erro aparece na fila em vez de entrar no sistema.", options: { color: HEX.lt1 } },
  ], { x: M + 0.3, y: 6.0, w: W - 2 * M - 0.6, h: 0.78, fontSize: 15, valign: "middle", objectName: "a4 regra" });
  s.addNotes("IA, regras e pessoa (1 min; o slide anterior já disse quase tudo, aqui só aponte quem faz o quê). A IA faz o que regra fixa não faz bem: entender layout novo e imagem. As regras fazem o " +
    "que precisa ser auditável e repetível. A pessoa fica com o julgamento: o que bloqueia e o que exige falar com o fornecedor. " +
    "A regra de ouro é o que dá segurança para escalar para dezenas de fornecedores.");

  // ============================================================ 10. protótipo: notebook com o vídeo
  pres.addSection({ title: "Protótipo" });
  s = pres.addSlide({ masterName: "ESCURO", sectionTitle: "Protótipo" });
  marca(s, M, 0.7, 0.32, true);
  txt(s, "03", { x: M, y: 1.3, w: 2, h: 0.9, fontSize: 60, bold: true, color: C.accent1, fontFace: "Arial", objectName: "a1 num" });
  txt(s, "Do PDF à fila zerada em um minuto", { x: M, y: 2.2, w: 4.6, h: 1.3, fontSize: 28, color: C.background1, fontFace: "Arial", objectName: "a1 titulo" });
  const passos = [
    ["Sobe o PDF", "a leitura acontece página a página, ao vivo"],
    ["Vê o painel", "linhas, % automático, casos, categorias"],
    ["Decide caso a caso", "com o PDF marcado; teclas A, C, F, X"],
    ["Baixa a planilha", "com cada decisão registrada no log"],
  ];
  passos.forEach(([t, d], i) => {
    const y = 3.75 + i * 0.8;
    num(s, M, y, i + 1, `a${i + 2} passo${i} n`, i === 2 ? HEX.accent1 : "3A3A3A", 0.42);
    txt(s, t, { x: M + 0.6, y: y - 0.03, w: 4, h: 0.32, fontSize: 15, bold: true, color: C.background1, objectName: `a${i + 2} passo${i} t` });
    txt(s, d, { x: M + 0.6, y: y + 0.29, w: 4, h: 0.32, fontSize: 12.5, color: C.accent3, objectName: `a${i + 2} passo${i} d` });
  });
  const vx = 5.55, vy = 1.05, vw = 7.15, vh = vw * 900 / 1440, bz = 0.2;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: vx - bz, y: vy - bz, w: vw + 2 * bz, h: vh + 2 * bz, rectRadius: 0.12,
    fill: { color: "2B2B2B" }, line: { color: "4A4A4A", width: 1 }, objectName: "notebook tela", shadow: sombra() });
  s.addShape(pres.shapes.OVAL, { x: vx + vw / 2 - 0.03, y: vy - bz + 0.07, w: 0.06, h: 0.06, fill: { color: "555555" }, line: { color: "555555", width: 0 }, objectName: "notebook camera" });
  s.addShape(pres.shapes.TRAPEZOID, { x: vx - bz - 0.55, y: vy + vh + bz, w: vw + 2 * bz + 1.1, h: 0.3, fill: { color: "3C3C3C" }, line: { color: "4A4A4A", width: 1 }, flipV: true, objectName: "notebook base" });
  ret(s, vx + vw / 2 - 0.6, vy + vh + bz, 1.2, 0.07, "232323", "notebook encaixe");
  s.addMedia({ type: "video", path: path.join(D, "demo_plataforma.mp4"), cover: "data:image/png;base64," + fs.readFileSync(IMG("02_leitura.png")).toString("base64"),
    x: vx, y: vy, w: vw, h: vh, objectName: "video demo" });
  txt(s, "vídeo gravado da plataforma publicada; a demo também pode ser feita ao vivo pelo link", { x: vx, y: vy + vh + 0.6, w: vw, h: 0.3, fontSize: 11, italic: true, color: C.accent3, align: "center" });
  s.addNotes("Demo (3 min). Abra a plataforma antes, já com o PDF do case carregado. Se a internet ajudar, faço ao vivo no link publicado; se não, este vídeo mostra o mesmo fluxo com o " +
    "PDF do case: os valores saindo do PDF e entrando na planilha, a página escaneada indo para o OCR, o painel e a fila. Na reunião " +
    "não faço o tour guiado (custa 30 s). No JAT-02 eu digo: suponha que liguei e o fornecedor confirmou 13.890; corrijo com a tecla C " +
    "e a barra sobe no lugar. Na vida real seria a tecla F, pedir ao fornecedor. Peço cotação nos dois “sob consulta” e aprovo os três " +
    "casos de OCR. No Documento, arrasto a barra para comparar o PDF com o que a máquina entendeu. " +
    "SE PERGUNTAREM sobre o OCR: na versão publicada ele vem de um cache feito localmente, porque a Vercel não roda o OCR; por isso aqui a leitura é mais rápida. " +
    "NÃO suba um PDF desconhecido ao vivo: se o layout for novo, a plataforma avisa que nada foi lido, e isso é o comportamento certo, mas vale ensaiar.");

  // ============================================================ 11. a tela anotada
  s = conteudo("03 · PROTÓTIPO", "A tela do conferente mostra o problema no lugar exato do PDF", "Protótipo");
  const fx = M, fy = 1.8, fw = 8.7, fh = fw * 900 / 1440, k = fw / 1440;
  ret(s, fx, fy, fw, fh, HEX.lt1, "tela moldura", { line: { color: HEX.accent4, width: 0.75 }, shadow: sombra() });
  s.addImage({ path: IMG("04_caso_jat02_2x.png"), x: fx, y: fy, w: fw, h: fh, objectName: "!!tela", altText: "Fila de revisão com o caso JAT-02" });
  const pontos = [
    [381, 309, "A fila", "6 casos agrupados por problema, o bloqueante primeiro"],
    [1184, 452, "O motivo e a sugestão", "“quebra a ordem das grades; plausível 13.890,00”"],
    [820, 682, "O PDF marcado na célula", "zoom automático no valor lido; dá para arrastar"],
    [1122, 560, "Os valores da linha", "a barra vermelha quebra a escada; o tracejado é a sugestão"],
    [393, 794, "A decisão", "aprovar, corrigir, pedir ao fornecedor ou excluir; teclas A, C, F, X"],
  ];
  pontos.forEach(([px, py, t, d], i) => {
    num(s, fx + px * k - 0.17, fy + py * k - 0.17, i + 1, `a${i + 2} ponto${i}`, HEX.accent1, 0.34);
    const y = 1.85 + i * 1.02;
    num(s, 9.75, y, i + 1, `a${i + 2} leg${i} n`, HEX.accent1, 0.34);
    txt(s, t, { x: 10.25, y: y - 0.04, w: 2.5, h: 0.38, fontSize: 15, bold: true, color: C.text1, objectName: `a${i + 2} leg${i} t` });
    txt(s, d, { x: 10.25, y: y + 0.32, w: 2.5, h: 0.62, fontSize: 12, color: C.text2, objectName: `a${i + 2} leg${i} d` });
  });
  s.addNotes("A fila (1 min). Esta é a tela que substitui a conferência linha a linha. À esquerda os casos, o bloqueante primeiro. " +
    "No caso aberto: o motivo em português, a sugestão, e o PDF original com zoom direto na célula. Ao lado, os cinco valores da " +
    "linha. A decisão é um clique ou uma tecla, e fica registrada com o nome de quem decidiu. No próximo slide eu dou zoom no erro.");

  // ============================================================ 12. zoom no erro (Morph)
  s = pres.addSlide({ masterName: "ESCURO", sectionTitle: "Protótipo" });
  const Z = 30, kz = Z / 1440, cx = 3.4, cy = 3.75;
  const zx = cx - 758.5 * kz, zy = cy - 712 * kz;
  s.addImage({ path: IMG("04_caso_jat02_2x.png"), x: zx, y: zy, w: Z, h: Z * 900 / 1440, objectName: "!!tela", altText: "Zoom na célula JAT-02 Grade 2" });
  ret(s, zx + 727 * kz - 0.08, zy + 704 * kz - 0.08, 63 * kz + 0.16, 18 * kz + 0.16, HEX.accent1, "a1 alvo", { fill: { type: "none" }, line: { color: HEX.accent1, width: 4 } });
  ret(s, 1.55, 2.55, 3.7, 0.55, HEX.accent1, "a2 balão", { shadow: sombra() });
  txt(s, "R$ 1.389,00 impresso no PDF", { x: 1.55, y: 2.55, w: 3.7, h: 0.55, fontSize: 15, bold: true, color: C.background1, align: "center", valign: "middle", objectName: "a2 balão t" });
  ret(s, 6.75, 0, W - 6.75, H, "0B0B0B", "painel zoom", { shadow: sombra() });
  txt(s, "ZOOM NO ERRO", { x: 7.2, y: 0.6, w: 5, h: 0.3, fontSize: 10, bold: true, color: "FF5A5C", charSpacing: 3, objectName: "a1 kicker" });
  txt(s, "Uma regra simples pega o que o olho deixa passar", { x: 7.2, y: 0.95, w: 5.5, h: 1.05, fontSize: 24, color: C.background1, fontFace: "Arial", objectName: "a1 titulo zoom" });
  s.addChart(pres.charts.BAR, [{ name: "Sofá Jatobá 3 lugares", labels: ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Couro"], values: [12950, 1389, 15210, 16240, 20850] }], {
    x: 7.1, y: 2.15, w: 5.7, h: 2.95, barDir: "col", barGapWidthPct: 45,
    chartColors: [HEX.lt1, HEX.accent1, HEX.lt1, HEX.lt1, HEX.lt1],
    showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "#,##0", dataLabelColor: HEX.lt1, dataLabelFontSize: 11, dataLabelFontFace: "+mn-lt",
    catAxisLabelColor: HEX.accent3, catAxisLabelFontSize: 11, catAxisLabelFontFace: "+mn-lt", catAxisLineShow: false,
    valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false, showTitle: false,
    objectName: "a3 escada" });
  txt(s, [
    { text: "Escada de grades: ", options: { bold: true, color: HEX.lt1 } },
    { text: "o preço sobe da Grade 1 ao Couro. O 1.389 quebra a ordem, vira caso Alta e bloqueia o cadastro, com a sugestão R$ 13.890,00.", options: { color: HEX.accent4 } },
  ], { x: 7.2, y: 5.3, w: 5.5, h: 0.95, fontSize: 14, objectName: "a4 escada t" });
  txt(s, "Na tela: corrigir com a tecla C, e a barra vermelha sobe para o lugar certo.", { x: 7.2, y: 6.35, w: 5.5, h: 0.5, fontSize: 13, italic: true, color: C.accent3, objectName: "a5 escada d" });
  s.addNotes("Zoom (1 min). Este é o erro que mais custa: um zero a menos. Passaria no olho numa tabela de 104 linhas. A regra é " +
    "simples: dentro de uma linha, o preço tem que subir da Grade 1 ao Couro. Quando quebra, a máquina não corrige sozinha: abre " +
    "um caso Alta com a sugestão, e o cadastro fica bloqueado até alguém decidir.");

  // ============================================================ 13. painel do resultado
  s = conteudo("03 · PROTÓTIPO", "O resultado do PDF do case, num painel só", "Protótipo");
  const kpis = [
    ["FaTableList", "104", "linhas produto × variação", HEX.dk1],
    ["FaBarcode", "24/24", "códigos do PDF extraídos", HEX.dk1],
    ["FaUserCheck", "6", "casos para uma pessoa", HEX.accent1],
    ["FaPenToSquare", "3/3", "erratas aplicadas sozinhas", HEX.dk2],
  ];
  kpis.forEach(([ic, n, d, cor], i) => {
    const x = M + i * 3.07;
    ret(s, x, 1.85, 2.85, 1.25, cor, `a${i + 1} kpi${i}`, { shadow: sombra() });
    s.addImage({ data: ICONES[ic + HEX.lt1], x: x + 0.25, y: 2.25, w: 0.45, h: 0.45, objectName: `a${i + 1} kpi${i} ic` });
    txt(s, n, { x: x + 0.9, y: 1.95, w: 1.85, h: 0.65, fontSize: 32, color: C.background1, fontFace: "Arial", valign: "middle", objectName: `a${i + 1} kpi${i} n` });
    txt(s, d, { x: x + 0.9, y: 2.6, w: 1.9, h: 0.4, fontSize: 12, color: C.accent4, objectName: `a${i + 1} kpi${i} d` });
  });
  // rosca
  ret(s, M, 3.35, 3.85, 3.4, HEX.lt2, "a5 p1");
  txt(s, "SEM TOQUE HUMANO", { x: M + 0.25, y: 3.5, w: 3.4, h: 0.3, fontSize: 10, bold: true, color: C.accent3, charSpacing: 2, objectName: "a5 p1 t" });
  s.addChart(pres.charts.DOUGHNUT, [{ name: "Linhas", labels: ["Aprovadas pelas regras", "Revisão humana"], values: [94, 10] }], {
    x: M + 0.15, y: 3.85, w: 2.0, h: 2.0, holeSize: 70, chartColors: [HEX.dk1, HEX.accent1], showLegend: false,
    showValue: false, showLabel: false, showPercent: false, showTitle: false, dataBorder: { pt: 1, color: HEX.lt2 }, objectName: "a5 rosca grande" });
  txt(s, "90%", { x: M + 0.15, y: 4.55, w: 2.0, h: 0.6, fontSize: 24, bold: true, color: C.text1, align: "center", valign: "middle", objectName: "a5 rosca pct" });
  [["94", "aprovadas pelas regras", HEX.dk1], ["10", "em 6 casos de revisão", HEX.accent1]].forEach(([n, d, cor], i) => {
    ret(s, M + 2.3, 4.15 + i * 0.75, 0.16, 0.16, cor, `a5 leg${i} m`);
    txt(s, n, { x: M + 2.55, y: 4.03 + i * 0.75, w: 1.2, h: 0.35, fontSize: 18, bold: true, color: C.text1, objectName: `a5 leg${i} n` });
    txt(s, d, { x: M + 2.55, y: 4.36 + i * 0.75, w: 1.25, h: 0.35, fontSize: 10.5, color: C.text2, objectName: `a5 leg${i} d` });
  });
  txt(s, "As 10 linhas em revisão viram 6 casos: dá para decidir em menos de um minuto.", { x: M + 0.25, y: 6.0, w: 3.4, h: 0.6, fontSize: 12, italic: true, color: C.text2, objectName: "a5 p1 n" });
  // categorias
  const x2 = M + 4.1;
  ret(s, x2, 3.35, 3.85, 3.4, HEX.lt2, "a6 p2");
  txt(s, "LINHAS POR CATEGORIA", { x: x2 + 0.25, y: 3.5, w: 3.4, h: 0.3, fontSize: 10, bold: true, color: C.accent3, charSpacing: 2, objectName: "a6 p2 t" });
  s.addChart(pres.charts.BAR, [{ name: "Linhas", labels: ["Lançamentos 2027", "Mesas, cadeiras e aparadores", "Estofados"], values: [7, 22, 75] }], {
    x: x2 + 0.1, y: 3.85, w: 3.65, h: 2.75, barDir: "bar", barGapWidthPct: 55, chartColors: [HEX.dk1],
    showValue: true, dataLabelPosition: "outEnd", dataLabelColor: HEX.dk1, dataLabelFontSize: 12, dataLabelFontFace: "+mn-lt", dataLabelFontBold: true,
    catAxisLabelColor: HEX.dk2, catAxisLabelFontSize: 10.5, catAxisLabelFontFace: "+mn-lt", catAxisLineShow: false,
    valAxisHidden: true, valAxisMaxVal: 90, valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false, showTitle: false,
    objectName: "a6 categorias" });
  // tempo
  const x3 = M + 8.2;
  ret(s, x3, 3.35, 3.93, 3.4, HEX.dk1, "a7 p3");
  txt(s, "TEMPO DE LEITURA", { x: x3 + 0.25, y: 3.5, w: 3.4, h: 0.3, fontSize: 10, bold: true, color: C.accent3, charSpacing: 2, objectName: "a7 p3 t" });
  txt(s, "Máquina", { x: x3 + 0.25, y: 4.05, w: 2, h: 0.3, fontSize: 13, color: C.background1, objectName: "a7 maq t" });
  txt(s, "segundos", { x: x3 + 2.0, y: 4.0, w: 1.7, h: 0.38, fontSize: 18, bold: true, color: "FF5A5C", align: "right", objectName: "a7 maq n" });
  ret(s, x3 + 0.25, 4.45, 3.43, 0.2, "333333", "a7 maq trilho");
  ret(s, x3 + 0.25, 4.45, 0.06, 0.2, HEX.accent1, "a8 maq barra");
  txt(s, "À mão*", { x: x3 + 0.25, y: 4.95, w: 2, h: 0.3, fontSize: 13, color: C.background1, objectName: "a7 mao t" });
  txt(s, "~52 min", { x: x3 + 2.0, y: 4.9, w: 1.7, h: 0.38, fontSize: 18, bold: true, color: C.background1, align: "right", objectName: "a7 mao n" });
  ret(s, x3 + 0.25, 5.35, 3.43, 0.2, HEX.accent3, "a8 mao barra");
  txt(s, "*estimativa de 30 s por linha lida, digitada e conferida; a linha de base do discovery troca esse número pelo real.",
    { x: x3 + 0.25, y: 5.8, w: 3.43, h: 0.8, fontSize: 10.5, italic: true, color: C.accent3, objectName: "a8 nota" });
  s.addNotes("Painel (30 s; já falei dos números no slide 2, aqui só o tempo e as erratas). É o mesmo painel que a plataforma mostra depois da leitura. 104 linhas, todos os 24 códigos do PDF, " +
    "90% aprovadas pelas regras, e as três erratas aplicadas sozinhas com o valor original guardado. O tempo manual é uma " +
    "estimativa minha; o número real sai do discovery.");

  // ============================================================ 14. documento + planilha
  s = conteudo("03 · PROTÓTIPO", "Cada preço da planilha aponta para o lugar de onde saiu no PDF", "Protótipo");
  const iw = 5.25, xd = W - M - iw;
  navegador(s, IMG("09_comparar.png"), M, 1.8, iw, "a1 doc", "Documento comparando o PDF com o que a máquina entendeu");
  navegador(s, IMG("11_planilha.png"), xd, 1.8, iw, "a2 planilha", "Planilha com prévia do trecho do PDF");
  const yb = 1.8 + 0.26 + iw * 900 / 1440 + 0.15;
  icone(s, M, yb, 0.42, "FaArrowsLeftRight", HEX.accent1, HEX.lt1, "a1 doc c");
  txt(s, "Comparar: arraste a barra para ver o PDF original de um lado e o que a máquina entendeu do outro.",
    { x: M + 0.55, y: yb - 0.02, w: iw - 0.55, h: 0.6, fontSize: 13, color: C.text2, objectName: "a1 doc leg" });
  icone(s, xd, yb, 0.42, "FaFilter", HEX.dk1, HEX.lt1, "a2 planilha c");
  txt(s, "Planilha com filtros (revisar, sob consulta, errata, promoção, OCR); ao passar o mouse, aparece o trecho do PDF.",
    { x: xd + 0.55, y: yb - 0.02, w: iw - 0.55, h: 0.6, fontSize: 13, color: C.text2, objectName: "a2 planilha leg" });
  const res = [["5", "abas na planilha: preços, revisão, resumo, condições, log"], ["17", "testes automatizados"], ["zero", "custo para rodar sem chave de API (regras + OCR)"], ["centavos", "de dólar por tabela com IA (estimativa, ainda não medida)"]];
  res.forEach(([n, d], i) => {
    const x = M + i * 3.07;
    txt(s, n, { x, y: 6.12, w: 2.9, h: 0.4, fontSize: 22, color: i === 3 ? C.accent1 : C.text1, fontFace: "Arial", objectName: `a3 res${i} n` });
    txt(s, d, { x, y: 6.52, w: 2.9, h: 0.45, fontSize: 11, color: C.text2, objectName: `a3 res${i} d` });
  });
  s.addNotes("Documento e planilha (15 s, a banca já viu na demo). Duas formas de auditar. No documento, dá para arrastar uma barra e comparar o PDF " +
    "original com o que a máquina entendeu, preço a preço. Na planilha, ao passar o mouse, aparece o trecho do PDF de onde o " +
    "valor saiu. A planilha baixada tem cinco abas. O custo de IA é estimativa, centavos de dólar por tabela; sem chave, roda só com regras.");

  // ============================================================ 15. piloto (ciclo)
  pres.addSection({ title: "Fechamento" });
  s = conteudo("PRÓXIMOS PASSOS", "Um piloto de 90 dias, medido contra a linha de base", "Fechamento");
  const ccx = 3.55, ccy = 4.25, R = 1.75, dn = 1.3;
  const ciclo = [["Discovery", "dias 1–15", -90, HEX.dk1], ["Piloto", "dias 15–45", 30, HEX.accent1], ["Produção", "dias 45–90", 150, HEX.dk2]];
  const pos = ciclo.map(([, , a]) => [ccx + R * Math.cos(a * Math.PI / 180), ccy + R * Math.sin(a * Math.PI / 180)]);
  s.addShape(pres.shapes.OVAL, { x: ccx - R, y: ccy - R, w: 2 * R, h: 2 * R, fill: { type: "none" }, line: { color: HEX.accent4, width: 2, dashType: "dash" }, objectName: "a1 anel" });
  s.addShape(pres.shapes.OVAL, { x: ccx - 0.85, y: ccy - 0.85, w: 1.7, h: 1.7, fill: { color: HEX.lt2 }, line: { color: HEX.lt2, width: 0 }, objectName: "a1 centro" });
  txt(s, "90", { x: ccx - 0.85, y: ccy - 0.55, w: 1.7, h: 0.7, fontSize: 36, bold: true, color: C.text1, align: "center", valign: "middle", fontFace: "Arial", objectName: "a1 centro n" });
  txt(s, "dias", { x: ccx - 0.85, y: ccy + 0.15, w: 1.7, h: 0.35, fontSize: 13, color: C.text2, align: "center", objectName: "a1 centro d" });
  ciclo.forEach(([t, q, , cor], i) => {
    const [px, py] = pos[i], g = i + 2;
    s.addShape(pres.shapes.OVAL, { x: px - dn / 2, y: py - dn / 2, w: dn, h: dn, fill: { color: cor }, line: { color: HEX.lt1, width: 4 }, objectName: `a${g} etapa${i}`, shadow: sombra() });
    txt(s, t, { x: px - dn / 2, y: py - 0.33, w: dn, h: 0.4, fontSize: 16, bold: true, color: C.background1, align: "center", valign: "middle", objectName: `a${g} etapa${i} t` });
    txt(s, q, { x: px - dn / 2, y: py + 0.07, w: dn, h: 0.3, fontSize: 10.5, color: C.background1, align: "center", objectName: `a${g} etapa${i} q` });
  });
  txt(s, "a cada fornecedor novo, o ciclo recomeça: discovery, piloto, produção", { x: ccx - 2.2, y: 6.55, w: 4.4, h: 0.3, fontSize: 11.5, italic: true, color: C.accent3, align: "center", objectName: "a4 recomeça" });
  const fases = [
    ["Discovery", HEX.dk1, ["Shadowing e entrevistas", "Linha de base de tempo e erro", "1 PDF de cada fornecedor"]],
    ["Piloto em paralelo", HEX.accent1, ["3 fornecedores de maior volume", "Máquina e pessoa fazendo o mesmo", "Comparar erro a erro"]],
    ["Produção assistida", HEX.dk2, ["Importação direta no ERP / VTEX", "Comparar com a tabela anterior", "Caixa de e-mail lida sozinha"]],
  ];
  fases.forEach(([t, cor, itens], i) => {
    const y = 1.9 + i * 1.22, g = i + 2;
    ret(s, 7.2, y, 0.12, 1.0, cor, `a${g} fase${i} m`);
    txt(s, t, { x: 7.5, y, w: 5.2, h: 0.38, fontSize: 17, bold: true, color: C.text1, objectName: `a${g} fase${i} t` });
    txt(s, itens.join("  ·  "), { x: 7.5, y: y + 0.42, w: 5.2, h: 0.6, fontSize: 13, color: C.text2, objectName: `a${g} fase${i} i` });
  });
  ret(s, 7.2, 5.6, 5.53, 1.2, HEX.dk1, "a5 crit", { shadow: sombra() });
  txt(s, "Sucesso do piloto (a confirmar com a linha de base)", { x: 7.45, y: 5.7, w: 5.1, h: 0.35, fontSize: 13, bold: true, color: "FF5A5C", objectName: "a5 crit t" });
  txt(s, "zero erro de preço chegando ao cadastro · ≥ 80% das linhas sem toque humano · tempo por tabela a uma fração do atual",
    { x: 7.45, y: 6.08, w: 5.1, h: 0.65, fontSize: 13, color: C.background1, objectName: "a5 crit d" });
  s.addNotes("Próximos passos (1 min). Eu não colocaria direto em produção. Primeiro a linha de base; depois um piloto em paralelo " +
    "com os três fornecedores de maior volume, máquina e pessoa fazendo o mesmo trabalho, comparando erro a erro. Só então a " +
    "integração com ERP e VTEX. É um ciclo: a cada fornecedor novo, mede, pilota e escala de novo. As metas finais saem da " +
    "linha de base, não de um número inventado agora.");

  // ============================================================ 16. encerramento
  s = pres.addSlide({ masterName: "ESCURO", sectionTitle: "Fechamento" });
  foto(s, IMG("foto_poltronas.jpg"), "foto fim", 25);
  ret(s, 0, 0, 8.6, H, "000000", "painel fim", { fill: { color: "000000", transparency: 15 } });
  marca(s, M, 0.7, 0.32, true);
  txt(s, "TESTE VOCÊ MESMO", { x: M + 0.5, y: 0.74, w: 6, h: 0.3, fontSize: 10.5, bold: true, color: C.accent4, charSpacing: 3 });
  icone(s, M, 1.5, 0.6, "FaLink", HEX.accent1, HEX.lt1, "a1 link c");
  txt(s, URL_APP || URL_GIT, { x: M + 0.8, y: 1.45, w: 7.6, h: 0.7, fontSize: URL_APP ? 30 : 19, color: C.background1, fontFace: "Arial", valign: "middle",
    hyperlink: { url: "https://" + (URL_APP || URL_GIT) }, objectName: "a1 link" });
  txt(s, URL_APP ? `Código, testes e README: ${URL_GIT}` : "Código, testes, README e instruções para rodar localmente",
    { x: M + 0.8, y: 2.2, w: 7.6, h: 0.4, fontSize: 13, color: C.accent4, objectName: "a1 git" });
  const ent = [["FaFileExcel", "Planilhas", "lida pela máquina e conferida (com as decisões da fila)"], ["FaDisplay", "Plataforma", "leitura, painel, fila, documento e planilha"], ["FaPersonChalkboard", "Apresentação", "este material, com notas"]];
  ent.forEach(([ic, t, d], i) => {
    const y = 3.05 + i * 0.68;
    icone(s, M, y, 0.48, ic, "333333", HEX.lt1, `a2 ent${i} c`);
    txt(s, t, { x: M + 0.75, y, w: 1.9, h: 0.48, fontSize: 16, bold: true, color: C.background1, valign: "middle", objectName: `a2 ent${i} t` });
    txt(s, d, { x: M + 2.6, y, w: 5.4, h: 0.48, fontSize: 13.5, color: C.accent4, valign: "middle", objectName: `a2 ent${i} d` });
  });
  txt(s, "Python · pdfplumber · RapidOCR (OCR local) · Claude API com saída em JSON Schema · regras próprias · openpyxl · FastAPI · HTML/JS com pdf.js · Vercel · pytest · Claude Code",
    { x: M, y: 5.25, w: 7.6, h: 0.65, fontSize: 12, color: C.accent3, objectName: "a3 ferramentas" });
  txt(s, "Obrigado.", { x: M, y: 6.05, w: 6, h: 0.85, fontSize: 40, color: C.background1, fontFace: "Arial", objectName: "a3 obrigado" });
  s.addNotes("Encerramento (30 s). O link fica aberto para testar com o PDF do case ou com outro PDF. Se perguntarem por que não " +
    "usei só IA: porque é um processo de preço, e cada número que entra no sistema precisa de uma razão auditável.");
}

(async () => {
  const B = HEX.lt1, D2 = HEX.dk2, P = HEX.dk1;
  await prepararIcones([
    ["FaFilePdf", D2], ["FaMagnifyingGlass", D2], ["FaKeyboard", D2], ["FaEye", D2], ["FaStore", D2],
    ["FaKeyboard", B], ["FaCartShopping", B], ["FaTags", B], ["FaDatabase", B], ["FaStore", B], ["FaFileInvoiceDollar", B],
    ["FaLayerGroup", B], ["FaClock", B], ["FaBullseye", B], ["FaShuffle", B], ["FaRotate", B], ["FaCalendarCheck", B],
    ["FaFilePdf", P], ["FaMagnifyingGlass", P], ["FaWandMagicSparkles", B], ["FaListCheck", B], ["FaTableCells", P],
    ["FaUserCheck", B], ["FaScaleBalanced", B], ["FaTableList", B], ["FaBarcode", B], ["FaPenToSquare", B],
    ["FaArrowsLeftRight", B], ["FaFilter", B], ["FaLink", B], ["FaFileExcel", B], ["FaDisplay", B], ["FaPersonChalkboard", B],
  ]);
  montar();
  await pres.writeFile({ fileName: OUT });
  try {
    const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");
    await applyTheme(OUT, THEME);
  } catch (e) { console.warn("Tema não aplicado (" + e.message + ")"); }
  console.log("ok:", OUT);
})();
