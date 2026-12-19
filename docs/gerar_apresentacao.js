// Gera docs/Apresentacao_Case_Novo_Ambiente.pptx
// Rodar: node docs/gerar_apresentacao.js   (precisa de: npm install pptxgenjs)
const path = require("path");
const pptxgen = require("pptxgenjs");

const OUT = path.join(__dirname, "Apresentacao_Case_Novo_Ambiente.pptx");
const IMG_TELA = path.join(__dirname, "tela_revisao.png");

const THEME = {
  name: "Case Novo Ambiente",
  headFontFace: "Arial",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "000000", lt1: "FFFFFF", dk2: "545454", lt2: "F3F3F3",
    accent1: "A21012", accent2: "1A1A1A", accent3: "8E8E8E", accent4: "D9D9D9",
    accent5: "C9A27E", accent6: "2E7D32", hlink: "A21012", folHlink: "545454",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.author = "Felipe";
pres.title = "Case prático: tabelas de preço de fornecedor";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

const W = 13.333, M = 0.6;

// ---------------------------------------------------------------- layouts
pres.defineSlideMaster({
  title: "CAPA",
  background: { color: HEX.dk1 },
  objects: [],
  slideNumber: null,
});
pres.defineSlideMaster({
  title: "CONTEUDO",
  background: { color: HEX.lt1 },
  margin: [0.5, 0.6, 0.6, 0.6],
  objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.42, w: 8, h: 0.3, fontSize: 10, bold: true,
        color: C.accent1, charSpacing: 3, margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.72, w: W - 2 * M, h: 0.95, fontSize: 28,
        bold: false, color: C.text1, valign: "top", align: "left", margin: 0, fontFace: "Arial" }, text: "" } },
    { text: { text: "Case · Analista de IA e Automação de Processos · Novo Ambiente", options: { x: M, y: 7.02, w: 8, h: 0.3,
        fontSize: 9, color: C.text2, margin: 0 } } },
  ],
  slideNumber: { x: W - M - 0.5, y: 7.02, w: 0.5, h: 0.3, fontSize: 9, color: C.text2, align: "right" },
});

// ---------------------------------------------------------------- helpers
function quadro(slide, x, y, s, texto, cor = C.text1, corTexto = C.background1, fs = 14) {
  // motivo visual: quadrado preto sólido com número/sigla em branco
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w: s, h: s, fill: { color: cor }, line: { color: cor, width: 0 },
    objectName: `quadro ${texto}` });
  slide.addText(texto, { x, y, w: s, h: s, fontSize: fs, bold: true, color: corTexto, align: "center", valign: "middle",
    margin: 0, isTextBox: true, fontFace: "Arial" });
}
function txt(slide, t, o) { slide.addText(t, Object.assign({ isTextBox: true, margin: 0, valign: "top" }, o)); }
function caixa(slide, x, y, w, h, cor = C.background2) {
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: cor }, line: { color: cor, width: 0 } });
}
function conteudo(kicker, titulo, secao) {
  const s = pres.addSlide({ masterName: "CONTEUDO", sectionTitle: secao });
  s.addText(kicker, { placeholder: "kicker" });
  s.addText(titulo, { placeholder: "title" });
  return s;
}
function seta(slide, x1, y1, x2, y2, cor = C.text2) {
  slide.addShape(pres.shapes.LINE, { x: x1, y: y1, w: x2 - x1, h: y2 - y1,
    line: { color: cor, width: 1.5, endArrowType: "triangle" } });
}

// ================================================================ 1. capa
pres.addSection({ title: "Abertura" });
let s = pres.addSlide({ masterName: "CAPA", sectionTitle: "Abertura" });
quadro(s, M, 0.85, 0.25, "", C.accent1);
txt(s, "CASE PRÁTICO · ANALISTA DE IA E AUTOMAÇÃO DE PROCESSOS", { x: M + 0.45, y: 0.8, w: 9, h: 0.35, fontSize: 11,
  bold: true, color: C.accent3, charSpacing: 3 });
txt(s, "Da tabela em PDF\nao preço no sistema", { x: M, y: 2.2, w: 11, h: 2.2, fontSize: 52, color: C.background1,
  fontFace: "Arial", valign: "top" });
txt(s, "A IA lê, as regras conferem, a pessoa decide só as exceções.", { x: M, y: 4.55, w: 11, h: 0.5, fontSize: 20,
  color: C.accent4, italic: true });
txt(s, "Felipe  ·  Novo Ambiente  ·  dezembro de 2026", { x: M, y: 6.5, w: 8, h: 0.4, fontSize: 12, color: C.accent3 });
s.addNotes("Abertura (30 s). Vou mostrar três coisas que o e-mail pediu: como eu faria o discovery, o desenho da " +
  "solução com o lugar da IA e da conferência humana, e o protótipo funcionando com o PDF de exemplo. " +
  "A ideia central cabe numa frase: a IA lê, as regras conferem, a pessoa decide só as exceções.");

// ================================================================ 2. resumo
s = conteudo("RESUMO", "Com o PDF de exemplo, a pessoa conferiu 6 casos em vez de 104 linhas", "Abertura");
const stats = [
  ["104", "linhas produto × variação extraídas, de 24 códigos e 5 páginas"],
  ["90%", "aprovadas pelas regras, sem toque humano"],
  ["6", "casos na fila de revisão, com motivo, sugestão e a página do PDF ao lado"],
  ["0", "preços alterados pela máquina sem uma regra ou decisão registrada"],
];
stats.forEach(([n, d], i) => {
  const x = M + i * 3.07;
  caixa(s, x, 2.05, 2.85, 2.6);
  txt(s, n, { x: x + 0.3, y: 2.3, w: 2.3, h: 1.1, fontSize: 60, color: i === 3 ? C.accent1 : C.text1, fontFace: "Arial" });
  txt(s, d, { x: x + 0.3, y: 3.45, w: 2.3, h: 1.1, fontSize: 14, color: C.text2 });
});
txt(s, [
  { text: "Discovery: ", options: { bold: true } }, { text: "6 papéis para ouvir e uma linha de base de tempo, erro e volume antes de automatizar.", options: { breakLine: true } },
  { text: "Solução: ", options: { bold: true } }, { text: "IA para ler layouts variados e páginas escaneadas; regras auditáveis para conferir; pessoa nas exceções.", options: { breakLine: true } },
  { text: "Protótipo: ", options: { bold: true } }, { text: "Python + Claude + OCR local, planilha .xlsx e tela de conferência. Funciona sem IA, com custo zero.", options: {} },
], { x: M, y: 5.05, w: W - 2 * M, h: 1.6, fontSize: 16, color: C.text1, paraSpaceAfter: 6 });
s.addNotes("Resumo (1,5 min). Os números são do PDF de exemplo. O ponto principal não é o 90%, é o zero: nenhum preço " +
  "foi alterado pela máquina sem uma regra explícita ou uma decisão de alguém. Num processo de preço, um erro silencioso " +
  "custa mais do que uma revisão a mais.");

// ================================================================ 3. o problema
pres.addSection({ title: "Discovery" });
s = conteudo("O PROBLEMA", "Hoje, cada tabela passa por digitação manual, e erro de preço vira margem errada", "Discovery");
const etapas = [
  ["1", "Recebe", "PDF por e-mail, formato diferente para cada fornecedor"],
  ["2", "Lê e interpreta", "grades, acabamentos, erratas, promoções, “sob consulta”"],
  ["3", "Digita", "produto, variação e preço, linha a linha"],
  ["4", "Confere", "olho no PDF e olho na planilha"],
  ["5", "Cadastra", "custo no ERP, markup, preço de venda na loja e na VTEX"],
];
etapas.forEach(([n, t, d], i) => {
  const x = M + i * 2.46;
  quadro(s, x, 2.0, 0.5, n);
  txt(s, t, { x, y: 2.65, w: 2.2, h: 0.4, fontSize: 18, bold: true, color: C.text1 });
  txt(s, d, { x, y: 3.1, w: 2.15, h: 1.0, fontSize: 14, color: C.text2 });
  if (i < 4) seta(s, x + 0.65, 2.25, x + 2.35, 2.25, C.accent4);
});
caixa(s, M, 4.5, W - 2 * M, 2.1);
txt(s, "Onde dói (hipóteses para validar no discovery)", { x: M + 0.35, y: 4.7, w: 8, h: 0.4, fontSize: 16, bold: true,
  color: C.accent1 });
txt(s, [
  { text: "Tempo: cada tabela consome horas de alguém que poderia estar negociando ou atendendo.", options: { bullet: true, breakLine: true } },
  { text: "Erro: um zero a menos ou uma errata esquecida vira venda abaixo do custo ou preço fora do mercado.", options: { bullet: true, breakLine: true } },
  { text: "Atraso: entre receber a tabela e o preço estar no sistema, a loja vende com a tabela antiga.", options: { bullet: true } },
], { x: M + 0.35, y: 5.15, w: W - 2 * M - 0.7, h: 1.35, fontSize: 15, color: C.text1, paraSpaceAfter: 4 });
s.addNotes("O problema (1,5 min). A Novo Ambiente revende dezenas de marcas e designers, então são muitas tabelas, cada " +
  "uma num formato. O preço da tabela é custo de compra: ele vira markup e preço de venda na loja e no e-commerce. " +
  "Por isso o risco principal não é o tempo, é o erro que passa despercebido. Essas dores são hipóteses: o discovery confirma ou derruba.");

// ================================================================ 4. quem entrevistar
s = conteudo("01 · DISCOVERY", "Quem eu entrevistaria, e o que quero ouvir de cada um", "Discovery");
const pessoas = [
  ["Quem digita hoje", "Acompanho ao vivo 2 ou 3 tabelas (shadowing). Onde trava, o que consulta, que atalhos usa, o que já deu errado."],
  ["Comprador / gestor de compras", "Quais fornecedores, quantas tabelas por mês, quem manda errata, o que é negociado fora da tabela."],
  ["Precificação / comercial", "Como o custo vira preço de venda, qual erro custa mais caro, que alerta ajudaria a decidir."],
  ["Cadastro ERP / VTEX", "Formato de importação, código interno × código do fornecedor, como variações viram SKU."],
  ["Vendedor de loja", "Quando o preço errado aparece na venda, e quanto tempo leva para ser corrigido."],
  ["Financeiro / fiscal", "IPI, frete, condições de pagamento, descontos: o que precisa sair da tabela junto com o preço."],
];
pessoas.forEach(([t, d], i) => {
  const col = i % 3, lin = Math.floor(i / 3);
  const x = M + col * 4.1, y = 1.95 + lin * 2.45;
  caixa(s, x, y, 3.85, 2.2);
  quadro(s, x + 0.3, y + 0.3, 0.42, String(i + 1), i === 0 ? C.accent1 : C.text1, C.background1, 12);
  txt(s, t, { x: x + 0.9, y: y + 0.32, w: 2.8, h: 0.45, fontSize: 16, bold: true, color: C.text1, valign: "middle" });
  txt(s, d, { x: x + 0.3, y: y + 0.95, w: 3.3, h: 1.15, fontSize: 13, color: C.text2 });
});
s.addNotes("Quem entrevistar (2 min). Começo pela pessoa que digita, e não com entrevista: sentado ao lado, vendo o processo " +
  "real, porque o que as pessoas contam e o que fazem costuma ser diferente. Depois subo para quem decide com o preço " +
  "(compras e precificação) e desço para quem recebe o resultado (cadastro, loja). O financeiro entra porque a tabela " +
  "não traz só preço: traz IPI, frete e condições.");

// ================================================================ 5. o que medir
s = conteudo("01 · DISCOVERY", "O que medir antes de automatizar: a linha de base", "Discovery");
const linhasMet = [
  ["Volume", "Tabelas por mês, fornecedores ativos, itens por tabela, % PDF digital × escaneado × Excel"],
  ["Tempo", "Minutos por tabela (ler, digitar, conferir) e prazo entre receber e o preço estar no sistema"],
  ["Qualidade", "Erros por 100 linhas, erros achados só depois do cadastro e o custo de cada erro"],
  ["Complexidade", "Frequência de erratas, promoções com data, “sob consulta”, variações em mais de uma dimensão"],
  ["Retrabalho", "Quantas vezes uma tabela volta, quantas perguntas ao fornecedor por tabela"],
];
const linhaTab = (a, b, cab) => [
  { text: a, options: { bold: true, color: cab ? HEX.lt1 : HEX.dk1, fill: { color: cab ? HEX.dk1 : HEX.lt2 } } },
  { text: b, options: { color: cab ? HEX.lt1 : HEX.dk1, fill: { color: cab ? HEX.dk1 : HEX.lt1 } } },
];
s.addTable([linhaTab("Dimensão", "Métrica", true), ...linhasMet.map(([a, b]) => linhaTab(a, b))], {
  x: M, y: 1.95, w: 7.9, colW: [1.7, 6.2], fontSize: 13, fontFace: "Calibri", rowH: 0.62, valign: "middle",
  border: { type: "solid", pt: 0.75, color: HEX.accent4 }, margin: 0.08,
});
caixa(s, 9.0, 1.95, 3.73, 4.6, C.text1);
txt(s, "Como coletar", { x: 9.3, y: 2.2, w: 3.2, h: 0.4, fontSize: 16, bold: true, color: C.background1 });
txt(s, [
  { text: "2 semanas de registro simples: tabela, fornecedor, início, fim, erros", options: { bullet: true, breakLine: true } },
  { text: "Reconferir uma amostra de 20 tabelas já cadastradas", options: { bullet: true, breakLine: true } },
  { text: "Juntar 1 PDF de cada fornecedor para mapear layouts", options: { bullet: true } },
], { x: 9.3, y: 2.7, w: 3.2, h: 2.2, fontSize: 14, color: C.accent4, paraSpaceAfter: 6 });
txt(s, "Sem linha de base, não dá para provar o ganho no piloto.", { x: 9.3, y: 5.3, w: 3.2, h: 1.0, fontSize: 14,
  italic: true, color: C.background1 });
s.addNotes("O que medir (2 min). Cinco dimensões. A mais importante é qualidade: erros por 100 linhas e, principalmente, " +
  "erros que só aparecem depois do cadastro, porque esses têm custo real. A coleta é barata: duas semanas de registro e " +
  "uma amostra reconferida. Esses números viram a meta do piloto.");

// ================================================================ 6. o que o PDF ensina
s = conteudo("01 · DISCOVERY", "O próprio PDF de exemplo já mostra onde a automação ingênua erra", "Discovery");
const armadilhas = [
  ["Erro de digitação", "JAT-02 Grade 2 = R$ 1.389,00 no meio de valores perto de R$ 13 mil"],
  ["Errata", "CAM-01 couro: o valor impresso na p. 2 está errado; vale o da p. 4"],
  ["Promoção com data", "ALE-65 Freijó: R$ 1.390 até 31/01, depois volta a R$ 1.650"],
  ["Saindo de linha", "QUA-45 Travertino: pedidos só até 31/03/2027"],
  ["Sem preço", "“—” e “sob consulta” não podem virar zero"],
  ["Nome só na 1ª linha", "inclusive quando a tabela continua na página seguinte"],
  ["Três layouts", "grade de preços, cards com pontilhado e uma página escaneada e torta"],
  ["Variação composta", "Cadeira Sálvia: madeira × tecido"],
];
armadilhas.forEach(([t, d], i) => {
  const col = i % 2, lin = Math.floor(i / 2);
  const x = M + col * 6.15, y = 1.95 + lin * 1.2;
  quadro(s, x, y + 0.05, 0.42, String(i + 1), i === 0 ? C.accent1 : C.text1, C.background1, 12);
  txt(s, t, { x: x + 0.65, y, w: 5.3, h: 0.38, fontSize: 16, bold: true, color: C.text1 });
  txt(s, d, { x: x + 0.65, y: y + 0.4, w: 5.3, h: 0.6, fontSize: 14, color: C.text2 });
});
s.addNotes("O que o PDF ensina (2 min). Tratei o PDF como parte do discovery. Ele tem pelo menos oito armadilhas, e cada " +
  "uma é um tipo de erro que acontece com tabela real. Uma automação que só extrai texto erraria várias delas em silêncio: " +
  "cadastraria R$ 1.389, ignoraria a errata e trataria “sob consulta” como vazio. Cada armadilha virou uma regra e um teste no protótipo.");

// ================================================================ 7. desenho
pres.addSection({ title: "Solução" });
s = conteudo("02 · DESENHO DA SOLUÇÃO", "O fluxo: a máquina lê e confere, a pessoa só entra nas exceções", "Solução");
// faixas
txt(s, "MÁQUINA", { x: M, y: 2.05, w: 1.2, h: 0.3, fontSize: 10, bold: true, color: C.text2, charSpacing: 2 });
txt(s, "PESSOA", { x: M, y: 5.25, w: 1.2, h: 0.3, fontSize: 10, bold: true, color: C.accent1, charSpacing: 2 });
s.addShape(pres.shapes.LINE, { x: M, y: 4.95, w: W - 2 * M, h: 0, line: { color: HEX.accent4, width: 1, dashType: "dash" } });
const nos = [
  { x: 0.6, t: "PDF do fornecedor", d: "e-mail ou upload", cor: C.background2, ct: C.text1 },
  { x: 2.95, t: "Leitura", d: "texto do PDF + OCR local na página escaneada", cor: C.background2, ct: C.text1 },
  { x: 5.3, t: "IA (Claude)", d: "lê qualquer layout; devolve JSON no formato fixo", cor: C.accent1, ct: C.background1 },
  { x: 7.65, t: "Regras", d: "errata, escada de grades, faixa, duplicados, completude", cor: C.text1, ct: C.background1 },
  { x: 10.0, t: "Planilha / ERP", d: "aprovado automaticamente", cor: C.background2, ct: C.text1 },
];
nos.forEach((n) => {
  caixa(s, n.x, 2.45, 2.15, 1.85, n.cor);
  txt(s, n.t, { x: n.x + 0.2, y: 2.6, w: 1.8, h: 0.45, fontSize: 16, bold: true, color: n.ct });
  txt(s, n.d, { x: n.x + 0.2, y: 3.1, w: 1.8, h: 1.1, fontSize: 12, color: n.ct });
});
[2.75, 5.1, 7.45, 9.8].forEach((x) => seta(s, x, 3.37, x + 0.2, 3.37, C.text1));
// pessoa
caixa(s, 7.65, 5.25, 4.5, 1.5, C.background2);
quadro(s, 7.85, 5.45, 0.42, "!", C.accent1, C.background1, 14);
txt(s, "Fila de revisão", { x: 8.45, y: 5.45, w: 3.5, h: 0.42, fontSize: 16, bold: true, color: C.text1, valign: "middle" });
txt(s, "motivo + sugestão + página do PDF; decisão registrada com quem e quando", { x: 7.85, y: 5.95, w: 4.1, h: 0.7,
  fontSize: 12, color: C.text2 });
seta(s, 8.7, 4.3, 8.7, 5.2, C.accent1);
seta(s, 12.15, 6.0, 12.45, 6.0, C.text1);
s.addShape(pres.shapes.LINE, { x: 12.45, y: 4.3, w: 0, h: 1.7, flipV: true, line: { color: HEX.dk1, width: 1.5, endArrowType: "triangle" } });
txt(s, "Dupla leitura: onde IA e regras concordam, a confiança sobe; onde discordam, vai para a fila.", {
  x: 0.6, y: 5.75, w: 6.6, h: 0.9, fontSize: 14, italic: true, color: C.text2 });
s.addNotes("Desenho (2,5 min). Em cima, a máquina; embaixo, a pessoa. A IA entra num ponto só: ler o documento, porque é ali " +
  "que a variedade de layouts mata qualquer regra fixa. Ela devolve um JSON num formato fixo e não corrige nada. " +
  "Quem confere são regras explícitas e auditáveis. O que as regras não conseguem aprovar vai para a fila da pessoa, " +
  "com o motivo e a página do PDF. Quando tenho as duas leituras, IA e regras, comparo: concordância aumenta a confiança, " +
  "divergência vira caso de revisão.");

// ================================================================ 8. ia x pessoa
s = conteudo("02 · DESENHO DA SOLUÇÃO", "Onde entra a IA, onde entram as regras e onde entra a pessoa", "Solução");
const colunas = [
  ["IA", C.accent1, ["Ler tabelas de qualquer layout", "Ler página escaneada", "Repetir o nome do produto nas linhas", "Separar errata, promoção e “sob consulta”"]],
  ["Regras", C.text1, ["Aplicar errata e guardar o valor original", "Checar a escada Grade 1 → Couro", "Garantir que todo código do PDF virou linha", "Recusar preço zero, duplicado ou fora da faixa"]],
  ["Pessoa", C.text2, ["Decidir os casos Alta (bloqueiam o cadastro)", "Conferir OCR e “sob consulta”", "Falar com o fornecedor quando precisa", "Aprovar o fornecedor novo na 1ª vez"]],
];
colunas.forEach(([t, cor, itens], i) => {
  const x = M + i * 4.1;
  caixa(s, x, 1.95, 3.85, 0.7, cor);
  txt(s, t, { x: x + 0.3, y: 1.95, w: 3.3, h: 0.7, fontSize: 20, bold: true, color: C.background1, valign: "middle" });
  caixa(s, x, 2.65, 3.85, 3.0);
  txt(s, itens.map((it, j) => ({ text: it, options: { bullet: true, breakLine: j < itens.length - 1 } })), {
    x: x + 0.3, y: 2.9, w: 3.35, h: 2.6, fontSize: 15, color: C.text1, paraSpaceAfter: 8 });
});
txt(s, [
  { text: "Regra de ouro: ", options: { bold: true, color: HEX.accent1 } },
  { text: "a IA copia o que está impresso e nunca “conserta” um preço. Se ela errar, o erro aparece na fila em vez de entrar no sistema.", options: { color: HEX.dk1 } },
], { x: M, y: 5.95, w: W - 2 * M, h: 0.7, fontSize: 16 });
s.addNotes("IA, regras e pessoa (2 min). Divisão de trabalho clara. A IA faz o que regra fixa não faz bem: entender layout " +
  "novo e imagem. As regras fazem o que precisa ser auditável e repetível. A pessoa fica com julgamento: o que bloqueia, " +
  "o que exige falar com o fornecedor. A regra de ouro é a que dá segurança para escalar.");

// ================================================================ 9. protótipo tela
pres.addSection({ title: "Protótipo" });
s = conteudo("03 · PROTÓTIPO", "A tela do conferente: só os casos que precisam de alguém", "Protótipo");
s.addImage({ path: IMG_TELA, x: M, y: 1.9, w: 8.4, h: 8.4 * 692 / 1220, altText: "Tela de conferência com a fila de revisão",
  objectName: "captura da tela" });
const callouts = [
  ["Sobe o PDF", "ou usa o exemplo; escolhe ler com IA, só regras ou os dois"],
  ["Indicadores", "linhas extraídas, % aprovado automaticamente, casos abertos"],
  ["Caso a caso", "o motivo, a sugestão e a página do PDF ao lado, sem abrir o arquivo"],
  ["Decisão rastreável", "aprovar, corrigir, pedir ao fornecedor; fica no log com o responsável"],
];
callouts.forEach(([t, d], i) => {
  const y = 1.95 + i * 1.15;
  quadro(s, 9.35, y, 0.42, String(i + 1), C.text1, C.background1, 12);
  txt(s, t, { x: 9.95, y: y - 0.02, w: 2.8, h: 0.4, fontSize: 15, bold: true, color: C.text1 });
  txt(s, d, { x: 9.95, y: y + 0.38, w: 2.8, h: 0.7, fontSize: 12, color: C.text2 });
});
s.addNotes("Protótipo, a tela (2 min). Aqui faço a demo ao vivo se der tempo: subo o PDF, mostro os indicadores e abro o caso " +
  "do JAT-02. A regra mostra os vizinhos, sugere R$ 13.890 e exibe a página do PDF. Eu escolho corrigir, coloco meu nome, " +
  "e a decisão vai para o log. A fila cai de 6 para 5.");

// ================================================================ 10. planilha
s = conteudo("03 · PROTÓTIPO", "A planilha: produto, variação e preço, com o porquê de cada exceção", "Protótipo");
const cab = ["Código", "Produto", "Variação", "Preço (R$)", "Status", "Revisar?", "Motivo / registro"];
const amostra = [
  ["JAT-01", "Sofá Jatobá", "2 lugares · Grade 1", "9.870,00", "OK", "Não", ""],
  ["JAT-02", "Sofá Jatobá", "3 lugares · Grade 2", "1.389,00", "OK", "Sim", "Quebra a ordem das grades. Sugestão: 13.890,00"],
  ["CAM-01", "Poltrona Cambará", "Couro", "7.940,00", "OK", "Não", "Errata aplicada (impresso: 7.490,00)"],
  ["CAM-01", "Poltrona Cambará", "Grade 4", "—", "Indisponível", "Não", "“—” no PDF"],
  ["ALE-65", "Banqueta Alecrim", "65 cm · Freijó", "1.650,00", "OK", "Não", "Promo 1.390,00 até 31/01/2027"],
  ["IPE-01", "Sofá Ipê", "Módulo de canto · Couro", "—", "Sob consulta", "Sim", "Pedir cotação ao fornecedor"],
];
const corLinha = (r) => (r[5] === "Sim" ? (r[0] === "JAT-02" ? "FBE1DE" : "FFF4D6") : HEX.lt1);
s.addTable([
  cab.map((c) => ({ text: c, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk1 } } })),
  ...amostra.map((r) => r.map((c, j) => ({ text: c, options: { color: HEX.dk1, fill: { color: j < 6 ? corLinha(r) : HEX.lt1 },
    align: j === 3 ? "right" : "left" } }))),
], { x: M, y: 1.95, w: W - 2 * M, colW: [0.95, 1.85, 2.4, 1.2, 1.35, 0.95, 3.43], fontSize: 12, fontFace: "Calibri",
  rowH: 0.42, valign: "middle", border: { type: "solid", pt: 0.5, color: HEX.accent4 }, margin: 0.06 });
const abas = [["Preços", "uma linha por variação, 23 colunas"], ["Revisão", "a fila do conferente, com decisão"],
  ["Resumo", "metadados e números"], ["Condições", "IPI, grades, erratas"], ["Log", "auditoria passo a passo"]];
abas.forEach(([t, d], i) => {
  const x = M + i * 2.46;
  caixa(s, x, 5.3, 2.3, 1.3);
  txt(s, t, { x: x + 0.2, y: 5.45, w: 1.9, h: 0.4, fontSize: 15, bold: true, color: C.text1 });
  txt(s, d, { x: x + 0.2, y: 5.85, w: 1.9, h: 0.65, fontSize: 12, color: C.text2 });
});
s.addNotes("A planilha (1,5 min). As três primeiras colunas são o que o e-mail pediu: produto, variação e preço. O resto é o " +
  "que torna a planilha confiável: status em vez de zero, o motivo de cada revisão, o valor antes da errata, a promoção " +
  "com data e a coluna de preço com IPI, que é fórmula. Vermelho bloqueia, amarelo é conferir.");

// ================================================================ 11. resultados
s = conteudo("03 · PROTÓTIPO", "Resultado no PDF de exemplo: 8 armadilhas tratadas, 11 testes passando", "Protótipo");
const casos = [
  ["ALTA", "JAT-02 · Grade 2", "R$ 1.389,00 quebra a escada; sugestão R$ 13.890,00"],
  ["MÉDIA", "IPE-01 · Couro", "“sob consulta”: pedir cotação"],
  ["MÉDIA", "ARD-160 · Laca colorida", "“sob consulta”: pedir cotação"],
  ["MÉDIA", "JUC-01 · 5 variações", "página escaneada: conferir nome e valores"],
  ["MÉDIA", "JUC-01 · Grade 4", "célula vazia no scan: confirmar “—”"],
  ["MÉDIA", "CAL-01 · 2 acabamentos", "página escaneada: conferir nome e valores"],
];
txt(s, "Fila de revisão gerada", { x: M, y: 1.95, w: 6, h: 0.4, fontSize: 16, bold: true, color: C.text1 });
casos.forEach(([p, c, d], i) => {
  const y = 2.45 + i * 0.68;
  caixa(s, M, y, 7.2, 0.58, i === 0 ? "FBE1DE" : C.background2);
  txt(s, p, { x: M + 0.2, y, w: 0.9, h: 0.58, fontSize: 11, bold: true, color: i === 0 ? C.accent1 : C.text2, valign: "middle" });
  txt(s, c, { x: M + 1.1, y, w: 2.4, h: 0.58, fontSize: 13, bold: true, color: C.text1, valign: "middle" });
  txt(s, d, { x: M + 3.5, y, w: 3.6, h: 0.58, fontSize: 12, color: C.text2, valign: "middle" });
});
const nums = [["24/24", "códigos do PDF extraídos"], ["3/3", "erratas aplicadas"], ["~US$ 0,30", "custo estimado de IA por tabela de 5 páginas"]];
nums.forEach(([n, d], i) => {
  const y = 1.95 + i * 1.55;
  txt(s, n, { x: 8.4, y, w: 4.3, h: 0.8, fontSize: 40, color: i === 2 ? C.accent1 : C.text1, fontFace: "Arial" });
  txt(s, d, { x: 8.4, y: y + 0.82, w: 4.3, h: 0.5, fontSize: 14, color: C.text2 });
});
s.addNotes("Resultados (1,5 min). Seis casos, um bloqueante. Os outros cinco são o que eu quero que uma pessoa olhe: preço " +
  "sob consulta e a página escaneada. Sem a IA, o OCR local já lê os valores certos, mas perde acentos, então mando " +
  "conferir. Com a IA ligada, as duas leituras concordam e esses casos caem. O custo de IA é estimado em centavos de dólar por tabela.");

// ================================================================ 12. próximos passos
pres.addSection({ title: "Fechamento" });
s = conteudo("PRÓXIMOS PASSOS", "Um piloto de 90 dias, medido contra a linha de base", "Fechamento");
const fases = [
  ["Dias 1–15", "Discovery", ["Shadowing e entrevistas", "Linha de base de tempo e erro", "1 PDF de cada fornecedor"]],
  ["Dias 15–45", "Piloto paralelo", ["3 fornecedores de maior volume", "Máquina e pessoa em paralelo", "Comparar erro a erro"]],
  ["Dias 45–90", "Produção assistida", ["Importação direta no ERP / VTEX", "Comparar com a tabela anterior", "Caixa de e-mail lida automaticamente"]],
];
fases.forEach(([quando, t, itens], i) => {
  const x = M + i * 4.1;
  txt(s, quando, { x, y: 1.95, w: 3.8, h: 0.35, fontSize: 12, bold: true, color: C.accent1, charSpacing: 1 });
  s.addShape(pres.shapes.LINE, { x, y: 2.4, w: 3.85, h: 0, line: { color: HEX.dk1, width: 2 } });
  quadro(s, x, 2.25, 0.3, "", C.text1);
  txt(s, t, { x, y: 2.7, w: 3.8, h: 0.5, fontSize: 20, bold: true, color: C.text1 });
  txt(s, itens.map((it, j) => ({ text: it, options: { bullet: true, breakLine: j < itens.length - 1 } })), {
    x, y: 3.3, w: 3.7, h: 1.6, fontSize: 15, color: C.text2, paraSpaceAfter: 6 });
});
caixa(s, M, 5.2, W - 2 * M, 1.45, C.text1);
txt(s, "Critérios de sucesso do piloto (a confirmar com a linha de base)", { x: M + 0.35, y: 5.35, w: 11, h: 0.4,
  fontSize: 15, bold: true, color: C.background1 });
txt(s, "zero erro de preço chegando ao cadastro  ·  pelo menos 80% das linhas sem toque humano  ·  tempo por tabela reduzido a uma fração do atual",
  { x: M + 0.35, y: 5.8, w: W - 2 * M - 0.7, h: 0.7, fontSize: 15, color: C.accent4 });
s.addNotes("Próximos passos (1,5 min). Eu não colocaria isso direto em produção. Primeiro a linha de base; depois um piloto em " +
  "paralelo com os três fornecedores de maior volume, com a máquina e a pessoa fazendo o mesmo trabalho, para comparar " +
  "erro a erro. Só então integração com ERP e VTEX. As metas finais saem da linha de base, não de um número inventado agora.");

// ================================================================ 13. encerramento
s = pres.addSlide({ masterName: "CAPA", sectionTitle: "Fechamento" });
txt(s, "ENTREGÁVEIS", { x: M, y: 0.7, w: 6, h: 0.35, fontSize: 11, bold: true, color: C.accent3, charSpacing: 3 });
const ent = [
  ["Planilha", "tabela_precos_oficina_modelo_moveis_n27.xlsx"],
  ["Código", "repositório no GitHub com README, testes e a tela"],
  ["Apresentação", "este material"],
];
ent.forEach(([t, d], i) => {
  const y = 1.3 + i * 0.85;
  quadro(s, M, y, 0.42, String(i + 1), C.background1, C.text1, 12);
  txt(s, t, { x: M + 0.65, y: y - 0.02, w: 3, h: 0.45, fontSize: 18, bold: true, color: C.background1, valign: "middle" });
  txt(s, d, { x: M + 3.0, y: y - 0.02, w: 6.5, h: 0.45, fontSize: 15, color: C.accent4, valign: "middle" });
});
txt(s, "FERRAMENTAS", { x: M, y: 4.05, w: 6, h: 0.35, fontSize: 11, bold: true, color: C.accent3, charSpacing: 3 });
txt(s, "Python · pdfplumber · PyMuPDF · RapidOCR (OCR local) · Claude API com saída em JSON Schema · openpyxl · Streamlit · pytest · Claude Code",
  { x: M, y: 4.5, w: 11.5, h: 0.8, fontSize: 15, color: C.background1 });
txt(s, "Obrigado.", { x: M, y: 5.6, w: 8, h: 1.0, fontSize: 44, color: C.background1, fontFace: "Arial" });
s.addNotes("Encerramento (30 s). Recapitulo os entregáveis e as ferramentas e abro para perguntas. Se perguntarem por que " +
  "não usei só IA: porque o processo é de preço, e eu preciso que todo número que entra no sistema tenha uma razão auditável.");

(async () => {
  await pres.writeFile({ fileName: OUT });
  try {
    const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");
    await applyTheme(OUT, THEME);
  } catch (e) {
    console.warn("Tema não aplicado (" + e.message + ")");
  }
  console.log("ok:", OUT);
})();
