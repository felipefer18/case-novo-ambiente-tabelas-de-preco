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
};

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
}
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
}

document.addEventListener("click", (e) => {
  const alvo = e.target.closest("[data-acao]");
  if (alvo) {
    const acao = alvo.dataset.acao;
    if (acao === "inicio") { e.preventDefault(); mostrarTela("telaInicio"); }
    if (acao === "exemplo") processar({ tipo: "exemplo" });
    if (acao === "baixar") baixarPlanilha();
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
  const pg = await estado.pdf.getPage(n);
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

async function processar(fonte) {
  estado.fonte = fonte;
  estado.decisoes = {};
  estado.casoAtual = null;
  estado.dados = null;
  estado.paginas.forEach((p) => p.url && URL.revokeObjectURL(p.url));
  mostrarTela("telaProcesso");
  $("#processoArquivo").textContent = fonte.tipo === "exemplo" ? "Case_IA_Tabela_de_Precos_Exemplo.pdf" : fonte.arquivo.name;
  $("#etapas").innerHTML = ETAPAS.map((e) => `<li data-id="${e.id}"><i class="marcador"></i><div><strong>${e.t}</strong><small>${e.s || ""}</small></div><span class="tempo"></span></li>`).join("");
  $("#miniaturas").innerHTML = '<div class="mini esqueleto"></div>'.repeat(3);
  const t0 = performance.now();

  // a chamada à API começa já; a animação acompanha enquanto ela roda
  const form = new FormData();
  if (fonte.tipo === "exemplo") form.append("exemplo", "true"); else form.append("arquivo", fonte.arquivo);
  form.append("modo", modoEscolhido());
  const chamada = fetch("/api/extrair", { method: "POST", body: form })
    .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || `Erro ${r.status}`); return r.json(); });

  etapa("abrir", "ativa");
  try { await abrirPdf(fonte); } catch (e) { avisar("Não consegui abrir este PDF no navegador.", true); return mostrarTela("telaInicio"); }
  etapa("abrir", "feita", `${estado.paginas.length} páginas`, "");
  $("#miniaturas").innerHTML = "";
  const minis = [];
  for (const p of estado.paginas) {
    const div = document.createElement("div");
    div.className = "mini";
    div.innerHTML = `<span class="selo${p.escaneada ? " ocr" : ""}">${p.escaneada ? "OCR" : "Texto"} · p. ${p.numero}</span>`;
    $("#miniaturas").append(div);
    renderizar(p.numero, 0.45).then((c) => { c.style.width = "100%"; c.style.display = "block"; div.prepend(c); });
    minis.push(div);
  }
  estado.paginas.forEach((p) => imagemDaPagina(p.numero)); // páginas em alta, em segundo plano

  etapa("texto", "ativa");
  for (const [i, p] of estado.paginas.entries()) {
    if (p.escaneada) continue;
    minis[i].classList.add("lendo"); await esperar(420); minis[i].classList.replace("lendo", "lida");
  }
  const digitais = estado.paginas.filter((p) => !p.escaneada).length;
  etapa("texto", "feita", `${digitais} páginas com texto`);
  const esc = estado.paginas.filter((p) => p.escaneada);
  if (esc.length) {
    etapa("ocr", "ativa", `página ${esc.map((p) => p.numero).join(", ")}, roda no servidor, sem internet`);
    for (const p of esc) { minis[p.numero - 1].classList.add("lendo"); await esperar(900); minis[p.numero - 1].classList.replace("lendo", "lida"); }
    etapa("ocr", "feita");
  } else etapa("ocr", "pulada feita", "nenhuma página escaneada");
  const usaIA = estado.ia && modoEscolhido() !== "regras";
  if (usaIA) etapa("ia", "ativa", "o Claude lê o PDF inteiro e devolve JSON no formato fixo");
  else { etapa("ia", "pulada", "desligada nesta versão (sem chave de API)"); }
  if (!usaIA) etapa("regras", "ativa");

  let dados;
  try {
    dados = await chamada;
  } catch (erro) {
    if (fonte.tipo === "exemplo") {
      dados = await (await fetch("exemplo.json")).json();
      avisar("A API não respondeu; mostrando o resultado gravado do mesmo PDF.");
    } else {
      avisar("Não consegui ler este PDF: " + erro.message, true);
      return mostrarTela("telaInicio");
    }
  }
  estado.dados = dados;
  estado.segundos = (performance.now() - t0) / 1000;
  if (usaIA) {
    const ia = dados.log.find((l) => l.etapa === "IA");
    etapa("ia", ia && /indispon/i.test(ia.mensagem) ? "pulada" : "feita", ia ? ia.mensagem.slice(0, 90) : "");
  }
  etapa("regras", "ativa"); await esperar(500);
  const alertas = dados.itens.reduce((s, it) => s + it.alertas.filter((a) => a.severidade !== "Info").length, 0);
  etapa("regras", "feita", `${dados.resumo.linhas} linhas conferidas · ${alertas} alertas · ${dados.resumo.correcoes} correções aplicadas`);
  etapa("fila", "ativa"); await esperar(450);
  etapa("fila", "feita", `${dados.resumo.casos} casos para uma pessoa olhar`, `${estado.segundos.toFixed(1)} s`);
  await esperar(650);
  montarResultado();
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
  mostrarTela("telaResultado");
  mostrarAba("fila");
  atualizarKpis(true);
  montarFiltros();
  desenharTabela();
  montarCondicoes();
  desenharDocumento(true);
  const primeiro = d.casos[0];
  if (primeiro) abrirCaso(primeiro.id); else mostrarFim();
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

function atualizarKpis(animar = false) {
  const d = estado.dados;
  const ativos = itens().filter((it) => !it.excluido);
  const total = ativos.length;
  const auto = ativos.filter((it) => !it.revisar).length;
  const feitos = ativos.filter((it) => it.revisar && itemFeito(it)).length;
  const abertos = d.casos.filter((c) => !casoDecidido(c));
  const altas = abertos.filter((c) => c.severidade === ALTA).length;
  const aguardando = d.casos.filter((c) => estado.decisoes[c.id]?.decisao === "Pedir ao fornecedor").length;
  const pctAuto = total ? Math.round((100 * auto) / total) : 0;
  const minutosManual = Math.round((total * 30) / 60);
  $("#kpis").innerHTML = `
    <div class="kpi"><div class="kpi-n" data-n="${total}">${total}</div>
      <div class="kpi-rot">linhas produto × variação<br>lidas em <b>${estado.segundos.toFixed(1)} s</b> (à mão: ~${minutosManual} min*)</div></div>
    <div class="kpi"><div class="kpi-n" data-n="${pctAuto}" data-suf="%">${pctAuto}%</div>
      <div class="kpi-rot"><b>${auto}</b> aprovadas pelas regras, sem toque humano${feitos ? ` · <b>${feitos}</b> conferidas por você` : ""}</div>
      <div class="barra-auto"><i class="b-ok"></i><i class="b-feito"></i><i class="b-rev"></i></div></div>
    <div class="kpi ${abertos.length ? (altas ? "alerta" : "") : "ok"}"><div class="kpi-n" data-n="${abertos.length}">${abertos.length}</div>
      <div class="kpi-rot">${abertos.length ? `casos esperando você${altas ? ` · <b>${altas}</b> bloqueia o cadastro` : ""}` : `fila zerada${aguardando ? ` · <b>${aguardando}</b> aguardando o fornecedor` : ": planilha liberada"}`}</div></div>
    <div class="kpi"><div class="kpi-n" data-n="${d.resumo.correcoes}">${d.resumo.correcoes}</div>
      <div class="kpi-rot">correções do fornecedor aplicadas sozinhas, com o valor original guardado</div></div>`;
  if (animar) $$("#kpis .kpi-n").forEach((el) => contar(el, +el.dataset.n, el.dataset.suf || ""));
  requestAnimationFrame(() => {
    const [a, b, c] = $$("#kpis .barra-auto i");
    a.style.width = (100 * auto) / total + "%";
    b.style.width = (100 * feitos) / total + "%";
    c.style.width = (100 * (total - auto - feitos)) / total + "%";
  });
  const cont = $("#contFila");
  cont.textContent = abertos.length;
  cont.classList.toggle("zero", !abertos.length);
  $("#filaFeitos").textContent = d.casos.length - abertos.length;
  $("#filaTotal").textContent = d.casos.length;
  $("#filaBarra").style.width = d.casos.length ? (100 * (d.casos.length - abertos.length)) / d.casos.length + "%" : "100%";
  $("#kpis .kpi-rot").title = "*Estimativa para comparação: 30 segundos por linha para ler, digitar e conferir. A linha de base real sai do discovery.";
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

function decidir(c, decisao, valor = null, nome = "") {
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
  atualizarKpis();
  desenharTabela();
  montarCondicoes();
  marcarCaixasDocumento();
  const item = $(`#listaCasos [data-caso="${c.id}"]`);
  item && item.classList.add("feito");
  const proximo = proximoAberto(c.id);
  setTimeout(() => (proximo ? abrirCaso(proximo.id) : mostrarFim()), 520);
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
function mostrarFim() {
  estado.casoAtual = null;
  desenharListaCasos();
  const n = estado.dados.casos.length;
  const seg = Math.round((Date.now() - estado.inicioFila) / 1000);
  const aguardo = estado.dados.casos.filter((c) => estado.decisoes[c.id]?.decisao === "Pedir ao fornecedor").length;
  const tempo = seg >= 60 ? `${Math.floor(seg / 60)} min ${seg % 60} s` : `${seg} s`;
  $("#detalheCaso").innerHTML = `<div class="fim"><div class="fim-quadro"></div>
    <h3>Fila zerada.</h3>
    <p>${n ? `${n} casos decididos em ${tempo}. ` : "Nenhum caso precisou de revisão. "}${aguardo ? `${aguardo} ${aguardo > 1 ? "casos aguardam" : "caso aguarda"} o fornecedor e ${aguardo > 1 ? "ficam marcados" : "fica marcado"} na planilha; o resto está pronto para importar.` : "A planilha está pronta para importar."} Cada decisão fica registrada na aba Log.</p>
    <button class="btn btn-preto btn-grande" data-acao="baixar"><span class="btn-quadro"></span>Baixar planilha conferida</button></div>`;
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
    <div class="escada-barras">${barras}</div>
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
  if (!c || casoDecidido(c)) return;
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
      doItem.map((it) => `<div class="caixa ${classeCaixa(it)}" data-item="${it.id}" style="${posPct(it.caixa, p)}"></div>`).join("");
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
}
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
    (!q || `${it.codigo} ${it.produto} ${it.variacao}`.toLowerCase().includes(q)));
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
