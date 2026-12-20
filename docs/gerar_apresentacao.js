// Gera docs/Apresentacao_Case_Novo_Ambiente.pptx (20 min, com notas do apresentador).
// Rodar:  node docs/gerar_apresentacao.js   e depois   python docs/animar_apresentacao.py
// (precisa de: npm install pptxgenjs). URL da plataforma: variável de ambiente URL_APP.
const path = require("path");
const pptxgen = require("pptxgenjs");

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
const W = 13.333, M = 0.6;

// ---------------------------------------------------------------- layouts
pres.defineSlideMaster({ title: "ESCURO", background: { color: HEX.dk1 }, objects: [] });
pres.defineSlideMaster({
  title: "CONTEUDO",
  background: { color: HEX.lt1 },
  objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.42, w: 9, h: 0.3, fontSize: 10, bold: true,
        color: C.accent1, charSpacing: 3, margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.74, w: W - 2 * M, h: 0.95, fontSize: 28,
        color: C.text1, valign: "top", align: "left", margin: 0, fontFace: "Arial" }, text: "" } },
    { text: { text: "Case · Analista de IA e Automação de Processos · Novo Ambiente", options: { x: M, y: 7.05, w: 8, h: 0.25,
        fontSize: 9, color: C.accent3, margin: 0 } } },
  ],
  slideNumber: { x: W - M - 0.5, y: 7.05, w: 0.5, h: 0.25, fontSize: 9, color: C.accent3, align: "right" },
});

// ---------------------------------------------------------------- helpers
// objectName "aN ..." = entra no grupo de animação N (ver animar_apresentacao.py); "!!marca" = Morph entre slides
function txt(s, t, o) { s.addText(t, Object.assign({ isTextBox: true, margin: 0, valign: "top" }, o)); }
function ret(s, x, y, w, h, cor, nome, extra = {}) {
  s.addShape(pres.shapes.RECTANGLE, Object.assign({ x, y, w, h, fill: { color: cor }, line: { color: cor, width: 0 }, objectName: nome }, extra));
}
function marca(s, x, y, t, escuro = false) {
  // o símbolo da plataforma: quadrado com o canto vermelho; mesmo nome em todo slide para o Morph deslizar
  ret(s, x, y, t, t, escuro ? HEX.lt1 : HEX.dk1, "!!marca");
  ret(s, x + t * 0.62, y + t * 0.62, t * 0.38, t * 0.38, HEX.accent1, "!!marca-canto");
}
function num(s, x, y, n, nome, cor = HEX.dk1, t = 0.42) {
  ret(s, x, y, t, t, cor, nome);
  txt(s, String(n), { x, y, w: t, h: t, fontSize: 12, bold: true, color: C.background1, align: "center", valign: "middle", objectName: nome, fontFace: "Arial" });
}
function imagem(s, arquivo, x, y, w, h, nome, alt, sombra = true) {
  if (sombra) ret(s, x, y, w, h, HEX.lt1, nome + " moldura", { line: { color: HEX.accent4, width: 0.75 },
    shadow: { type: "outer", blur: 14, offset: 4, angle: 90, color: "000000", opacity: 0.18 } });
  s.addImage({ path: arquivo, x, y, w, h, objectName: nome, altText: alt });
}
function conteudo(kicker, titulo, secao) {
  const s = pres.addSlide({ masterName: "CONTEUDO", sectionTitle: secao });
  s.addText(kicker, { placeholder: "kicker" });
  s.addText(titulo, { placeholder: "title" });
  return s;
}
function seta(s, x1, y1, x2, y2, cor, nome) {
  s.addShape(pres.shapes.LINE, { x: x1, y: Math.min(y1, y2), w: x2 - x1, h: Math.abs(y2 - y1), flipV: y2 < y1, objectName: nome,
    line: { color: cor, width: 1.5, endArrowType: "triangle" } });
}

// ================================================================ 1. capa
pres.addSection({ title: "Abertura" });
let s = pres.addSlide({ masterName: "ESCURO", sectionTitle: "Abertura" });
marca(s, M, 0.7, 0.32, true);
txt(s, "CASE PRÁTICO · ANALISTA DE IA E AUTOMAÇÃO DE PROCESSOS", { x: M + 0.5, y: 0.74, w: 8, h: 0.3, fontSize: 10.5, bold: true, color: C.accent3, charSpacing: 3 });
txt(s, "Da tabela em PDF\nao preço no sistema", { x: M, y: 2.0, w: 6.4, h: 2.3, fontSize: 46, color: C.background1, fontFace: "Arial", objectName: "a1 titulo" });
txt(s, "A IA lê, as regras conferem, a pessoa decide só as exceções.", { x: M, y: 4.45, w: 6.2, h: 0.9, fontSize: 19, color: C.accent4, italic: true, objectName: "a2 frase" });
txt(s, "Felipe  ·  Novo Ambiente  ·  dezembro de 2026", { x: M, y: 6.55, w: 6, h: 0.35, fontSize: 12, color: C.accent3 });
imagem(s, IMG("04_caso_jat02.png"), 7.2, 1.45, 5.55, 5.55 * 900 / 1440, "a3 tela", "Tela de conferência da plataforma", false);
s.addNotes("Abertura (30 s). O e-mail pediu três coisas: como eu faria o discovery, o desenho da solução mostrando onde entra a IA " +
  "e onde entra a conferência humana, e um protótipo que lê o PDF e gera a planilha. Vou mostrar as três, e o protótipo está " +
  "publicado: dá para testar pelo link no fim. A ideia cabe numa frase: a IA lê, as regras conferem, a pessoa decide só as exceções.");

// ================================================================ 2. hoje x protótipo
s = conteudo("RESUMO", "De 104 linhas digitadas à mão para 6 casos decididos", "Abertura");
marca(s, W - M - 0.32, 0.42, 0.32);
txt(s, "HOJE", { x: M, y: 1.85, w: 2, h: 0.3, fontSize: 10, bold: true, color: C.accent3, charSpacing: 3 });
const hoje = ["Recebe o PDF", "Lê e interpreta", "Digita linha a linha", "Confere no olho", "Cadastra no ERP e na VTEX"];
hoje.forEach((t, i) => {
  const x = M + i * 2.46;
  ret(s, x, 2.2, 2.25, 0.62, HEX.lt2, `a1 hoje ${i}`);
  txt(s, t, { x: x + 0.15, y: 2.2, w: 2.0, h: 0.62, fontSize: 13, color: C.text1, valign: "middle", objectName: `a1 hoje t${i}` });
  if (i < 4) seta(s, x + 2.27, 2.51, x + 2.44, 2.51, HEX.accent3, `a1 hoje s${i}`);
});
txt(s, "COM O PROTÓTIPO (PDF DO CASE)", { x: M, y: 3.25, w: 6, h: 0.3, fontSize: 10, bold: true, color: C.accent1, charSpacing: 3 });
const stats = [
  ["104", "linhas produto × variação lidas em segundos, de 24 códigos e 5 páginas", HEX.dk1],
  ["90%", "aprovadas pelas regras, sem toque humano", HEX.dk1],
  ["6", "casos para a pessoa, com o motivo, a sugestão e o PDF marcado", HEX.dk1],
  ["0", "preços alterados pela máquina sem uma regra ou decisão registrada", HEX.accent1],
];
stats.forEach(([n, d, cor], i) => {
  const x = M + i * 3.07;
  ret(s, x, 3.65, 2.85, 2.55, HEX.lt2, `a${i + 2} stat ${i}`);
  txt(s, n, { x: x + 0.3, y: 3.85, w: 2.4, h: 1.05, fontSize: 56, color: cor, fontFace: "Arial", objectName: `a${i + 2} stat n${i}` });
  txt(s, d, { x: x + 0.3, y: 4.95, w: 2.3, h: 1.1, fontSize: 14, color: C.text2, objectName: `a${i + 2} stat d${i}` });
});
txt(s, "Discovery para medir antes de automatizar · IA só onde a variedade de layouts exige · regras auditáveis · pessoa nas exceções",
  { x: M, y: 6.45, w: W - 2 * M, h: 0.4, fontSize: 13, color: C.text2, italic: true });
s.addNotes("Resumo (2 min). Em cima, o processo de hoje: alguém recebe o PDF, interpreta grades, erratas e promoções, digita linha " +
  "a linha, confere no olho e cadastra. O preço da tabela é custo: vira markup e preço de venda na loja e no e-commerce, então " +
  "o risco maior não é o tempo, é o erro silencioso. Embaixo, o protótipo com o PDF do case: 104 linhas, 90% aprovadas pelas " +
  "regras, 6 casos para uma pessoa. O número que eu mais gosto é o zero: nenhum preço muda sem uma regra explícita ou uma " +
  "decisão de alguém, registrada.");

// ================================================================ 3. quem entrevistar
pres.addSection({ title: "Discovery" });
s = conteudo("01 · DISCOVERY", "Quem eu entrevistaria, e o que quero ouvir de cada um", "Discovery");
marca(s, W - M - 0.32, 0.42, 0.32);
const pessoas = [
  ["Quem digita hoje", "Acompanho 2 ou 3 tabelas ao vivo (shadowing): onde trava, o que consulta, o que já deu errado."],
  ["Comprador / gestor de compras", "Quantos fornecedores e tabelas por mês, quem manda errata, o que é negociado fora da tabela."],
  ["Precificação / comercial", "Como o custo vira preço de venda e qual erro custa mais caro."],
  ["Cadastro ERP / VTEX", "Formato de importação, código interno × do fornecedor, como variação vira SKU."],
  ["Vendedor de loja", "Quando o preço errado aparece na venda e quanto tempo leva para corrigir."],
  ["Financeiro / fiscal", "IPI, frete, prazo e desconto: o que precisa sair da tabela junto com o preço."],
];
pessoas.forEach(([t, d], i) => {
  const col = i % 3, lin = Math.floor(i / 3);
  const x = M + col * 4.1, y = 1.95 + lin * 2.45;
  ret(s, x, y, 3.85, 2.2, HEX.lt2, `a${i + 1} p${i}`);
  num(s, x + 0.3, y + 0.3, i + 1, `a${i + 1} p${i} n`, i === 0 ? HEX.accent1 : HEX.dk1);
  txt(s, t, { x: x + 0.9, y: y + 0.3, w: 2.8, h: 0.45, fontSize: 16, bold: true, color: C.text1, valign: "middle", objectName: `a${i + 1} p${i} t` });
  txt(s, d, { x: x + 0.3, y: y + 0.95, w: 3.3, h: 1.15, fontSize: 14, color: C.text2, objectName: `a${i + 1} p${i} d` });
});
s.addNotes("Quem entrevistar (2 min). Começo pela pessoa que digita, sentado ao lado, vendo o processo real: o que as pessoas " +
  "contam e o que fazem costuma ser diferente. Depois quem decide com o preço (compras e precificação) e quem recebe o " +
  "resultado (cadastro e loja). O financeiro entra porque a tabela não traz só preço: traz IPI, frete e condições.");

// ================================================================ 4. o que medir
s = conteudo("01 · DISCOVERY", "O que medir antes de automatizar: a linha de base", "Discovery");
marca(s, W - M - 0.32, 0.42, 0.32);
const linhasMet = [
  ["Volume", "Tabelas por mês, fornecedores ativos, itens por tabela, % PDF digital × escaneado × Excel"],
  ["Tempo", "Minutos por tabela (ler, digitar, conferir) e prazo entre receber e o preço estar no sistema"],
  ["Qualidade", "Erros por 100 linhas, erros achados só depois do cadastro e o custo de cada um"],
  ["Complexidade", "Frequência de erratas, promoções com data, “sob consulta”, variações compostas"],
  ["Retrabalho", "Quantas vezes uma tabela volta e quantas perguntas vão ao fornecedor"],
];
const cel = (t, cab, b) => ({ text: t, options: { bold: b, color: cab ? HEX.lt1 : HEX.dk1, fill: { color: cab ? HEX.dk1 : b ? HEX.lt2 : HEX.lt1 } } });
s.addTable([[cel("Dimensão", 1, 1), cel("Métrica", 1, 0)], ...linhasMet.map(([a, b]) => [cel(a, 0, 1), cel(b, 0, 0)])], {
  x: M, y: 1.95, w: 7.9, colW: [1.75, 6.15], fontSize: 14, fontFace: "Calibri", rowH: 0.7, valign: "middle",
  border: { type: "solid", pt: 0.75, color: HEX.accent4 }, margin: 0.1, objectName: "a1 tabela",
});
ret(s, 9.0, 1.95, 3.73, 4.85, HEX.dk1, "a2 coleta");
txt(s, "Como coletar em 2 semanas", { x: 9.3, y: 2.2, w: 3.2, h: 0.4, fontSize: 16, bold: true, color: C.background1, objectName: "a2 coleta t" });
txt(s, [
  { text: "Registro simples por tabela: fornecedor, início, fim, erros", options: { bullet: true, breakLine: true } },
  { text: "Reconferir uma amostra de 20 tabelas já cadastradas", options: { bullet: true, breakLine: true } },
  { text: "Juntar 1 PDF de cada fornecedor para mapear layouts", options: { bullet: true } },
], { x: 9.3, y: 2.75, w: 3.2, h: 2.4, fontSize: 14, color: C.accent4, paraSpaceAfter: 8, objectName: "a2 coleta l" });
txt(s, "Sem linha de base, não dá para provar o ganho do piloto.", { x: 9.3, y: 5.65, w: 3.2, h: 0.9, fontSize: 14, italic: true, color: C.background1, objectName: "a3 coleta f" });
s.addNotes("O que medir (2 min). Cinco dimensões. A mais importante é qualidade: erros por 100 linhas e, principalmente, os que só " +
  "aparecem depois do cadastro, porque esses custam dinheiro. A coleta é barata: duas semanas de registro e uma amostra " +
  "reconferida. Esses números viram a meta do piloto.");

// ================================================================ 5. o PDF mostra os riscos
s = conteudo("01 · DISCOVERY", "O próprio PDF do case mostra onde uma automação ingênua erraria", "Discovery");
marca(s, W - M - 0.32, 0.42, 0.32);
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
  const png = require("fs").readFileSync(IMG(arq)), pw = png.readUInt32BE(16), ph = png.readUInt32BE(20);
  let w = cw - 0.2, h = (w * ph) / pw;
  if (h > ch - 0.2) { h = ch - 0.2; w = (h * pw) / ph; }
  s.addImage({ path: IMG(arq), x: x + (cw - w) / 2, y: y + (ch - h) / 2, w, h, objectName: `a${i + 1} r${i} img`, altText: t });
  txt(s, t, { x, y: y + ch + 0.12, w: cw, h: 0.35, fontSize: 15, bold: true, color: i === 0 ? C.accent1 : C.text1, objectName: `a${i + 1} r${i} t` });
  txt(s, d, { x, y: y + ch + 0.47, w: cw, h: 0.4, fontSize: 13, color: C.text2, objectName: `a${i + 1} r${i} d` });
});
s.addNotes("O que o PDF ensina (2 min). Tratei o PDF como parte do discovery. Ele tem pelo menos oito armadilhas, e cada uma é " +
  "um tipo de erro que acontece com tabela real. Uma extração ingênua cadastraria R$ 1.389, ignoraria a errata que está no fim " +
  "do documento e trataria “sob consulta” como vazio. Fora essas seis, ainda tem o traço em Grade 4, a variação composta " +
  "(madeira × tecido) e um item que sai de linha. Cada uma virou uma regra e um teste automatizado no protótipo.");

// ================================================================ 6. fluxo
pres.addSection({ title: "Solução" });
s = conteudo("02 · DESENHO DA SOLUÇÃO", "A máquina lê e confere; a pessoa só entra nas exceções", "Solução");
marca(s, W - M - 0.32, 0.42, 0.32);
txt(s, "MÁQUINA", { x: M, y: 1.95, w: 1.5, h: 0.3, fontSize: 10, bold: true, color: C.accent3, charSpacing: 3 });
txt(s, "PESSOA", { x: M, y: 5.05, w: 1.5, h: 0.3, fontSize: 10, bold: true, color: C.accent1, charSpacing: 3 });
s.addShape(pres.shapes.LINE, { x: M, y: 4.85, w: W - 2 * M, h: 0, line: { color: HEX.accent4, width: 1, dashType: "dash" } });
const nos = [
  ["PDF do fornecedor", "e-mail ou upload", HEX.lt2, C.text1],
  ["Leitura", "texto do PDF + OCR local na página escaneada", HEX.lt2, C.text1],
  ["IA (Claude)", "lê qualquer layout e devolve JSON num formato fixo", HEX.accent1, C.background1],
  ["Regras", "errata, escada de grades, faixa, duplicados, completude", HEX.dk1, C.background1],
  ["Planilha / ERP", "o que foi aprovado segue direto", HEX.lt2, C.text1],
];
nos.forEach(([t, d, f, ct], i) => {
  const x = M + i * 2.42;
  ret(s, x, 2.35, 2.2, 1.95, f, `a${i + 1} no${i}`);
  txt(s, t, { x: x + 0.2, y: 2.5, w: 1.85, h: 0.45, fontSize: 16, bold: true, color: ct, objectName: `a${i + 1} no${i} t` });
  txt(s, d, { x: x + 0.2, y: 3.0, w: 1.85, h: 1.15, fontSize: 13, color: ct, objectName: `a${i + 1} no${i} d` });
  if (i < 4) seta(s, x + 2.2, 3.32, x + 2.42, 3.32, HEX.dk1, `a${i + 2} no${i} s`);
});
ret(s, 7.86, 5.1, 4.6, 1.6, HEX.lt2, "a6 fila");
num(s, 8.06, 5.3, "!", "a6 fila n", HEX.accent1);
txt(s, "Fila de revisão", { x: 8.66, y: 5.3, w: 3.6, h: 0.42, fontSize: 16, bold: true, color: C.text1, valign: "middle", objectName: "a6 fila t" });
txt(s, "motivo + sugestão + trecho do PDF marcado; decisão registrada com quem e quando", { x: 8.06, y: 5.85, w: 4.2, h: 0.75, fontSize: 13, color: C.text2, objectName: "a6 fila d" });
seta(s, 9.2, 4.3, 9.2, 5.08, HEX.accent1, "a6 seta desce");
seta(s, 11.4, 5.08, 11.4, 4.32, HEX.dk1, "a7 seta sobe");
txt(s, "Dupla leitura: onde IA e regras concordam, a confiança sobe; onde discordam, vira caso na fila.",
  { x: M, y: 5.4, w: 6.7, h: 0.9, fontSize: 15, italic: true, color: C.text2, objectName: "a7 dupla" });
s.addNotes("Desenho (2,5 min). Em cima a máquina, embaixo a pessoa. A IA entra num ponto só: ler o documento, porque é ali que " +
  "a variedade de layouts derruba qualquer regra fixa. Ela devolve um JSON num formato fixo e não corrige nada. Quem confere são " +
  "regras explícitas e auditáveis. O que as regras não aprovam vai para a fila da pessoa, com motivo e o trecho do PDF. Quando " +
  "tenho as duas leituras, comparo: concordância aumenta a confiança, divergência vira caso. Sem chave de API o protótipo " +
  "roda só com regras e OCR, de graça.");

// ================================================================ 7. IA x regras x pessoa
s = conteudo("02 · DESENHO DA SOLUÇÃO", "Onde entra a IA, onde entram as regras e onde entra a pessoa", "Solução");
marca(s, W - M - 0.32, 0.42, 0.32);
const colunas = [
  ["IA", HEX.accent1, ["Ler tabelas de qualquer layout", "Ler página escaneada", "Repetir o nome do produto nas linhas", "Separar errata, promoção e “sob consulta”"]],
  ["Regras", HEX.dk1, ["Aplicar errata e guardar o valor original", "Checar a escada Grade 1 → Couro", "Garantir que todo código do PDF virou linha", "Recusar zero, duplicado e preço fora da faixa"]],
  ["Pessoa", HEX.dk2, ["Decidir os casos Alta (bloqueiam o cadastro)", "Conferir OCR e “sob consulta”", "Falar com o fornecedor quando precisa", "Aprovar o fornecedor novo na 1ª vez"]],
];
colunas.forEach(([t, cor, itens], i) => {
  const x = M + i * 4.1;
  ret(s, x, 1.95, 3.85, 0.7, cor, `a${i + 1} col${i}`);
  txt(s, t, { x: x + 0.3, y: 1.95, w: 3.3, h: 0.7, fontSize: 20, bold: true, color: C.background1, valign: "middle", objectName: `a${i + 1} col${i} t` });
  ret(s, x, 2.65, 3.85, 3.05, HEX.lt2, `a${i + 1} col${i} f`);
  txt(s, itens.map((it, j) => ({ text: it, options: { bullet: true, breakLine: j < itens.length - 1 } })), {
    x: x + 0.3, y: 2.9, w: 3.35, h: 2.7, fontSize: 15, color: C.text1, paraSpaceAfter: 8, objectName: `a${i + 1} col${i} l` });
});
txt(s, [
  { text: "Regra de ouro: ", options: { bold: true, color: HEX.accent1 } },
  { text: "a IA copia o que está impresso e nunca “conserta” um preço. Se ela errar, o erro aparece na fila em vez de entrar no sistema.", options: { color: HEX.dk1 } },
], { x: M, y: 6.0, w: W - 2 * M, h: 0.75, fontSize: 16, objectName: "a4 regra" });
s.addNotes("IA, regras e pessoa (2 min). A IA faz o que regra fixa não faz bem: entender layout novo e imagem. As regras fazem o " +
  "que precisa ser auditável e repetível. A pessoa fica com o julgamento: o que bloqueia e o que exige falar com o fornecedor. " +
  "A regra de ouro é o que dá segurança para escalar para dezenas de fornecedores.");

// ================================================================ 8. demo em vídeo
pres.addSection({ title: "Protótipo" });
s = conteudo("03 · PROTÓTIPO", "Do PDF à fila zerada em menos de um minuto", "Protótipo");
marca(s, W - M - 0.32, 0.42, 0.32);
const vw = 8.7, vh = vw * 900 / 1440;
ret(s, M, 1.85, vw, vh, HEX.lt1, "video moldura", { line: { color: HEX.accent4, width: 0.75 },
  shadow: { type: "outer", blur: 14, offset: 4, angle: 90, color: "000000", opacity: 0.18 } });
s.addMedia({ type: "video", path: path.join(D, "demo_plataforma.mp4"), cover: "data:image/png;base64," + require("fs").readFileSync(IMG("02_leitura.png")).toString("base64"), x: M, y: 1.85, w: vw, h: vh, objectName: "video demo" });
const passos = [
  ["Sobe o PDF", "as páginas são lidas; a escaneada passa por OCR"],
  ["Vê os números", "linhas, % automático, casos, correções"],
  ["Decide caso a caso", "com o trecho do PDF marcado; atalhos de teclado"],
  ["Baixa a planilha", "com cada decisão registrada no log"],
];
passos.forEach(([t, d], i) => {
  const y = 1.95 + i * 1.3;
  num(s, 9.75, y, i + 1, `a${i + 1} passo${i} n`);
  txt(s, t, { x: 10.35, y: y - 0.02, w: 2.4, h: 0.4, fontSize: 16, bold: true, color: C.text1, objectName: `a${i + 1} passo${i} t` });
  txt(s, d, { x: 10.35, y: y + 0.4, w: 2.4, h: 0.75, fontSize: 13, color: C.text2, objectName: `a${i + 1} passo${i} d` });
});
s.addNotes("Demo (3 min). Se a internet ajudar, faço ao vivo no link publicado; se não, este vídeo mostra o mesmo fluxo com o " +
  "PDF do case: a leitura página a página, a página escaneada indo para o OCR, os números, e a fila. Corrijo o JAT-02 com a " +
  "sugestão, peço cotação ao fornecedor nos dois “sob consulta” e aprovo os três casos de OCR. A fila zera e a planilha sai " +
  "com as decisões.");

// ================================================================ 9. a fila
s = conteudo("03 · PROTÓTIPO", "A tela do conferente mostra o problema no lugar exato do PDF", "Protótipo");
marca(s, W - M - 0.32, 0.42, 0.32);
const fx = M, fy = 1.8, fw = 8.7, fh = fw * 900 / 1440, k = fw / 1440;
imagem(s, IMG("04_caso_jat02.png"), fx, fy, fw, fh, "a1 tela fila", "Fila de revisão com o caso JAT-02");
const pontos = [
  [218, 120, "A fila", "6 casos agrupados por problema, o bloqueante primeiro"],
  [820, 178, "O motivo e a sugestão", "“quebra a ordem das grades; provável 13.890,00”"],
  [760, 540, "O PDF marcado na célula", "zoom automático no valor lido; dá para arrastar"],
  [1255, 470, "Os valores da linha", "a barra vermelha quebra a escada; o tracejado é a sugestão"],
  [405, 832, "A decisão", "aprovar, corrigir, pedir ao fornecedor ou excluir; teclas A, C, F, X"],
];
pontos.forEach(([px, py, t, d], i) => {
  num(s, fx + px * k - 0.17, fy + py * k - 0.17, i + 1, `a${i + 2} ponto${i}`, HEX.accent1, 0.34);
  const y = 1.85 + i * 1.02;
  num(s, 9.75, y, i + 1, `a${i + 2} leg${i} n`, HEX.accent1, 0.34);
  txt(s, t, { x: 10.25, y: y - 0.04, w: 2.5, h: 0.38, fontSize: 15, bold: true, color: C.text1, objectName: `a${i + 2} leg${i} t` });
  txt(s, d, { x: 10.25, y: y + 0.32, w: 2.5, h: 0.62, fontSize: 12, color: C.text2, objectName: `a${i + 2} leg${i} d` });
});
s.addNotes("A fila (2 min). Esta é a tela que substitui a conferência linha a linha. À esquerda os casos, o bloqueante primeiro. " +
  "No caso aberto: o motivo em português, a sugestão, e o PDF original com zoom direto na célula. Ao lado, os cinco valores da " +
  "linha: dá para ver na hora que o 1.389 quebra a escada. A decisão é um clique ou uma tecla, e fica registrada com o nome de " +
  "quem decidiu.");

// ================================================================ 10. documento + planilha + números
s = conteudo("03 · PROTÓTIPO", "Cada preço da planilha aponta para o lugar de onde saiu no PDF", "Protótipo");
marca(s, W - M - 0.32, 0.42, 0.32);
const iw = 5.5, ih = iw * 900 / 1440, x2 = W - M - iw;
imagem(s, IMG("09_documento.png"), M, 1.8, iw, ih, "a1 doc", "Documento com as caixas do que foi lido");
imagem(s, IMG("11_planilha.png"), x2, 1.8, iw, ih, "a2 planilha", "Planilha com prévia do trecho do PDF");
txt(s, "Documento em “raio-x”: cada caixa é um preço lido; a cor diz se foi aprovado, se precisa revisar ou se você já decidiu.",
  { x: M, y: 1.8 + ih + 0.12, w: iw, h: 0.55, fontSize: 12.5, color: C.text2, objectName: "a1 doc leg" });
txt(s, "Planilha com filtros (revisar, sob consulta, errata, promoção, OCR); ao passar o mouse, aparece o trecho do PDF.",
  { x: x2, y: 1.8 + ih + 0.12, w: iw, h: 0.55, fontSize: 12.5, color: C.text2, objectName: "a2 planilha leg" });
const res = [["24/24", "códigos do PDF extraídos"], ["3/3", "erratas aplicadas, valor original guardado"], ["14", "testes automatizados"], ["~US$ 0,30", "custo estimado de IA por tabela"]];
res.forEach(([n, d], i) => {
  const x = M + i * 3.07;
  txt(s, n, { x, y: 6.05, w: 2.9, h: 0.45, fontSize: 24, color: i === 3 ? C.accent1 : C.text1, fontFace: "Arial", objectName: `a3 res${i} n` });
  txt(s, d, { x, y: 6.52, w: 2.9, h: 0.35, fontSize: 12, color: C.text2, objectName: `a3 res${i} d` });
});
s.addNotes("Documento e planilha (1,5 min). Duas formas de auditar. No documento, cada preço lido vira uma caixa por cima do PDF. " +
  "Na planilha, ao passar o mouse, aparece o trecho do PDF de onde o valor saiu. A planilha baixada tem cinco abas: preços, " +
  "revisão, resumo, condições e log. O custo de IA é estimativa, centavos de dólar por tabela; sem chave, roda só com regras.");

// ================================================================ 11. piloto
pres.addSection({ title: "Fechamento" });
s = conteudo("PRÓXIMOS PASSOS", "Um piloto de 90 dias, medido contra a linha de base", "Fechamento");
marca(s, W - M - 0.32, 0.42, 0.32);
const fases = [
  ["Dias 1–15", "Discovery", ["Shadowing e entrevistas", "Linha de base de tempo e erro", "1 PDF de cada fornecedor"]],
  ["Dias 15–45", "Piloto em paralelo", ["3 fornecedores de maior volume", "Máquina e pessoa fazendo o mesmo", "Comparar erro a erro"]],
  ["Dias 45–90", "Produção assistida", ["Importação direta no ERP / VTEX", "Comparar com a tabela anterior", "Caixa de e-mail lida sozinha"]],
];
fases.forEach(([quando, t, itens], i) => {
  const x = M + i * 4.1;
  txt(s, quando, { x, y: 1.95, w: 3.8, h: 0.35, fontSize: 12, bold: true, color: C.accent1, charSpacing: 1, objectName: `a${i + 1} fase${i} q` });
  ret(s, x, 2.4, 3.85, 0.04, HEX.dk1, `a${i + 1} fase${i} l`);
  ret(s, x, 2.27, 0.3, 0.3, HEX.dk1, `a${i + 1} fase${i} m`);
  txt(s, t, { x, y: 2.75, w: 3.8, h: 0.5, fontSize: 20, bold: true, color: C.text1, objectName: `a${i + 1} fase${i} t` });
  txt(s, itens.map((it, j) => ({ text: it, options: { bullet: true, breakLine: j < itens.length - 1 } })), {
    x, y: 3.35, w: 3.7, h: 1.6, fontSize: 15, color: C.text2, paraSpaceAfter: 6, objectName: `a${i + 1} fase${i} i` });
});
ret(s, M, 5.25, W - 2 * M, 1.45, HEX.dk1, "a4 crit");
txt(s, "Critérios de sucesso do piloto (a confirmar com a linha de base)", { x: M + 0.35, y: 5.4, w: 11, h: 0.4, fontSize: 15, bold: true, color: C.background1, objectName: "a4 crit t" });
txt(s, "zero erro de preço chegando ao cadastro  ·  pelo menos 80% das linhas sem toque humano  ·  tempo por tabela reduzido a uma fração do atual",
  { x: M + 0.35, y: 5.85, w: W - 2 * M - 0.7, h: 0.7, fontSize: 15, color: C.accent4, objectName: "a4 crit d" });
s.addNotes("Próximos passos (1,5 min). Eu não colocaria direto em produção. Primeiro a linha de base; depois um piloto em paralelo " +
  "com os três fornecedores de maior volume, máquina e pessoa fazendo o mesmo trabalho, comparando erro a erro. Só então a " +
  "integração com ERP e VTEX. As metas finais saem da linha de base, não de um número inventado agora.");

// ================================================================ 12. encerramento
s = pres.addSlide({ masterName: "ESCURO", sectionTitle: "Fechamento" });
marca(s, M, 0.7, 0.32, true);
txt(s, "TESTE VOCÊ MESMO", { x: M + 0.5, y: 0.74, w: 6, h: 0.3, fontSize: 10.5, bold: true, color: C.accent3, charSpacing: 3 });
txt(s, URL_APP || URL_GIT, { x: M, y: 1.45, w: 12, h: 0.8, fontSize: URL_APP ? 34 : 24, color: C.background1, fontFace: "Arial",
  hyperlink: { url: "https://" + (URL_APP || URL_GIT) }, objectName: "a1 link" });
txt(s, URL_APP ? `Código, testes e README: ${URL_GIT}` : "Código, testes, README e instruções para rodar localmente",
  { x: M, y: 2.3, w: 12, h: 0.4, fontSize: 15, color: C.accent4, objectName: "a1 git" });
const ent = [["Planilha", "tabela_precos_oficina_modelo_moveis_n27.xlsx"], ["Plataforma", "leitura, fila de revisão, documento e planilha"], ["Apresentação", "este material, com notas"]];
ent.forEach(([t, d], i) => {
  const y = 3.25 + i * 0.68;
  ret(s, M, y + 0.05, 0.3, 0.3, HEX.lt1, `a2 ent${i} m`);
  txt(s, t, { x: M + 0.55, y, w: 2.4, h: 0.4, fontSize: 17, bold: true, color: C.background1, valign: "middle", objectName: `a2 ent${i} t` });
  txt(s, d, { x: M + 3.0, y, w: 8, h: 0.4, fontSize: 15, color: C.accent4, valign: "middle", objectName: `a2 ent${i} d` });
});
txt(s, "Python · pdfplumber · RapidOCR (OCR local) · Claude API com saída em JSON Schema · regras próprias · openpyxl · FastAPI · HTML/JS com pdf.js · Vercel · pytest · Claude Code",
  { x: M, y: 5.45, w: 12, h: 0.65, fontSize: 13, color: C.accent3, objectName: "a3 ferramentas" });
txt(s, "Obrigado.", { x: M, y: 6.2, w: 8, h: 0.8, fontSize: 36, color: C.background1, fontFace: "Arial", objectName: "a3 obrigado" });
s.addNotes("Encerramento (30 s). O link fica aberto para testar com o PDF do case ou com outro PDF. Se perguntarem por que não " +
  "usei só IA: porque é um processo de preço, e cada número que entra no sistema precisa de uma razão auditável.");

(async () => {
  await pres.writeFile({ fileName: OUT });
  try {
    const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");
    await applyTheme(OUT, THEME);
  } catch (e) { console.warn("Tema não aplicado (" + e.message + ")"); }
  console.log("ok:", OUT);
})();
