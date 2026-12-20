// Conferência de tabelas de preço: front-end (sem build). O PDF é desenhado no navegador com pdf.js;
// a extração e a planilha vêm da API Python (/api/extrair e /api/planilha).
import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl = (v) => (v == null ? "—" : moeda.format(v));
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const ALTA = "Alta", MEDIA = "Média";
const ESCALA_IMG = 2.5;

const estado = {
  fonte: null,          // { tipo: "exemplo" } ou { tipo: "arquivo", arquivo: File }
  pdf: null,
  paginas: [],          // { numero, largura, altura, url, img, escaneada }
  dados: null,
  decisoes: {},         // casoId -> { decisao, valor, responsavel, nome_produto, quando }
  casoAtual: null,
  filtro: "todas",
  busca: "",
  inicioFila: 0,
  ia: false,
  segundos: 0,
  tour: false,
  ocupado: false,
};
const semMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ================================================================ navegação
function mostrarTela(id) {
  $$(".tela").forEach((t) => t.classList.toggle("ativa", t.id === id));
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}
function mostrarAba(nome) {
  $$(".aba").forEach((a) => a.classList.toggle("ativa", a.dataset.aba === nome));
  const mapa = { fila: "painelFila", documento: "painelDocumento", planilha: "painelPlanilha", condicoes: "painelCondicoes" };
  $$(".painel").forEach((p) => p.classList.toggle("ativo", p.id === mapa[nome]));
  if (nome === "documento") desenharDocumento();
  moverIndicador();
}
function moverIndicador() {
  const ativa = $(".aba.ativa"), ind = $("#abaIndicador");
  if (!ativa || !ind || !ativa.offsetWidth) return;
  ind.style.width = ativa.offsetWidth - 36 + "px";
  ind.style.transform = `translateX(${ativa.offsetLeft + 18}px)`;
}
addEventListener("resize", () => { moverIndicador(); posicionarTour(); });
function avisar(texto, erro = false) {
  const el = $("#aviso");
  el.textContent = texto;
  el.className = "aviso" + (erro ? " erro" : "");
  el.hidden = false;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => (el.hidden = true), erro ? 7000 : 3800);
}

// ================================================================ início
async function iniciar() {
  try {
    const r = await fetch("/api/status");
    const s = await r.json();
    estado.ia = !!s.ia;
  } catch { estado.ia = false; }
  const pilula = $("#statusIA");
  pilula.hidden = false;
  pilula.classList.toggle("ligada", estado.ia);
  pilula.textContent = estado.ia ? "IA ligada (Claude)" : "IA desligada nesta versão · regras + OCR";
  pilula.title = estado.ia ? "" : "Sem chave de API configurada: a leitura usa regras e OCR, sem custo. Com a chave, o Claude lê o PDF e as regras viram segunda opinião.";
  $("#seletorModo").hidden = !estado.ia;
  montarDemo();
}

// ---------------------------------------------------------------- demonstração animada da tela inicial
async function montarDemo() {
  try {
    const [buf, dados] = await Promise.all([fetch("exemplo.pdf").then((r) => r.arrayBuffer()), fetch("exemplo.json").then((r) => r.json())]);
    const doc = await pdfjsLib.getDocument({ data: buf }).promise;
    const pg = await doc.getPage(2);
    const vp = pg.getViewport({ scale: 1 });
    const c = await renderizarPagina(pg, 1.7);
    const box = $("#demoPagina");
    c.className = "demo-canvas";
    box.prepend(c);
    const p = { largura: vp.width, altura: vp.height };
    const its = dados.itens.filter((i) => i.pagina === 2 && i.caixa?.length);
    box.insertAdjacentHTML("beforeend", its.map((it) =>
      `<i class="demo-caixa${it.revisar ? " alta" : ""}" style="${posPct(it.caixa, p)}"></i>`).join(""));
    const culpa = its.find((i) => i.revisar);
    const alerta = $("#demoAlerta");
    if (culpa) {
      box.append(alerta);
      alerta.style.left = Math.min(56, (culpa.caixa[0] / p.largura) * 100 - 4) + "%";
      alerta.style.top = ((culpa.caixa[3] / p.altura) * 100 + 3) + "%";
    }
    $("#demoCartao").classList.add("pronto");
    cicloDemo();
  } catch { /* a tela inicial funciona sem a demonstração */ }
}
async function cicloDemo() {
  const card = $("#demoCartao"), cont = $("#demoCont");
  const caixas = $$(".demo-caixa", card);
  for (;;) {
    if (!$("#telaInicio").classList.contains("ativa") || document.hidden) { await esperar(700); continue; }
    card.classList.remove("alertando", "varrendo");
    caixas.forEach((c) => c.classList.remove("on"));
    cont.textContent = "0";
    void card.offsetWidth;
    const T = 3000;
    card.classList.add("varrendo");
    let n = 0;
    caixas.forEach((c) => setTimeout(() => { c.classList.add("on"); cont.textContent = ++n; }, (parseFloat(c.style.top) / 100) * T));
    await esperar(T + 250);
    card.classList.add("alertando");
    await esperar(4600);
  }
}
// leve inclinação 3D do cartão acompanhando o mouse
const demoArea = $(".demo");
demoArea.addEventListener("pointermove", (e) => {
  if (semMovimento()) return;
  const r = demoArea.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
  $("#demoCartao").style.transform = `perspective(1100px) rotateY(${x * 7}deg) rotateX(${-y * 6}deg)`;
});
demoArea.addEventListener("pointerleave", () => ($("#demoCartao").style.transform = ""));

document.addEventListener("click", (e) => {
  const alvo = e.target.closest("[data-acao]");
  if (alvo) {
    const acao = alvo.dataset.acao;
    if (acao === "inicio") { e.preventDefault(); fecharTour(false); $("#tourConvite").hidden = true; mostrarTela("telaInicio"); }
    if (acao === "exemplo") processar({ tipo: "exemplo" });
    if (acao === "baixar") baixarPlanilha();
    if (acao === "tour") iniciarTour();
    if (acao === "fechar-convite") fecharConvite();
  }
  const aba = e.target.closest(".aba");
  if (aba) mostrarAba(aba.dataset.aba);
});

$("#arquivo").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (f) receberArquivo(f);
  e.target.value = "";
});
const zona = $("#zonaSoltar");
["dragenter", "dragover"].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add("arrastando"); }));
["dragleave", "drop"].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.remove("arrastando"); }));
zona.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) receberArquivo(f); });
const telaSoltar = $("#soltarTela");
document.addEventListener("dragenter", (e) => {
  if ($("#telaInicio").classList.contains("ativa") && [...(e.dataTransfer?.types || [])].includes("Files")) telaSoltar.hidden = false;
});
telaSoltar.addEventListener("dragover", (e) => e.preventDefault());
telaSoltar.addEventListener("dragleave", (e) => { if (e.target === telaSoltar) telaSoltar.hidden = true; });
telaSoltar.addEventListener("drop", (e) => { e.preventDefault(); telaSoltar.hidden = true; const f = e.dataTransfer.files[0]; if (f) receberArquivo(f); });

function receberArquivo(f) {
  if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") return avisar("Envie um arquivo PDF.", true);
  if (f.size > 4 * 1024 * 1024) return avisar("O PDF passa de 4 MB, o limite da versão online.", true);
  processar({ tipo: "arquivo", arquivo: f });
}
const modoEscolhido = () => ($("input[name=modo]:checked") || {}).value || "auto";

// ================================================================ PDF no navegador
async function abrirPdf(fonte) {
  const dados = fonte.tipo === "exemplo"
    ? await (await fetch("exemplo.pdf")).arrayBuffer()
    : await fonte.arquivo.arrayBuffer();
  estado.pdf = await pdfjsLib.getDocument({ data: dados }).promise;
  estado.paginas = [];
  for (let n = 1; n <= estado.pdf.numPages; n++) {
    const pg = await estado.pdf.getPage(n);
    const vp = pg.getViewport({ scale: 1 });
    const texto = await pg.getTextContent();
    estado.paginas.push({ numero: n, largura: vp.width, altura: vp.height, escaneada: texto.items.length < 5, url: null, img: null });
  }
}
async function renderizar(n, escala) {
  return renderizarPagina(await estado.pdf.getPage(n), escala);
}
async function renderizarPagina(pg, escala) {
  const vp = pg.getViewport({ scale: escala });
  const c = document.createElement("canvas");
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
  return c;
}
async function imagemDaPagina(n) {
  const p = estado.paginas[n - 1];
  if (!p.url) {
    p.promessa ||= (async () => {
      const c = await renderizar(n, ESCALA_IMG);
      const blob = await new Promise((r) => c.toBlob(r, "image/png"));
      p.url = URL.createObjectURL(blob);
      p.img = new Image();
      p.img.src = p.url;
      await p.img.decode().catch(() => {});
    })();
    await p.promessa;
  }
  return p;
}

// ================================================================ processamento
const ETAPAS = [
  { id: "abrir", t: "Abrindo o PDF" },
  { id: "texto", t: "Lendo o texto das páginas digitais" },
  { id: "ocr", t: "OCR da página escaneada" },
  { id: "ia", t: "Leitura pela IA (Claude)" },
  { id: "regras", t: "Conferindo com as regras", s: "correções, escada de grades, faixa de preço, duplicados, completude" },
  { id: "fila", t: "Montando a fila de revisão" },
];
function etapa(id, classe, sub, tempo) {
  const li = $(`#etapas li[data-id="${id}"]`);
  if (!li) return;
  li.className = classe;
  if (sub != null) $("small", li).textContent = sub;
  if (tempo != null) $(".tempo", li).textContent = tempo;
}

let pular = false;
$("#pular").addEventListener("click", () => { pular = true; $("#pular").hidden = true; });
const pausa = (ms) => (pular ? Promise.resolve() : esperar(ms));

async function processar(fonte) {
  estado.fonte = fonte;
  estado.decisoes = {};
  estado.casoAtual = null;
  estado.dados = null;
  estado.paginas.forEach((p) => p.url && URL.revokeObjectURL(p.url));
  pular = semMovimento();
  $("#pular").hidden = pular;
  mostrarTela("telaProcesso");
  $("#processoArquivo").textContent = fonte.tipo === "exemplo" ? "Case_IA_Tabela_de_Precos_Exemplo.pdf" : fonte.arquivo.name;
  $("#etapas").innerHTML = ETAPAS.map((e) => `<li data-id="${e.id}"><i class="marcador"></i><div><strong>${e.t}</strong><small>${e.s || ""}</small></div><span class="tempo"></span></li>`).join("");
  $("#miniaturas").innerHTML = '<div class="mini esqueleto"></div>'.repeat(5);
  $("#palco").innerHTML = '<div class="palco-pagina esqueleto"></div>';
  $("#linhasVivas").innerHTML = "";
  $("#contLinhas").textContent = "0";
  const t0 = performance.now();

  // a chamada à API começa já; a animação acompanha enquanto ela roda
  const form = new FormData();
  if (fonte.tipo === "exemplo") form.append("exemplo", "true"); else form.append("arquivo", fonte.arquivo);
  form.append("modo", modoEscolhido());
  const chamada = fetch("/api/extrair", { method: "POST", body: form })
    .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || `Erro ${r.status}`); return r.json(); });
  chamada.catch(() => {});
  // no PDF do case, a animação usa o resultado gravado enquanto a API confirma
  const roteiro = fonte.tipo === "exemplo" ? fetch("exemplo.json").then((r) => r.json()).catch(() => null) : Promise.resolve(null);

  etapa("abrir", "ativa");
  try { await abrirPdf(fonte); } catch (e) { avisar("Não consegui abrir este PDF no navegador.", true); return mostrarTela("telaInicio"); }
  etapa("abrir", "feita", `${estado.paginas.length} páginas`, "");
  $("#miniaturas").innerHTML = "";
  const minis = [];
  for (const p of estado.paginas) {
    const div = document.createElement("div");
    div.className = "mini";
    div.innerHTML = `<span class="selo${p.escaneada ? " ocr" : ""}">${p.escaneada ? "OCR" : "Texto"} · ${p.numero}</span>`;
    $("#miniaturas").append(div);
    renderizar(p.numero, 0.3).then((c) => { c.style.width = "100%"; c.style.display = "block"; div.prepend(c); });
    minis.push(div);
  }
  estado.paginas.forEach((p) => imagemDaPagina(p.numero)); // páginas em alta, em segundo plano

  let dados = null;
  const obterDados = async () => {
    try { return await chamada; } catch (erro) {
      if (fonte.tipo === "exemplo") {
        avisar("A API não respondeu; mostrando o resultado gravado do mesmo PDF.");
        return (await roteiro) || (await (await fetch("exemplo.json")).json());
      }
      avisar("Não consegui ler este PDF: " + erro.message, true);
      return null;
    }
  };
  let anim = await roteiro;
  if (!anim) {
    // PDF enviado: a primeira página fica sendo varrida enquanto o servidor lê
    etapa("texto", "ativa", "o servidor está lendo o PDF");
    await mostrarNoPalco(estado.paginas[0], true);
    dados = await obterDados();
    if (!dados) return mostrarTela("telaInicio");
    anim = dados;
  }

  const digitais = estado.paginas.filter((p) => !p.escaneada).length;
  const esc = estado.paginas.filter((p) => p.escaneada);
  for (const [i, p] of estado.paginas.entries()) {
    if (p.escaneada) {
      if (!$('#etapas li[data-id="texto"]').classList.contains("feita")) etapa("texto", "feita", `${digitais} páginas com texto`);
      etapa("ocr", "ativa", `página ${esc.map((x) => x.numero).join(", ")}, endireitada e lida no servidor`);
    } else etapa("texto", "ativa", `página ${p.numero} de ${estado.paginas.length}`);
    minis.forEach((m) => m.classList.remove("atual"));
    minis[i].classList.add("lendo", "atual");
    await lerPagina(p, anim.itens.filter((it) => it.pagina === p.numero && it.caixa?.length));
    minis[i].classList.replace("lendo", "lida");
  }
  minis.forEach((m) => m.classList.remove("atual"));
  etapa("texto", "feita", `${digitais} páginas com texto`);
  if (esc.length) etapa("ocr", "feita"); else etapa("ocr", "pulada feita", "nenhuma página escaneada");
  const usaIA = estado.ia && modoEscolhido() !== "regras";
  if (usaIA) etapa("ia", "ativa", "o Claude lê o PDF inteiro e devolve JSON no formato fixo");
  else etapa("ia", "pulada", "desligada nesta versão (sem chave de API)");
  if (!usaIA) etapa("regras", "ativa");

  if (!dados) dados = await obterDados();
  if (!dados) return mostrarTela("telaInicio");
  estado.dados = dados;
  // o tempo mostrado é o da leitura no servidor, não o da animação
  estado.segundos = dados.segundos || (performance.now() - t0) / 1000;
  $("#contLinhas").textContent = dados.resumo.linhas;
  if (usaIA) {
    const ia = dados.log.find((l) => l.etapa === "IA");
    etapa("ia", ia && /indispon/i.test(ia.mensagem) ? "pulada" : "feita", ia ? ia.mensagem.slice(0, 90) : "");
  }
  etapa("regras", "ativa"); await pausa(450);
  const alertas = dados.itens.reduce((s, it) => s + it.alertas.filter((a) => a.severidade !== "Info").length, 0);
  etapa("regras", "feita", `${dados.resumo.linhas} linhas conferidas · ${alertas} alertas · ${dados.resumo.correcoes} correções aplicadas`);
  etapa("fila", "ativa"); await pausa(400);
  etapa("fila", "feita", `${dados.resumo.casos} casos para uma pessoa olhar`, `${estado.segundos.toFixed(1)} s`);
  await pausa(600);
  montarResultado();
}

async function mostrarNoPalco(p, emLoop = false) {
  await imagemDaPagina(p.numero);
  $("#palco").innerHTML = `<div class="palco-pagina${p.escaneada ? " escaneada" : ""}" style="aspect-ratio:${p.largura}/${p.altura}">
    <img src="${p.url}" alt="Página ${p.numero}"><i class="palco-varredura"></i>
    <span class="palco-rotulo">Página ${p.numero} · ${p.escaneada ? "escaneada · OCR" : "texto do PDF"}</span></div>`;
  const pag = $("#palco .palco-pagina");
  if (emLoop) pag.classList.add("varrendo-loop");
  return pag;
}
async function lerPagina(p, its) {
  const pag = await mostrarNoPalco(p);
  const ordem = [...its].sort((a, b) => a.caixa[1] - b.caixa[1]);
  if (pular) { $("#contLinhas").textContent = +$("#contLinhas").textContent + ordem.length; return; }
  const T = p.escaneada ? 2000 : Math.min(2600, Math.max(1200, ordem.length * 40));
  pag.style.setProperty("--t", T + "ms");
  requestAnimationFrame(() => pag.classList.add("varrendo"));
  const salto = Math.max(1, Math.round(ordem.length / 8));
  ordem.forEach((it, k) => setTimeout(() => {
    if (pular) return;
    const el = document.createElement("i");
    el.className = "palco-caixa" + (it.revisar ? (itemAlta(it) ? " alta" : " rev") : "");
    el.style.cssText = posPct(it.caixa, p);
    pag.append(el);
    linhaViva(it, k % salto === 0 ? el : null);
  }, (it.caixa[1] / p.altura) * T));
  await pausa(T + 350);
}
function linhaViva(it, origem) {
  const lista = $("#linhasVivas"), cont = $("#contLinhas");
  cont.textContent = +cont.textContent + 1;
  const li = document.createElement("li");
  li.className = it.revisar ? (itemAlta(it) ? "alta" : "rev") : "";
  const valor = it.preco != null ? brl(it.preco) : it.status;
  li.innerHTML = `<span class="lv-cod">${esc(it.codigo)}</span><span class="lv-var">${esc(it.variacao)}</span><b>${esc(valor)}</b>`;
  lista.prepend(li);
  while (lista.children.length > 7) lista.lastElementChild.remove();
  if (!origem || semMovimento()) return;
  const a = origem.getBoundingClientRect(), b = li.getBoundingClientRect();
  const chip = document.createElement("div");
  chip.className = "voador" + (li.className ? " " + li.className : "");
  chip.textContent = valor;
  document.body.append(chip);
  const w = chip.offsetWidth;
  chip.animate([
    { transform: `translate(${a.left + a.width / 2 - w / 2}px, ${a.top}px) scale(.6)`, opacity: 0 },
    { transform: `translate(${a.left + a.width / 2 - w / 2}px, ${a.top - 18}px) scale(1.08)`, opacity: 1, offset: 0.18 },
    { transform: `translate(${b.right - w - 6}px, ${b.top + 4}px) scale(.92)`, opacity: 0.85 },
  ], { duration: 820, easing: "cubic-bezier(.55,0,.25,1)" }).onfinish = () => chip.remove();
}

// ================================================================ resultado
function itens() { return estado.dados.itens; }
function casoDecidido(c) { return !!estado.decisoes[c.id]; }
function itemFeito(it) { return estado.dados.casos.some((c) => c.itens.includes(it.id) && casoDecidido(c)); }
function itemPendente(it) { return it.revisar && !itemFeito(it); }
function itemAlta(it) { return it.alertas.some((a) => a.severidade === ALTA); }

function montarResultado() {
  const d = estado.dados;
  $("#resArquivo").textContent = d.arquivo;
  $("#resFornecedor").textContent = d.fornecedor ? `${d.fornecedor}${d.numero ? ` · tabela nº ${d.numero}` : ""}` : d.arquivo;
  $("#resMeta").textContent = [d.vigencia && `vigência a partir de ${d.vigencia}`, d.substitui && `substitui a nº ${d.substitui}`,
    `${d.paginas} páginas`, `${d.resumo.codigos} de ${d.resumo.codigos_documento} códigos do documento extraídos`].filter(Boolean).join(" · ");
  const av = $("#avisos");
  av.hidden = !(d.avisos || []).length;
  av.innerHTML = (d.avisos || []).map((a) => `<p>${esc(a)}</p>`).join("");
  estado.inicioFila = Date.now();
  $("#btnBaixar").hidden = !d.itens.length;
  mostrarTela("telaResultado");
  mostrarAba("fila");
  montarPainel();
  montarFiltros();
  desenharTabela();
  montarCondicoes();
  desenharDocumento(true);
  const primeiro = d.casos[0];
  if (primeiro) abrirCaso(primeiro.id); else mostrarFim();
  requestAnimationFrame(moverIndicador);
  if (!localStorage.getItem("tourVisto")) setTimeout(() => { if (!estado.tour && $("#telaResultado").classList.contains("ativa")) $("#tourConvite").hidden = false; }, 2200);
}

function contar(el, alvo, sufixo = "") {
  const ini = performance.now(), dur = 1100;
  const passo = (t) => {
    const k = Math.min(1, (t - ini) / dur), e = 1 - Math.pow(1 - k, 3);
    el.innerHTML = Math.round(alvo * e) + sufixo;
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

const CIRC = 2 * Math.PI * 50;
function montarPainel() {
  const d = estado.dados;
  const minutosManual = Math.round((itens().length * 30) / 60);
  $("#kpis").innerHTML = `
    <article class="pn pn-leitura">
      <h4>Leitura</h4>
      <div class="pn-n" data-n="${itens().length}">0</div>
      <p class="pn-rot">linhas produto × variação, de <b>${d.resumo.codigos}/${d.resumo.codigos_documento}</b> códigos do PDF</p>
      <div class="pn-tempo" title="*Estimativa para comparação: 30 segundos por linha para ler, digitar e conferir. A linha de base real sai do discovery.">
        <div><span>Máquina</span><i><b class="t-maq"></b></i><em>${estado.segundos.toFixed(1).replace(".", ",")} s</em></div>
        <div><span>À mão*</span><i><b class="t-mao"></b></i><em>~${minutosManual} min</em></div>
      </div>
    </article>
    <article class="pn pn-auto">
      <h4>Sem toque humano</h4>
      <div class="donut-linha">
        <div class="donut-caixa">
          <svg viewBox="0 0 120 120" class="donut" aria-hidden="true">
            <circle class="d-fundo" cx="60" cy="60" r="50"/>
            <circle class="d-seg d-ok" cx="60" cy="60" r="50"/>
            <circle class="d-seg d-feito" cx="60" cy="60" r="50"/>
            <circle class="d-seg d-rev" cx="60" cy="60" r="50"/>
          </svg>
          <div class="donut-centro"><b id="pctAuto">0%</b><span>automático</span></div>
        </div>
        <ul class="pn-legenda">
          <li><i class="ok"></i><span>Aprovadas pelas regras</span><b id="lgAuto"></b></li>
          <li><i class="feito"></i><span>Conferidas por você</span><b id="lgFeito"></b></li>
          <li><i class="rev"></i><span>Esperando revisão</span><b id="lgRev"></b></li>
        </ul>
      </div>
    </article>
    <article class="pn pn-fila">
      <h4>Fila de revisão</h4>
      <div class="pn-n" id="pnAbertos">0</div>
      <p class="pn-rot" id="pnFilaRot"></p>
      <div class="quadros" id="quadros">${d.casos.map((c) => `<button class="quadro${c.severidade === ALTA ? " alta" : ""}" data-caso="${c.id}" title="${esc(c.codigo)} · ${esc(rotuloRegra(c.regra))}"></button>`).join("")}</div>
    </article>
    <article class="pn pn-cat">
      <h4>Linhas por categoria</h4>
      <ul class="cats" id="cats"></ul>
      <p class="pn-rot"><b>${d.resumo.correcoes}</b> correções do fornecedor aplicadas sozinhas</p>
    </article>`;
  contar($("#kpis .pn-leitura .pn-n"), itens().length);
  $$("#quadros .quadro").forEach((q, k) => {
    q.style.animationDelay = 300 + k * 90 + "ms";
    q.addEventListener("click", () => { mostrarAba("fila"); abrirCaso(+q.dataset.caso); $("#painelFila").scrollIntoView({ behavior: "smooth", block: "start" }); });
  });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $(".t-maq").style.width = Math.max(1.2, (estado.segundos / (minutosManual * 60)) * 100) + "%";
    $(".t-mao").style.width = "100%";
    atualizarKpis();
  }));
}

function atualizarKpis() {
  const d = estado.dados;
  if (!$("#kpis .pn")) return;
  const ativos = itens().filter((it) => !it.excluido);
  const total = ativos.length;
  const auto = ativos.filter((it) => !it.revisar).length;
  // "pedir ao fornecedor" fecha o caso da fila, mas o preço continua sem resposta: não conta como conferido
  const aguardandoItem = (it) => d.casos.some((c) => c.itens.includes(it.id) && estado.decisoes[c.id]?.decisao === "Pedir ao fornecedor");
  const feitos = ativos.filter((it) => it.revisar && itemFeito(it) && !aguardandoItem(it)).length;
  const rev = total - auto - feitos;
  const abertos = d.casos.filter((c) => !casoDecidido(c));
  const altas = abertos.filter((c) => c.severidade === ALTA).length;
  const aguardando = d.casos.filter((c) => estado.decisoes[c.id]?.decisao === "Pedir ao fornecedor").length;
  const pctAuto = total ? Math.round((100 * auto) / total) : 0;
  // rosca
  let ini = 0;
  for (const [cls, n] of [["d-ok", auto], ["d-feito", feitos], ["d-rev", rev]]) {
    const len = total ? (n / total) * CIRC : 0;
    const el = $(`#kpis .${cls}`);
    el.style.strokeDasharray = `${Math.max(0, len - (n ? 1.5 : 0))} ${CIRC}`;
    el.style.strokeDashoffset = -ini;
    ini += len;
  }
  const pct = $("#pctAuto");
  if (!pct.dataset.n) contar(pct, pctAuto, "%"); else pct.textContent = pctAuto + "%";
  pct.dataset.n = pctAuto;
  $("#lgAuto").textContent = auto; $("#lgFeito").textContent = feitos; $("#lgRev").textContent = rev;
  // fila
  const nAb = $("#pnAbertos");
  nAb.textContent = abertos.length;
  nAb.closest(".pn").classList.toggle("alerta", !!altas);
  nAb.closest(".pn").classList.toggle("ok", !abertos.length);
  $("#pnFilaRot").innerHTML = abertos.length
    ? `casos esperando você${altas ? ` · <b>${altas}</b> bloqueia o cadastro` : ""}`
    : !estado.dados.itens.length ? "nada lido: sem linhas para conferir"
    : `fila zerada${aguardando ? ` · <b>${aguardando}</b> aguardando o fornecedor` : ": planilha liberada"}`;
  $$("#quadros .quadro").forEach((q) => {
    const dec = estado.decisoes[+q.dataset.caso];
    q.classList.toggle("feito", !!dec);
    q.classList.toggle("espera", dec?.decisao === "Pedir ao fornecedor");
    q.classList.toggle("atual", estado.casoAtual === +q.dataset.caso);
  });
  // categorias
  const cats = new Map();
  for (const it of ativos) {
    const nome = it.categoria || "Outros";
    const c = cats.get(nome) || { n: 0, rev: 0 };
    c.n++; if (itemPendente(it)) c.rev++;
    cats.set(nome, c);
  }
  const max = Math.max(1, ...[...cats.values()].map((c) => c.n));
  const ul = $("#cats");
  if (!ul.children.length) {
    ul.innerHTML = [...cats].map(([nome]) => `<li data-cat="${esc(nome)}" title="Ver na planilha"><span class="cat-nome">${esc(nome)}</span><span class="cat-n"></span><i class="cat-barra"><b class="cat-ok"></b><b class="cat-rev"></b></i></li>`).join("");
    $$("li", ul).forEach((li) => li.addEventListener("click", () => {
      estado.filtro = "todas"; estado.busca = li.dataset.cat.toLowerCase(); $("#busca").value = li.dataset.cat;
      mostrarAba("planilha"); montarFiltros(); desenharTabela();
    }));
  }
  $$("li", ul).forEach((li) => {
    const c = cats.get(li.dataset.cat) || { n: 0, rev: 0 };
    $(".cat-n", li).textContent = c.n;
    $(".cat-ok", li).style.width = ((c.n - c.rev) / max) * 100 + "%";
    $(".cat-rev", li).style.width = (c.rev / max) * 100 + "%";
  });
  // contadores da fila
  const cont = $("#contFila");
  cont.textContent = abertos.length;
  cont.classList.toggle("zero", !abertos.length);
  $("#filaFeitos").textContent = d.casos.length - abertos.length;
  $("#filaTotal").textContent = d.casos.length;
  $("#filaBarra").style.width = d.casos.length ? (100 * (d.casos.length - abertos.length)) / d.casos.length + "%" : "100%";
}

// ================================================================ fila de revisão
const ROTULO_REGRA = {
  "escada-de-grades": "Preço fora da ordem das grades",
  "sob-consulta": "Preço sob consulta",
  "ocr": "Página escaneada",
  "ocr-celula-vazia": "Célula vazia no scan",
  "faixa": "Preço fora da faixa",
  "duplicado": "Linha duplicada",
  "completude": "Código sem linha",
  "nome-herdado": "Nome herdado",
  "divergencia": "IA e regras divergem",
};
const rotuloRegra = (r) => ROTULO_REGRA[r] || r.replace(/-/g, " ");

function desenharListaCasos() {
  $("#listaCasos").innerHTML = estado.dados.casos.map((c) => {
    const d = estado.decisoes[c.id];
    const its = c.itens.map((i) => itens()[i]);
    const sub = its.length === 1 ? its[0].variacao : `${its.length} variações`;
    return `<li class="caso-item${d ? " feito" : ""}${estado.casoAtual === c.id ? " atual" : ""}" data-caso="${c.id}" tabindex="0">
      <i class="ci-sev${c.severidade === ALTA ? " alta" : ""}"></i>
      <span class="ci-titulo">${esc(c.codigo)} · ${esc(rotuloRegra(c.regra))}</span>
      <span class="ci-sub">${d ? `<span class="ci-decisao">${esc(d.decisao)}</span>` : esc(sub)}</span></li>`;
  }).join("");
  $$("#listaCasos .caso-item").forEach((li) => li.addEventListener("click", () => abrirCaso(+li.dataset.caso)));
}

function abrirCaso(id) {
  estado.casoAtual = id;
  desenharListaCasos();
  const det = $("#detalheCaso");
  det.classList.remove("saindo", "entrando");
  void det.offsetWidth;
  det.classList.add("entrando");
  $$("#quadros .quadro").forEach((q) => q.classList.toggle("atual", +q.dataset.caso === id));
  const c = estado.dados.casos.find((x) => x.id === id);
  const its = c.itens.map((i) => itens()[i]);
  const it0 = its[0];
  const dec = estado.decisoes[c.id];
  const sevClasse = dec ? "feito" : c.severidade === ALTA ? "alta" : "";
  const sevTexto = dec ? "Decidido" : c.severidade === ALTA ? "Alta · bloqueia o cadastro" : "Média · conferir";
  const lateral = c.regra === "escada-de-grades" ? htmlEscada(c, it0) : htmlValores(its);
  const varios = its.length > 1;
  const nomeOcr = c.regra.startsWith("ocr");
  $("#detalheCaso").innerHTML = `
    <div class="caso-topo"><div>
      <span class="selo-sev ${sevClasse}">${sevTexto}</span>
      <h3><b>${esc(c.codigo)}</b> · ${esc(c.produto || "")}</h3>
      <p class="caso-vars">${esc(varios ? its.map((i) => i.variacao).join(" · ") : it0.variacao)} · página ${c.pagina}</p>
    </div></div>
    <p class="caso-msg">${esc(c.mensagem)}</p>
    ${c.sugestao ? `<div class="sugestao">${esc(c.sugestao)}</div>` : ""}
    <div class="caso-corpo">
      <div class="visor" id="visor">
        <div class="visor-pagina" id="visorPagina"></div>
        <div class="visor-controles"><button data-z="1.25" title="Aproximar">+</button><button data-z="0.8" title="Afastar">−</button><button data-z="0" title="Ver a página inteira">▢</button></div>
        <span class="visor-legenda">PDF original · p. ${c.pagina}</span>
      </div>
      <div>${lateral}</div>
    </div>
    <div class="decisao" id="decisao">
      ${dec ? `<div class="registro-decisao"><span>✓ ${esc(dec.decisao)}${dec.valor != null && dec.decisao === "Corrigir valor" ? ` para ${brl(dec.valor)}` : ""}${dec.nome_produto ? ` · nome: ${esc(dec.nome_produto)}` : ""} · ${esc(dec.responsavel || "conferente")} às ${dec.quando}</span><button data-desfazer>Desfazer</button></div>` : `
      <div class="decisao-botoes">
        <button class="btn btn-preto" data-dec="Aprovar como lido">Aprovar como lido <kbd>A</kbd></button>
        <button class="btn btn-linha" data-dec="Corrigir valor">${varios || nomeOcr && varios ? "Corrigir nome" : "Corrigir"} <kbd>C</kbd></button>
        <button class="btn btn-linha" data-dec="Pedir ao fornecedor">Pedir ao fornecedor <kbd>F</kbd></button>
        <button class="btn btn-linha" data-dec="Excluir linha">Excluir <kbd>X</kbd></button>
      </div>
      <div class="corrigir" id="painelCorrigir">
        ${varios ? "" : `<label class="campo">Valor correto (R$)<input id="valorCorreto" type="number" step="0.01" min="0" value="${c.valor_sugerido ?? it0.preco ?? ""}"></label>`}
        ${nomeOcr || varios ? `<label class="campo">Nome do produto<input id="nomeCorreto" type="text" value="${esc(c.produto)}"></label>` : ""}
        <button class="btn btn-vermelho" id="confirmarCorrecao">Confirmar correção</button>
      </div>
      <div class="decisao-extra"><label class="campo">Responsável<input id="responsavel" type="text" placeholder="seu nome" value="${esc(localStorage.getItem("responsavel") || "")}"></label></div>`}
    </div>`;
  montarVisor(c, its);
  $$("#decisao [data-dec]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.dec === "Corrigir valor") return abrirCorrecao();
    decidir(c, b.dataset.dec);
  }));
  const conf = $("#confirmarCorrecao");
  if (conf) conf.addEventListener("click", () => confirmarCorrecao(c));
  $$("#painelCorrigir input").forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") confirmarCorrecao(c); }));
  const desf = $("[data-desfazer]");
  if (desf) desf.addEventListener("click", () => desfazer(c));
  const resp = $("#responsavel");
  if (resp) resp.addEventListener("input", () => localStorage.setItem("responsavel", resp.value));
  requestAnimationFrame(() => $$(".escada-barra i").forEach((i) => (i.style.height = i.dataset.h)));
}

function abrirCorrecao() {
  const p = $("#painelCorrigir");
  if (!p) return;
  p.classList.add("aberto");
  const campo = $("#valorCorreto") || $("#nomeCorreto");
  campo && (campo.focus(), campo.select && campo.select());
}
function confirmarCorrecao(c) {
  const v = $("#valorCorreto"), n = $("#nomeCorreto");
  const valor = v && v.value !== "" ? parseFloat(v.value) : null;
  const nome = n && n.value.trim() !== c.produto ? n.value.trim() : "";
  if (v && (valor == null || isNaN(valor) || valor <= 0)) return avisar("Informe um valor válido.", true);
  decidir(c, "Corrigir valor", valor, nome);
}

async function decidir(c, decisao, valor = null, nome = "") {
  if (estado.ocupado) return;
  estado.ocupado = true;
  const responsavel = ($("#responsavel") || {}).value?.trim() || localStorage.getItem("responsavel") || "";
  const agora = new Date();
  estado.decisoes[c.id] = { decisao, valor, responsavel, nome_produto: nome, quando: agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) };
  for (const i of c.itens) {
    const it = itens()[i];
    it._orig ||= { preco: it.preco, status: it.status, produto: it.produto, preco_impresso: it.preco_impresso };
    if (decisao === "Corrigir valor" && valor != null && c.itens.length === 1) {
      it.preco_impresso = it.preco_impresso ?? it.preco; it.preco = valor; it.status = "OK";
    }
    if (nome) it.produto = nome;
    if (decisao === "Excluir linha") it.excluido = true;
  }
  if (nome) c.produto = nome;
  estado.dados.log.push({ etapa: "Revisão", mensagem: `Caso ${c.id} (${c.codigo}, ${c.regra}): ${decisao}${valor != null && decisao === "Corrigir valor" ? ` para ${brl(valor)}` : ""}${nome ? `; nome ajustado para '${nome}'` : ""} — ${responsavel || "conferente"}.` });
  const item = $(`#listaCasos [data-caso="${c.id}"]`);
  item && item.classList.add("feito");
  if (decisao === "Corrigir valor" && valor != null) await crescerBarra(valor);
  else carimbar(decisao);
  atualizarKpis();
  desenharTabela();
  montarCondicoes();
  marcarCaixasDocumento();
  await esperar(semMovimento() ? 0 : 520);
  $("#detalheCaso").classList.add("saindo");
  await esperar(semMovimento() ? 0 : 280);
  estado.ocupado = false;
  const proximo = proximoAberto(c.id);
  proximo ? abrirCaso(proximo.id) : mostrarFim(true);
}
// a barra errada cresce até o valor corrigido
async function crescerBarra(valor) {
  const barras = $("#detalheCaso .escada-barras");
  const b = barras && $(".escada-barra.culpa", barras);
  if (!b) return carimbar("Corrigir valor");
  const max = Math.max(+barras.dataset.max || valor, valor);
  const i = $("i:not(.fantasma)", b);
  i.classList.add("corrigida");
  i.style.height = (valor / max) * 100 + "%";
  $("span", b).textContent = brl(valor).replace("R$", "").trim();
  const f = $(".fantasma", b);
  if (f) f.style.opacity = 0;
  carimbar("Corrigido");
  await esperar(semMovimento() ? 0 : 500);
}
function carimbar(texto) {
  const visor = $("#visor");
  if (!visor) return;
  const el = document.createElement("div");
  el.className = "carimbo";
  el.textContent = { "Aprovar como lido": "Aprovado", "Pedir ao fornecedor": "Pedido ao fornecedor", "Excluir linha": "Excluído", "Corrigir valor": "Corrigido" }[texto] || texto;
  visor.append(el);
}
function desfazer(c) {
  delete estado.decisoes[c.id];
  for (const i of c.itens) {
    const it = itens()[i];
    if (it._orig) Object.assign(it, it._orig);
    delete it.excluido;
  }
  c.produto = itens()[c.itens[0]].produto;
  atualizarKpis(); desenharTabela(); marcarCaixasDocumento();
  abrirCaso(c.id);
}
function proximoAberto(depoisDe) {
  const cs = estado.dados.casos;
  const k = cs.findIndex((c) => c.id === depoisDe);
  return [...cs.slice(k + 1), ...cs.slice(0, k + 1)].find((c) => !casoDecidido(c));
}
function mostrarFim(comemorar = false) {
  estado.casoAtual = null;
  desenharListaCasos();
  const det = $("#detalheCaso");
  det.classList.remove("saindo", "entrando");
  void det.offsetWidth;
  det.classList.add("entrando");
  const n = estado.dados.casos.length;
  if (!estado.dados.itens.length) {  // nada foi lido: nunca mostrar "fila zerada, planilha pronta"
    det.innerHTML = `<div class="fim fim-vazio"><h3>Nada foi lido deste PDF.</h3>
      <p>Não há linhas para conferir, e isso não quer dizer que a tabela esteja certa: o layout não é um dos que as regras conhecem.
      Rode o modo com IA (localmente, com a chave da API) ou digite à mão.</p></div>`;
    return;
  }
  const seg = Math.round((Date.now() - estado.inicioFila) / 1000);
  const aguardo = estado.dados.casos.filter((c) => estado.decisoes[c.id]?.decisao === "Pedir ao fornecedor").length;
  const tempo = seg >= 60 ? `${Math.floor(seg / 60)} min ${seg % 60} s` : `${seg} s`;
  $("#detalheCaso").innerHTML = `<div class="fim"><div class="fim-quadro"></div>
    <h3>Fila zerada.</h3>
    <p>${n ? `${n} casos decididos em ${tempo}. ` : "Nenhum caso precisou de revisão. "}${aguardo ? `${aguardo} ${aguardo > 1 ? "casos aguardam" : "caso aguarda"} o fornecedor e ${aguardo > 1 ? "ficam marcados" : "fica marcado"} na planilha; o resto está pronto para importar.` : "A planilha está pronta para importar."} Cada decisão fica registrada na aba Log.</p>
    <button class="btn btn-preto btn-grande" data-acao="baixar"><span class="btn-quadro"></span>Baixar planilha conferida</button></div>`;
  if (comemorar) requestAnimationFrame(confete);
}
function confete() {
  if (semMovimento()) return;
  const c = document.createElement("canvas");
  c.className = "confete";
  document.body.append(c);
  const dpr = devicePixelRatio || 1;
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  const cores = ["#111111", "#a21012", "#8e8e8e", "#d9d9d9", "#a21012"];
  const o = $("#detalheCaso .fim-quadro")?.getBoundingClientRect();
  const ox = o ? o.left + o.width / 2 : innerWidth / 2, oy = o ? o.top + o.height / 2 : innerHeight / 3;
  const ps = Array.from({ length: 150 }, () => ({
    x: ox, y: oy, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 15 - 4,
    s: 4 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cores[(Math.random() * cores.length) | 0],
  }));
  const t0 = performance.now();
  (function quadro(t) {
    const k = (t - t0) / 2400;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vy += 0.42; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.globalAlpha = Math.max(0, 1 - k * k); g.translate(p.x, p.y); g.rotate(p.r);
      g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); g.restore();
    }
    if (k < 1) requestAnimationFrame(quadro); else c.remove();
  })(t0);
}

// ---------------------------------------------------------------- painéis laterais do caso
function htmlEscada(c, it) {
  const mesmaLinha = itens().filter((x) => x.codigo === it.codigo && x.pagina === it.pagina && x.caixa_linha && it.caixa_linha &&
    Math.abs(x.caixa_linha[1] - it.caixa_linha[1]) < 2).sort((a, b) => a.caixa[0] - b.caixa[0]);
  const max = Math.max(...mesmaLinha.map((x) => x.preco || 0), c.valor_sugerido || 0);
  const barras = mesmaLinha.map((x) => {
    const culpa = x.id === it.id;
    const h = ((x._orig ? x._orig.preco : x.preco) || 0) / max * 100;
    const fantasma = culpa && c.valor_sugerido ? `<i class="fantasma" style="height:${(c.valor_sugerido / max) * 100}%;position:absolute;width:100%;bottom:0;opacity:.9"></i>` : "";
    return `<div class="escada-barra${culpa ? " culpa" : ""}" style="position:relative"><span>${brl(x._orig ? x._orig.preco : x.preco).replace("R$", "").trim()}</span><i data-h="${h}%"></i>${fantasma}</div>`;
  }).join("");
  return `<div class="escada"><h4>Valores na linha do PDF</h4>
    <div class="escada-barras" data-max="${max}">${barras}</div>
    <div class="escada-rotulos">${mesmaLinha.map((x) => `<span>${esc((x.revestimento || x.variacao).replace("Grade ", "G"))}</span>`).join("")}</div>
    <p style="font-size:12.5px;color:var(--tinta-2);margin-top:14px">O preço tem que subir da Grade 1 ao Couro. A barra vermelha quebra a ordem; o tracejado mostra a sugestão.</p></div>`;
}
function htmlValores(its) {
  return `<div class="valores"><h4>${its.length > 1 ? "Linhas deste caso" : "Linha"}</h4><ul>${its.map((x) =>
    `<li><span>${esc(x.revestimento || x.variacao)}</span><b>${x.preco != null ? brl(x.preco) : esc(x.status)}</b></li>`).join("")}</ul>
    <p style="font-size:12.5px;color:var(--tinta-2);margin-top:14px">${its[0].metodo === "OCR" ? `Lido por OCR (confiança ${Math.round(its[0].confianca * 100)}%). Compare com o PDF ao lado.` : "Compare com o trecho marcado no PDF."}</p></div>`;
}

// ---------------------------------------------------------------- visor do PDF (zoom e arrastar)
const visor = { s: 1, tx: 0, ty: 0, pagina: null };
async function montarVisor(c, its) {
  const p = await imagemDaPagina(c.pagina);
  if (estado.casoAtual !== c.id) return;
  const box = $("#visor"), pag = $("#visorPagina");
  pag.style.width = p.largura + "px";
  const sev = c.severidade === ALTA ? "" : " media";
  const linhas = [...new Map(its.filter((x) => x.caixa_linha?.length).map((x) => [x.caixa_linha.join(), x.caixa_linha])).values()];
  pag.innerHTML = `<img src="${p.url}" alt="Página ${c.pagina} do PDF">` +
    linhas.map((r) => `<div class="marca-linha" style="${posicao(r, 3)}"></div>`).join("") +
    its.filter((x) => x.caixa?.length).map((x) => `<div class="marca-pdf pulso${sev}" style="${posicao(x.caixa, 2)}"></div>`).join("");
  visor.pagina = p;
  // enquadra as marcas
  const todas = its.flatMap((x) => (x.caixa?.length ? [x.caixa] : []));
  const x0 = Math.min(...todas.map((r) => r[0])), x1 = Math.max(...todas.map((r) => r[2]));
  const y0 = Math.min(...todas.map((r) => r[1])), y1 = Math.max(...todas.map((r) => r[3]));
  const W = box.clientWidth, H = box.clientHeight;
  const larguraAlvo = Math.min(p.largura, Math.max(x1 - x0 + 320, 440));
  const alvo = Math.min(W / larguraAlvo, 3);
  // começa com a página inteira e aproxima até o trecho
  enquadrar(0, true);
  setTimeout(() => {
    visor.s = alvo;
    visor.tx = W / 2 - ((x0 + x1) / 2) * visor.s;
    visor.ty = H / 2 - ((y0 + y1) / 2) * visor.s;
    limitar(); aplicarVisor();
  }, 120);
  box.onwheel = (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 0.89, e.offsetX, e.offsetY); };
  let arr = null;
  box.onpointerdown = (e) => { if (e.target.closest("button")) return; arr = { x: e.clientX, y: e.clientY, tx: visor.tx, ty: visor.ty }; box.setPointerCapture(e.pointerId); pag.style.transition = "none"; };
  box.onpointermove = (e) => { if (!arr) return; visor.tx = arr.tx + e.clientX - arr.x; visor.ty = arr.ty + e.clientY - arr.y; aplicarVisor(); };
  box.onpointerup = () => { arr = null; pag.style.transition = ""; };
  $$(".visor-controles button", box).forEach((b) => (b.onclick = () => (+b.dataset.z ? zoom(+b.dataset.z, W / 2, H / 2) : enquadrar())));
}
function posicao(r, folga = 0) {
  return `left:${r[0] - folga}px;top:${r[1] - folga}px;width:${r[2] - r[0] + 2 * folga}px;height:${r[3] - r[1] + 2 * folga}px`;
}
function enquadrar(_, instantaneo = false) {
  const box = $("#visor"), p = visor.pagina;
  if (!box || !p) return;
  visor.s = Math.min(box.clientWidth / p.largura, box.clientHeight / p.altura);
  visor.tx = (box.clientWidth - p.largura * visor.s) / 2;
  visor.ty = (box.clientHeight - p.altura * visor.s) / 2;
  const pag = $("#visorPagina");
  if (instantaneo) pag.style.transition = "none";
  aplicarVisor();
  if (instantaneo) requestAnimationFrame(() => (pag.style.transition = ""));
}
function zoom(f, cx, cy) {
  const s2 = Math.max(0.2, Math.min(4, visor.s * f));
  visor.tx = cx - ((cx - visor.tx) * s2) / visor.s;
  visor.ty = cy - ((cy - visor.ty) * s2) / visor.s;
  visor.s = s2;
  aplicarVisor();
}
function limitar() {
  const box = $("#visor"), p = visor.pagina;
  const w = p.largura * visor.s, h = p.altura * visor.s;
  visor.tx = Math.min(Math.max(visor.tx, box.clientWidth - w - 20), 20);
  visor.ty = Math.min(Math.max(visor.ty, box.clientHeight - h - 20), 20);
}
function aplicarVisor() {
  const pag = $("#visorPagina");
  if (pag) pag.style.transform = `translate(${visor.tx}px, ${visor.ty}px) scale(${visor.s})`;
}

// atalhos de teclado na fila
document.addEventListener("keydown", (e) => {
  if (estado.tour) {
    if (e.key === "Escape") fecharTour();
    if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); proximoTour(); }
    if (e.key === "ArrowLeft") { e.preventDefault(); voltarTour(); }
    return;
  }
  if (!$("#painelFila").classList.contains("ativo") || !$("#telaResultado").classList.contains("ativa")) return;
  if (e.target.matches("input, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
  const c = estado.dados?.casos.find((x) => x.id === estado.casoAtual);
  const k = e.key.toLowerCase();
  if (k === "arrowdown" || k === "arrowup") {
    e.preventDefault();
    const cs = estado.dados.casos, i = cs.findIndex((x) => x.id === estado.casoAtual);
    const n = cs[(i + (k === "arrowdown" ? 1 : -1) + cs.length) % cs.length];
    if (n) abrirCaso(n.id);
    return;
  }
  if (!c || casoDecidido(c) || estado.ocupado) return;
  if (k === "a") decidir(c, "Aprovar como lido");
  if (k === "c") { e.preventDefault(); abrirCorrecao(); }
  if (k === "f") decidir(c, "Pedir ao fornecedor");
  if (k === "x") decidir(c, "Excluir linha");
});

// ================================================================ documento (raio-x)
function classeCaixa(it) {
  if (itemFeito(it)) return "feito";
  if (!it.revisar) return "";
  return itemAlta(it) ? "alta" : "rev";
}
async function desenharDocumento(primeiraVez = false) {
  const alvo = $("#paginasDoc");
  if (primeiraVez) { alvo.innerHTML = ""; alvo.dataset.pronto = ""; }
  if (alvo.dataset.pronto || !$("#painelDocumento").classList.contains("ativo")) return;
  alvo.dataset.pronto = "1";
  for (const p of estado.paginas) {
    await imagemDaPagina(p.numero);
    const div = document.createElement("div");
    div.className = "pag";
    div.dataset.pagina = p.numero;
    const doItem = itens().filter((it) => it.pagina === p.numero && it.caixa?.length);
    div.innerHTML = `<span class="pag-rotulo">Página ${p.numero} · ${p.escaneada ? "escaneada, lida por OCR" : "texto do PDF"} · ${doItem.length} preços lidos</span><img src="${p.url}" alt="Página ${p.numero}">` +
      doItem.map((it) => `<div class="caixa ${classeCaixa(it)}" data-item="${it.id}" style="${posPct(it.caixa, p)}"></div>`).join("") +
      `<div class="entendido" aria-hidden="true"><img src="${p.url}" alt="">` +
      doItem.map((it) => `<span class="lido ${classeCaixa(it)}${it.preco == null ? " status" : ""}" data-item="${it.id}" style="${posPct(it.caixa, p)}">${esc(textoLido(it))}</span>`).join("") +
      `<span class="lado-rotulo direita">O que a máquina entendeu</span></div><span class="lado-rotulo esquerda">PDF original</span>` +
      `<div class="corte-alca" title="Arraste para comparar"><i></i></div>`;
    alvo.append(div);
  }
  $$(".caixa", alvo).forEach((el) => {
    el.addEventListener("mouseenter", (e) => mostrarBalao(itens()[+el.dataset.item], e));
    el.addEventListener("mousemove", moverBalao);
    el.addEventListener("mouseleave", esconderBalao);
    el.addEventListener("click", () => {
      const it = itens()[+el.dataset.item];
      const c = estado.dados.casos.find((x) => x.itens.includes(it.id));
      esconderBalao();
      if (c) { mostrarAba("fila"); abrirCaso(c.id); } else { mostrarAba("planilha"); destacarLinha(it.id); }
    });
  });
}
function posPct(r, p) {
  const f = 1.5;
  return `left:${((r[0] - f) / p.largura) * 100}%;top:${((r[1] - f) / p.altura) * 100}%;width:${((r[2] - r[0] + 2 * f) / p.largura) * 100}%;height:${((r[3] - r[1] + 2 * f) / p.altura) * 100}%`;
}
function marcarCaixasDocumento() {
  $$("#paginasDoc .caixa").forEach((el) => { el.className = "caixa " + classeCaixa(itens()[+el.dataset.item]); });
  $$("#paginasDoc .lido").forEach((el) => {
    const it = itens()[+el.dataset.item];
    el.className = "lido " + classeCaixa(it) + (it.excluido ? " excluido" : "") + (it.preco == null ? " status" : "");
    el.textContent = textoLido(it);
  });
}
function textoLido(it) {
  return it.preco != null ? brl(it.preco).replace("R$", "").trim() : String(it.status || "").toLowerCase();
}
const docPaginas = $("#paginasDoc");
$("#comparar").addEventListener("click", () => {
  const on = !docPaginas.classList.contains("comparando");
  docPaginas.classList.toggle("comparando", on);
  $("#comparar").classList.toggle("ativo", on);
  if (on) {
    docPaginas.style.setProperty("--corte", "100%");
    requestAnimationFrame(() => requestAnimationFrame(() => docPaginas.style.setProperty("--corte", "50%")));
  }
});
let corteArrasto = null;
docPaginas.addEventListener("pointerdown", (e) => {
  const alca = e.target.closest(".corte-alca");
  if (!alca) return;
  e.preventDefault();
  corteArrasto = alca.closest(".pag");
  docPaginas.classList.add("arrastando");
  alca.setPointerCapture(e.pointerId);
});
docPaginas.addEventListener("pointermove", (e) => {
  if (!corteArrasto) return;
  const r = corteArrasto.getBoundingClientRect();
  docPaginas.style.setProperty("--corte", Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)) + "%");
});
addEventListener("pointerup", () => { if (corteArrasto) { corteArrasto = null; docPaginas.classList.remove("arrastando"); } });
$("#mostrarLeitura").addEventListener("change", (e) => $("#paginasDoc").classList.toggle("oculto-leitura", !e.target.checked));

let balao;
function mostrarBalao(it, e) {
  esconderBalao();
  balao = document.createElement("div");
  balao.className = "balao";
  const caso = estado.dados.casos.find((c) => c.itens.includes(it.id) && casoDecidido(c));
  const al = caso ? `Revisão: ${estado.decisoes[caso.id].decisao.toLowerCase()} (${estado.decisoes[caso.id].responsavel || "conferente"})`
    : it.alertas.filter((a) => a.severidade !== "Info").map((a) => a.mensagem)[0];
  balao.innerHTML = `<b>${esc(it.codigo)} · ${it.preco != null ? brl(it.preco) : esc(it.status)}</b><span class="bl-sub">${esc(it.produto)} — ${esc(it.variacao)}</span>${al ? `<div class="bl-al">${esc(al)}</div>` : ""}`;
  document.body.append(balao);
  moverBalao(e);
}
function moverBalao(e) {
  if (!balao) return;
  const x = Math.min(e.clientX + 16, innerWidth - balao.offsetWidth - 10);
  const y = e.clientY + 18 + balao.offsetHeight > innerHeight ? e.clientY - balao.offsetHeight - 12 : e.clientY + 18;
  balao.style.left = x + "px"; balao.style.top = y + "px";
}
function esconderBalao() { balao?.remove(); balao = null; }

// ================================================================ planilha
const FILTROS = [
  ["todas", "Todas", () => true],
  ["revisar", "Para revisar", (it) => itemPendente(it)],
  ["consulta", "Sob consulta", (it) => it.status === "Sob consulta"],
  ["indisp", "Indisponível", (it) => it.status === "Indisponível"],
  ["errata", "Errata aplicada", (it) => it.preco_impresso != null && !itemFeito(it)],
  ["promo", "Promoção", (it) => it.preco_promocional != null],
  ["ocr", "Lido por OCR", (it) => it.metodo === "OCR"],
];
function montarFiltros() {
  $("#filtros").innerHTML = FILTROS.map(([id, nome, f]) => {
    const n = itens().filter((it) => !it.excluido && f(it)).length;
    return n || id === "todas" ? `<button class="filtro${estado.filtro === id ? " ativo" : ""}" data-f="${id}">${nome}<span>${n}</span></button>` : "";
  }).join("");
  $$("#filtros .filtro").forEach((b) => b.addEventListener("click", () => { estado.filtro = b.dataset.f; montarFiltros(); desenharTabela(); }));
}
$("#busca").addEventListener("input", (e) => { estado.busca = e.target.value.toLowerCase(); desenharTabela(); });

function observacao(it) {
  const partes = [];
  if (it.preco_impresso != null) partes.push(itemFeito(it) ? `Corrigido na revisão (impresso ${brl(it.preco_impresso)})` : `Errata aplicada (impresso ${brl(it.preco_impresso)})`);
  if (it.preco_promocional != null) partes.push(`Promoção ${brl(it.preco_promocional)}${it.promocao_ate ? ` até ${it.promocao_ate}` : ""}`);
  if (it.disponivel_ate) partes.push(`Disponível até ${it.disponivel_ate}`);
  const al = it.alertas.find((a) => a.severidade !== "Info");
  if (al && !itemFeito(it)) partes.push(al.mensagem);
  const dec = estado.dados.casos.find((c) => c.itens.includes(it.id) && casoDecidido(c));
  if (dec) partes.push(`Revisão: ${estado.decisoes[dec.id].decisao.toLowerCase()}`);
  return partes.join(" · ");
}
function desenharTabela() {
  if (!estado.dados) return;
  const f = (FILTROS.find((x) => x[0] === estado.filtro) || FILTROS[0])[2];
  const q = estado.busca;
  const linhas = itens().filter((it) => !it.excluido && f(it) &&
    (!q || `${it.codigo} ${it.produto} ${it.variacao} ${it.categoria || ""}`.toLowerCase().includes(q)));
  $("#corpoTabela").innerHTML = linhas.map((it) => {
    const cls = itemFeito(it) ? "l-feito" : it.revisar ? (itemAlta(it) ? "l-alta" : "l-rev") : "";
    const st = it.status === "OK" ? "OK" : `<span class="etq ${it.status === "Sob consulta" ? "consulta" : "indisp"}">${esc(it.status)}</span>`;
    const preco = it.preco != null ? `${it.preco_impresso != null ? `<span class="riscado">${brl(it.preco_impresso)}</span>` : ""}${brl(it.preco)}` : "—";
    return `<tr class="${cls}" data-item="${it.id}"><td class="cod">${esc(it.codigo)}</td><td>${esc(it.produto)}</td><td>${esc(it.variacao)}</td>
      <td class="num">${preco}</td><td>${st}</td><td class="num">${it.pagina}</td>
      <td>${it.metodo === "OCR" ? '<span class="etq ocr">OCR</span>' : '<span class="etq">Texto</span>'}</td><td class="obs">${esc(observacao(it))}</td></tr>`;
  }).join("") || `<tr><td colspan="8" style="padding:30px;color:var(--cinza)">Nenhuma linha com esse filtro.</td></tr>`;
  $$("#corpoTabela tr[data-item]").forEach((tr) => {
    tr.addEventListener("mouseenter", (e) => mostrarPrevia(itens()[+tr.dataset.item], e));
    tr.addEventListener("mousemove", moverPrevia);
    tr.addEventListener("mouseleave", () => ($("#previa").hidden = true));
    tr.addEventListener("click", () => irParaDocumento(itens()[+tr.dataset.item]));
  });
}
function destacarLinha(id) {
  estado.filtro = "todas"; estado.busca = ""; $("#busca").value = "";
  montarFiltros(); desenharTabela();
  const tr = $(`#corpoTabela tr[data-item="${id}"]`);
  if (tr) { tr.scrollIntoView({ block: "center", behavior: "smooth" }); tr.animate([{ background: "#111", color: "#fff" }, { background: "", color: "" }], { duration: 1400 }); }
}
async function irParaDocumento(it) {
  $("#previa").hidden = true;
  mostrarAba("documento");
  await esperar(60);
  const espera = async () => { for (let i = 0; i < 40 && !$(`.caixa[data-item="${it.id}"]`); i++) await esperar(100); };
  await espera();
  const el = $(`.caixa[data-item="${it.id}"]`);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.remove("destaque"); void el.offsetWidth; el.classList.add("destaque");
}
function mostrarPrevia(it, e) {
  const p = estado.paginas[it.pagina - 1];
  if (!p?.img || !it.caixa_linha?.length) return;
  const el = $("#previa"), c = $("canvas", el);
  const k = p.img.naturalWidth / p.largura;
  const cel = it.caixa?.length ? it.caixa : it.caixa_linha, lin = it.caixa_linha;
  const cx = (cel[0] + cel[2]) / 2, larg = 300;
  const x0 = Math.max(0, Math.min(p.largura - larg, cx - larg / 2));
  const sx = x0 * k, sy = Math.max(0, (lin[1] - 16) * k);
  const sw = larg * k, sh = Math.min(p.img.naturalHeight - sy, (lin[3] - lin[1] + 32) * k);
  const W = 440;
  c.width = W * 2; c.height = (sh / sw) * W * 2;
  c.style.width = W + "px"; c.style.height = (sh / sw) * W + "px";
  const g = c.getContext("2d");
  g.drawImage(p.img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  if (it.caixa?.length) {
    const f = c.width / sw;
    g.strokeStyle = it.revisar && !itemFeito(it) ? "#A21012" : "#111"; g.lineWidth = 3;
    g.strokeRect((it.caixa[0] * k - sx) * f - 4, (it.caixa[1] * k - sy) * f - 4, (it.caixa[2] - it.caixa[0]) * k * f + 8, (it.caixa[3] - it.caixa[1]) * k * f + 8);
  }
  $("small", el).textContent = `PDF · página ${it.pagina}`;
  el.hidden = false;
  moverPrevia(e);
}
function moverPrevia(e) {
  const el = $("#previa");
  if (el.hidden) return;
  const x = Math.min(e.clientX + 18, innerWidth - el.offsetWidth - 12);
  const y = e.clientY - el.offsetHeight - 16 < 70 ? e.clientY + 22 : e.clientY - el.offsetHeight - 16;
  el.style.left = x + "px"; el.style.top = y + "px";
}

// ================================================================ condições e registro
function montarCondicoes() {
  const d = estado.dados;
  $("#listaCondicoes").innerHTML = d.condicoes.map((c) => `<li>${esc(c)}</li>`).join("") || "<li>Nenhuma condição encontrada.</li>";
  $("#listaGrades").innerHTML = d.grades.map(([g, t]) => `<dt>${esc(g)}</dt><dd>${esc(t)}</dd>`).join("");
  const tipos = { preco: "Preço corrigido", descontinuado: "Sai de linha", fim_promocao: "Fim de promoção", outro: "Nota" };
  $("#listaErratas").innerHTML = d.erratas.map((e) => {
    const it = itens().find((x) => x.codigo === e.codigo && x.preco_impresso != null && e.tipo === "preco");
    return `<div class="errata"><span class="errata-tipo">${tipos[e.tipo] || e.tipo} · ${esc(e.codigo)}</span><p>${esc(e.texto)}</p>
      ${it ? `<div class="errata-antes"><s>${brl(it.preco_impresso)}</s>→<b>${brl(it.preco)}</b></div>` : ""}
      <small>${e.aplicada_em?.length ? `✓ aplicada em ${e.aplicada_em.length} linha(s)` : ""}</small></div>`;
  }).join("") || "<p>Nenhuma correção no documento.</p>";
  $("#listaLog").innerHTML = d.log.map((l) => `<li class="${l.etapa === "Revisão" ? "revisao" : ""}"><b>${esc(l.etapa)}</b><span>${esc(l.mensagem)}</span></li>`).join("");
}

// ================================================================ tour guiado
let tourI = 0, tourPassos = [];
function passosTour() {
  const d = estado.dados, c0 = d.casos[0];
  const ps = [
    { alvo: "#kpis .pn-leitura", titulo: "A leitura", texto: `A máquina leu ${d.resumo.linhas} linhas de ${d.paginas} páginas em ${estado.segundos.toFixed(1).replace(".", ",")} s, incluindo a página escaneada. À mão, a estimativa é de quase uma hora.` },
    { alvo: "#kpis .pn-auto", titulo: "Sem toque humano", texto: `${d.resumo.pct}% das linhas passaram por todas as regras e seguem direto. A rosca muda conforme você decide os casos.` },
    { alvo: ".fila-lista", aba: "fila", titulo: "Só as exceções", texto: `${d.casos.length} casos para uma pessoa olhar. O que bloqueia o cadastro vem primeiro, em vermelho.` },
  ];
  if (c0) ps.push(
    { alvo: "#visor", aba: "fila", caso: c0.id, titulo: "O PDF no lugar certo", texto: "O documento original abre com zoom na célula suspeita. Arraste e use a roda do mouse para explorar." },
    { alvo: ".caso-corpo > div:last-child", aba: "fila", caso: c0.id, titulo: "Por que é suspeito",
      texto: c0.regra === "escada-de-grades" ? "O preço tem que subir da Grade 1 ao Couro. A barra vermelha quebra a escada; o tracejado é o valor sugerido." : "Os valores lidos ficam ao lado do PDF para comparar." },
    { alvo: "#decisao", aba: "fila", caso: c0.id, titulo: "A decisão é sua", texto: "Aprove, corrija, peça ao fornecedor ou exclua, com um clique ou as teclas A, C, F e X. Cada decisão fica registrada com o seu nome." },
  );
  ps.push(
    { alvo: '.aba[data-aba="documento"]', titulo: "Raio-x do documento", texto: "Cada preço lido vira uma caixa sobre o PDF. Lá você arrasta uma barra e compara o original com o que a máquina entendeu." },
    { alvo: "#btnBaixar", titulo: "Planilha pronta", texto: "Sai com as suas decisões aplicadas, em cinco abas: preços, revisão, resumo, condições e log. Agora é com você." },
  );
  return ps;
}
function iniciarTour() {
  if (!estado.dados) return;
  fecharConvite();
  fecharTour(false);
  tourPassos = passosTour();
  tourI = 0;
  estado.tour = true;
  document.body.insertAdjacentHTML("beforeend", '<div class="tour-foco" id="tourFoco"></div><div class="tour-balao" id="tourBalao" role="dialog" aria-live="polite"></div>');
  $("#tourBalao").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tour]");
    if (!b) return;
    ({ proximo: proximoTour, voltar: voltarTour, sair: fecharTour })[b.dataset.tour]();
  });
  mostrarPassoTour();
}
async function mostrarPassoTour() {
  const p = tourPassos[tourI];
  const balao = $("#tourBalao");
  balao.classList.add("trocando");
  if (p.aba) mostrarAba(p.aba);
  if (p.caso != null && estado.casoAtual !== p.caso) { abrirCaso(p.caso); await esperar(450); }
  const el = $(p.alvo);
  if (!el) return proximoTour();
  el.scrollIntoView({ block: "center", behavior: semMovimento() ? "auto" : "smooth" });
  await esperar(semMovimento() ? 0 : 450);
  if (!estado.tour) return;
  balao.innerHTML = `<div class="tour-progresso">${tourPassos.map((_, k) => `<i class="${k <= tourI ? "on" : ""}"></i>`).join("")}</div>
    <span class="tour-n">${tourI + 1} de ${tourPassos.length}</span><h4>${esc(p.titulo)}</h4><p>${esc(p.texto)}</p>
    <div class="tour-botoes"><button class="tour-sair" data-tour="sair">Sair do tour</button>
    <span><button class="btn btn-linha" data-tour="voltar" ${tourI ? "" : "disabled"}>←</button>
    <button class="btn btn-preto" data-tour="proximo">${tourI === tourPassos.length - 1 ? "Concluir" : "Próximo →"}</button></span></div>`;
  posicionarTour();
  balao.classList.remove("trocando");
}
function posicionarTour() {
  if (!estado.tour) return;
  const el = $(tourPassos[tourI].alvo), foco = $("#tourFoco"), b = $("#tourBalao");
  if (!el || !foco) return;
  const r = el.getBoundingClientRect(), f = 8;
  Object.assign(foco.style, { left: r.left - f + "px", top: r.top - f + "px", width: r.width + 2 * f + "px", height: r.height + 2 * f + "px" });
  const bw = b.offsetWidth || 360, bh = b.offsetHeight || 200;
  let left, top;
  if (r.height > 260 && innerWidth - r.right > bw + 40) { left = r.right + 24; top = Math.max(16, Math.min(innerHeight - bh - 16, r.top)); }
  else if (r.bottom + f + 16 + bh < innerHeight - 12) { top = r.bottom + f + 16; left = r.left; }
  else if (r.top - f - 16 - bh > 12) { top = r.top - f - 16 - bh; left = r.left; }
  else { top = innerHeight - bh - 16; left = r.left + 20; }
  b.style.left = Math.max(16, Math.min(innerWidth - bw - 16, left)) + "px";
  b.style.top = top + "px";
}
addEventListener("scroll", posicionarTour, { passive: true });
function proximoTour() { if (tourI < tourPassos.length - 1) { tourI++; mostrarPassoTour(); } else fecharTour(); }
function voltarTour() { if (tourI > 0) { tourI--; mostrarPassoTour(); } }
function fecharTour(marcar = true) {
  estado.tour = false;
  $("#tourFoco")?.remove();
  $("#tourBalao")?.remove();
  if (marcar) localStorage.setItem("tourVisto", "1");
}
function fecharConvite() {
  $("#tourConvite").hidden = true;
  localStorage.setItem("tourVisto", "1");
}

// ================================================================ download
async function baixarPlanilha() {
  if (!estado.dados) return;
  const form = new FormData();
  if (estado.fonte.tipo === "exemplo") form.append("exemplo", "true"); else form.append("arquivo", estado.fonte.arquivo);
  form.append("modo", modoEscolhido());
  form.append("decisoes", JSON.stringify(Object.entries(estado.decisoes).map(([caso, d]) => ({ caso: +caso, ...d }))));
  const botoes = $$('[data-acao="baixar"]');
  botoes.forEach((b) => (b.disabled = true));
  avisar("Gerando a planilha com as suas decisões…");
  try {
    const r = await fetch("/api/planilha", { method: "POST", body: form });
    if (!r.ok) throw new Error(`Erro ${r.status}`);
    const blob = await r.blob();
    const nome = (r.headers.get("content-disposition") || "").match(/filename="([^"]+)"/)?.[1] || "tabela_conferida.xlsx";
    salvar(blob, nome);
    avisar("Planilha baixada: abas Preços, Revisão, Resumo, Condições e Log.");
  } catch {
    if (estado.fonte.tipo === "exemplo") { salvar(await (await fetch("exemplo.xlsx")).blob(), "tabela_precos_exemplo.xlsx"); avisar("A API não respondeu; baixei a planilha gerada antes, sem as suas decisões."); }
    else avisar("Não consegui gerar a planilha agora. Tente de novo.", true);
  } finally { botoes.forEach((b) => (b.disabled = false)); }
}
function salvar(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

iniciar();
