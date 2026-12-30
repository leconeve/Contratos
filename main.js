import { calculate, panel } from "./valor-periodo.js";
import { reconcile, fiscal } from "./baixas.js";
let carteira = [],
  arquivo = [];
import { cruzar, carta } from "./portal.js";
let pending = [];
import {
  hoje,
  date,
  moeda as money,
  soma,
  compute,
  portfolio,
  portal,
  fonte,
  br,
  iso,
  due,
  round,
  num,
} from "./core.js";
import { mapa } from "./mapa.js";
import icons from "./icons.js";
const style = document.createElement("link");
style.rel = "stylesheet";
style.href = "./style.css";
document.head.append(style);
const $ = (s) => document.querySelector(s),
  root = $("#app"),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (x) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[x],
    );
const icon = (k, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[k] || ""}</svg>`;
const btn = (action, label, k = "", cls = "") =>
  `<button type="button" class="${cls}" data-do="${esc(action)}">${k ? icon(k) : ""}${label}</button>`;
const tag = (s, cl = "gray") => `<span class="tag ${cl}">${esc(s)}</span>`;
const link = (url, label) =>
  `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ${icon("external-link", 14)}</a>`;
const names = [
  "Visão geral",
  "Contratos",
  "Empenhos e pagamentos",
  "Abertura do exercício",
  "Alertas",
  "Relatórios",
  "Atualizações",
  "Dashboard",
  "Entregas",
];
const menus = [
  "panels-top-left",
  "files",
  "wallet",
  "calendar-days",
  "bell",
  "chart-column",
  "refresh-cw",
  "layout-dashboard",
  "database",
];
const months = "Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez".split(" ");
const abbr = (c) =>
  ({
    "002/2022": "Urbana-PE",
    "010/2022": "Provider Soluções",
    "018/2026": "Lavoro",
    "001/2023": "Skaios",
    "007/2022": "Limpservice",
    "006/2023": "Assert Serviços",
    "011/2024": "Gestão de Terceirização",
  })[c.no] ||
  c.company
    .replace(/ LTDA.*$/i, "")
    .toLowerCase()
    .replace(/(^| )\S/g, (m) => m.toUpperCase());
const opt = (v, t, s) =>
  `<option value="${esc(v)}" ${String(v) === String(s) ? "selected" : ""}>${esc(t)}</option>`;
const stages = [
  "Cadastro",
  "Aditivos",
  "Cálculo",
  "Financeiro",
  "Fontes e validação",
  "Valor e limites",
];
let db = {},
  cs = [],
  page = 7,
  q = "",
  filter = "",
  tab = 0,
  day = hoje(),
  year = +day.slice(0, 4) + (day.slice(5, 7) === "12" ? 1 : 0),
  active,
  raw = [],
  busy = false,
  offline = false,
  autoDay = true,
  checked = new Set(),
  prevDay = hoje();
let dialog = document.createElement("dialog");
document.body.append(dialog);
function toast(msg) {
  let e = document.createElement("div");
  e.className = "toast";
  e.textContent = msg;
  (dialog.open ? dialog : document.body).append(e);
  setTimeout(() => e.remove(), 5000);
}
const storageKey = location.pathname + "arpe-v1";
let published;
function maskCPF(value) {
  return typeof value === "string" ? value.replace(
    /(?<!\d)(?!\d{11}\.\d{6}[/])\d{3}[. ]?\d{3}[. ]?\d{3}[., -]?\d{2}(?!\d)/g,
    "***.***.***-**"
  ) : value;
}
async function api(payload) {
  if (!payload) {
    const res = await fetch("./base.json", {cache:"no-store"});
    if (!res.ok) throw Error("Base indisponível");
    published = await res.json();
  }
  const draft = JSON.parse(localStorage.getItem(storageKey) || "{}");
  const current = {...published,...draft};
  if (!payload) return current;
  const {key,rev,body} = payload;
  if ((current[key]?.rev || 0) !== rev) throw Error("Recarregue a página antes de editar.");
  draft[key] = {body,rev:rev+1,updated:new Date().toISOString()};
  localStorage.setItem(storageKey,JSON.stringify(draft));
  return draft[key];
}
function recalc() {
  raw = portfolio(db);
  cs = raw.map(c => {
    if (!c.valuation) return c;
    try {
      const v = c.valuation, r = calculate(v, year, day);
      const all = calculate(v, year);
      const current = r.from === v.period && day >= c.start && !c.changed &&
        c.start === v.start && Date.parse(c.end)+86400000 === Date.parse(all.until);
      if (!current) return {...c, valuationPending:true, total:null};
      return {...c, global:Number(r.full)/100, total:Number(r.due)/100,
        executed:Number(v.spent.replace(",",".")), measure:v.source,
        expectedAnnual:Number(all.annual)/100};
    } catch {return {...c, valuationPending:true, total:null}}
  });
  cs = compute(cs, year, day);
  for (const c of cs) {
    if (c.valuationPending || (c.valuation && c.gross !== c.expectedAnnual)) {
      c.status="Divergência";
      c.err.push(c.valuationPending ? "Revalidar período, execução e instrumentos em Valor e limites." :
        "Confira parcelas com o devido no exercício de " + money(c.expectedAnnual) + " em Valor e limites.");
      c.net=null;
    }
  }
  pending = cruzar(cs, db, day);
  reconcile(cs, db, day);
  carteira = cs;
  arquivo = cs.filter((c) => c.archive.closed);
  cs = cs.filter((c) => !c.archive.closed);
  for (const c of arquivo) checked.delete(c.key);
}
const alarmList = () =>
  cs
    .filter((c) => c.a.days <= 90)
    .sort(
      (a, b) =>
        (a.a.days < 0) - (b.a.days < 0) ||
        Math.abs(a.a.days) - Math.abs(b.a.days),
    );
const st = (c) =>
  tag(
    c.status,
    { Divergência: "red", Conferido: "green", Pendente: "gold" }[c.status],
  );
const clock = (v) =>
  v
    ? new Date(v).toLocaleString("pt-BR", {
        timeZone: "America/Recife",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "28/12/2026 • carga inicial";
function render() {
  recalc();
  root.innerHTML = `<aside><div class="brand"><img src="./favicon.svg" width="40" height="40" alt=""><div><b>ARPE</b><small>Gestão de contratos</small></div></div><nav>${[7, 0, 1, 2, 3, 4, 8, 5, 6].map((i) => (i === 7 ? "<h5>Gestão</h5>" : i === 4 ? "<h5>Monitoramento</h5>" : "") + btn("page:" + i, names[i] + (i === 4 ? "<em>" + alarmList().length + "</em>" : ""), menus[i], page === i ? "on" : "")).join("")}</nav><div class="foot">${icon("landmark", 21)}<div><strong>UG 410201</strong><small>Pernambuco · GAP</small></div></div></aside>
 <main><header>${btn("menu", icon("menu"), "", "hamb")}<span class="crumb">Gestão contratual ${icon("chevron-right", 15)} <b>${names[page]}</b></span><div class="tools"><label>Exercício<select id="year">${Array.from({ length: 16 }, (_, i) => opt(2020 + i, 2020 + i, year)).join("")}</select></label><label>Corte<input type="date" id="day" max="${hoje()}" value="${day}"></label>${btn("page:4", icon("bell", 21) + "<i></i>", "", "bell")}</div></header>
 <article>${offline ? '<div class="alert red">Base indisponível. Carga inicial em modo de consulta. Recarregue para editar.</div>' : '<div class="alert">Edições locais • Sem sincronização com o TCE <button data-do="exportbase">Exportar base</button> <button data-do="resetbase">Descartar edições locais</button></div>'}
 <div class="heading"><div><h1>${names[page]}</h1><p>${["Vigências e execução dos contratos da ARPE", "Consulte os instrumentos e a execução de cada contrato.", "Notas vinculadas e saldos até " + date(day), "Necessidade de empenho da GAP em " + year, "Vencimentos até 90 dias e divergências entre fontes", "Demonstrativos e documentos para conferência", "Consulta periódica ao Tome Conta e controle de alterações", "Contratos, prazos e planejamento orçamentário da GAP", "Entregas imediatas e arquivo financeiro"][page]}</p></div><div class="actions">${page === 6 ? btn("sync", busy ? "Consultando…" : "Atualizar agora", "refresh-cw", "primary") : page === 3 ? btn("request", "Gerar solicitação", "file-text", "primary") : btn("excel", "Exportar Excel", "download") + (page <= 1 || page === 7 ? btn("new", "Novo contrato", "plus", "primary") : "")}</div></div>
 ${[dashboard, () => tableBlock(), finance, opening, alarms, reports, settings, colorDashboard, entregas][page]()}</article></main>`;
}
function dashboard() {
  const rel = cs.filter((c) => c.start <= day && c.end >= day),
    a = alarmList(),
    due = cs.filter((c) => c.end.startsWith(String(year))),
    vals = months.map(
      (m, i) => due.filter((c) => +c.end.slice(5, 7) === i + 1).length,
    ),
    hi = Math.max(4, Math.ceil(Math.max(...vals) / 2) * 2);
  const cards = [
    [
      "Contratos vigentes",
      rel.length,
      cs.length + " na carteira",
      "files",
      "page:1",
    ],
    [
      "Valor dos contratos",
      money(soma(rel, (c) => c.global)),
      "Globais vigentes · TCE e cadastro",
      "wallet",
      "page:1",
    ],
    [
      "Vencem em 90 dias",
      a.filter((c) => c.a.days >= 0).length,
      a.filter((c) => c.a.days <= 30 && c.a.days >= 0).length +
        " nos próximos 30 dias",
      "calendar-clock",
      "page:4",
    ],
    [
      "Aditivos registrados",
      cs.reduce((n, c) => n + (c.tce?.[9].length || 0), 0),
      "Extratos do Tome Conta",
      "layers",
      "page:6",
    ],
  ];
  return `<div class="stats">${cards.map(([name, val, sub, k, act], i) => `<button class="stat s${i}" data-do="${act}"><span>${name}<u>${icon(k, 19)}</u></span><strong>${val}</strong><small>${sub}</small>${!i ? '<svg class="waves" viewBox="0 0 220 120">' + Array.from({ length: 17 }, (_, i) => '<path d="M0 ' + (90 + i * 4) + " Q80 " + (125 + i * 5) + " 140 " + (65 + i * 4) + "T250 " + (10 + i * 4) + '" stroke="white" stroke-opacity=".17" fill="none"/>').join("") + "</svg>" : ""}</button>`).join("")}</div>
 <div class="split"><section><div class="row"><h2>Vencimentos por mês</h2>${tag(String(year))}</div><div class="chart">${Array.from({ length: 5 }, (_, i) => `<div class="grid" style="bottom:${i * 25}%"><span>${(i * hi) / 4}</span></div>`).join("")}
 ${vals.map((v, i) => `<button data-do="month:${i + 1}" title="${months[i]} · ${v} contratos"><b style="height:${Math.max(1, (100 * v) / hi)}%"><span>${v || ""}</span></b><small>${months[i]}</small></button>`).join("")}</div><p class="legend"><i></i> ${due.length} contratos com término em ${year}</p></section>
 <section class="upcoming"><div class="row"><h2>Próximos vencimentos</h2>${btn("page:4", "Ver todos", "", "text")}</div>${
   a
     .filter((c) => c.a.days >= 0)
     .slice(0, 4)
     .map(upcoming)
     .join("") || "<p>Nenhum vencimento em até 90 dias.</p>"
 }</section></div>
 ${tableBlock()}`;
}
function upcoming(c) {
  return `<button class="due" data-do="open:${c.key}"><div class="cal"><b>${c.end.slice(-2)}</b>${months[+c.end.slice(5, 7) - 1]}</div><div class="fill"><strong>${esc(abbr(c))}</strong><small>${esc(c.no)}</small></div>${tag(c.a.days === 0 ? "Hoje" : c.a.days + " dias", c.a.level)}</button>`;
}
function tableBlock() {
  return `<section class="listing"><div class="row"><h2>${page === 3 ? "Planejamento da GAP" : "Carteira de contratos"}</h2><div class="actions"><div class="search">${icon("search")}<input id="search" value="${esc(q)}" placeholder="Buscar contrato ou empresa" aria-label="Buscar"></div><select id="filter" aria-label="Filtrar">${[["", "Todos"], ["short", "Até 90 dias"], ["active", "Vigentes"], ["year", "Vencem no exercício"], ["add", "Com aditivos"], ["Q1", "1º trimestre"], ["Q2", "2º trimestre"], ["Q3", "3º trimestre"], ["Q4", "4º trimestre"], ["after", "Após o exercício"], ["before", "Antes do exercício"], ["estimate", "Estimativas"], ["unknown", "Sem cálculo bruto"], ["Divergência", "Divergências"], ["Pendente", "Pendentes"], ["Conferido", "Conferidos"], ...months.map((m, i) => ["m" + (i + 1), m + " " + year])].map(([v, n]) => opt(v, n, filter)).join("")}</select></div></div><div id="table">${table()}</div></section>`;
}
const fold = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
function table() {
  let list = cs.filter(
    (c) =>
      fold(
        [
          c.no,
          c.company,
          c.cnpj,
          c.obj,
          c.sei,
          c.map?.[1],
          ...c.notes.map((n) => n.ne),
        ].join(" "),
      ).includes(fold(q)) &&
      (!filter ||
        filter === c.status ||
        otherFilters(c, filter) ||
        (filter === "short" && c.a.days <= 90) ||
        (filter === "active" && c.start <= day && c.end >= day) ||
        (filter === "m" + Number(c.end.slice(5, 7)) &&
          c.end.startsWith(String(year)))),
  );
  const opening = page === 3;
  return (
    grid(
      opening
        ? [
            "",
            "Contrato",
            "Contratada",
            "Bruto¹",
            "Cobertura",
            "A empenhar",
            "Conferência",
            "",
          ]
        : [
            "Contrato",
            "Contratada",
            "Fim da vigência",
            "Valor global",
            "Situação",
            "",
          ],
      list
        .map(
          (c) =>
            `<tr data-do="open:${c.key}">${opening ? '<td><input type="checkbox" aria-label="Selecionar ' + esc(c.no) + '" data-check="' + c.key + '" ' + (checked.has(c.key) ? "checked" : "") + "></td>" : ""}<td><b>${esc(c.no)}</b></td><td class="company"><strong>${esc(abbr(c))}</strong><small>${esc(c.obj || c.cnpj)}</small></td>${opening ? `<td>${money(c.gross)}</td><td>${money(c.cover)}</td><td><b>${money(c.net)}</b></td><td>${st(c)}</td>` : `<td>${date(c.end)}</td><td>${money(c.global)}</td><td>${tag(c.a.days > 90 ? (c.start > day ? "Futuro" : "Vigente") : c.a.label, c.a.level)}</td>`}<td>${btn("open:" + c.key, icon("chevron-right", 16), "", "bare")}</td></tr>`,
        )
        .join(""),
    ) +
    `<footer>${list.length} de ${cs.length} contratos ${opening ? " · ¹ Inclui estimativas sem conferência. Traço indica valor não apurado." : ""}</footer>`
  );
}
function grid(h, rows) {
  return `<div class="scroll"><table><thead><tr>${h.map((t) => "<th>" + t + "</th>").join("")}</tr></thead><tbody>${rows || `<tr><td colspan="${h.length}">Nenhum registro nesta seleção.</td></tr>`}</tbody></table></div>`;
}
function mini(pairs) {
  return (
    '<div class="mini">' +
    pairs
      .map(
        ([k, v]) =>
          `<div><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`,
      )
      .join("") +
    "</div>"
  );
}
function opening() {
  let confirmed = cs.filter((c) => c.status === "Conferido"),
    est = cs.filter(
      (c) =>
        c.gross > 0 &&
        c.status !== "Conferido" &&
        c.status !== "Sem necessidade",
    );
  return (
    mini([
      [
        "Líquido conferido",
        confirmed.length ? money(soma(confirmed, (c) => c.net)) : "Não apurado",
      ],
      [
        "Bruto preliminar · " + est.length + " contratos",
        money(soma(est, (c) => c.gross)),
      ],
      ["Sem cálculo bruto", cs.filter((c) => c.gross == null).length],
      ["Selecionados", checked.size],
    ]) +
    '<p class="notice">Selecione os contratos para gerar a minuta. Cada contrato gera uma minuta. Lacunas e valores não validados permanecem sinalizados.</p>' +
    tableBlock()
  );
}
function finance() {
  let notes = cs.flatMap((c) => c.nes.map((n) => ({ ...n, c })));
  return (
    painelPE(carteira, true) +
    `<h3>Lançamentos manuais</h3>${mini(["net", "liq", "paid", "pay"].map((k, i) => [["Empenhado líquido", "Liquidado", "Pago conciliado", "A pagar"][i], notes.length ? money(soma(notes, (n) => n[k])) : "Não apurado"]))}<section><h2>Execução acumulada</h2><p>Abra a ficha do contrato para incluir notas, liquidações e ordens bancárias. As referências do TCE ficam separadas até a conciliação.</p>${neGrid(notes)}</section><section><h2>Notas mencionadas nos extratos</h2>${grid(
      ["Contrato", "Contratada", "Referências sem conciliação"],
      cs
        .map((c) => {
          let refs = [
            ...new Set(
              [...(c.tce?.[9] || []).map((t) => t[3]), c.map?.[5] || ""]
                .join(" ")
                .match(/\d{4}NE\d+/gi) || [],
            ),
          ].filter((ne) => !c.notes.some((n) => n.ne === ne));
          return refs.length
            ? `<tr data-do="open:${c.key}:3"><td>${esc(c.no)}</td><td>${esc(abbr(c))}</td><td>${esc(refs.join(" · "))}</td></tr>`
            : "";
        })
        .join(""),
    )}</section>`
  );
}
function neGrid(ns) {
  return grid(
    [
      "NE",
      "Competência",
      "Líquido",
      "Liquidado",
      "Pago",
      "A liquidar",
      "A pagar",
      "",
    ],
    ns
      .map(
        (n, i) =>
          `<tr ${n.c ? 'data-do="open:' + n.c.key + ':3"' : ""}><td>${esc(n.ne)}</td><td>${esc(n.comp)}</td>${["net", "liq", "paid", "left", "pay"].map((k) => "<td>" + money(n[k]) + "</td>").join("")}<td>${
            n.c
              ? ""
              : edit(
                  "notes",
                  active.notes.findIndex((t) => t.ne === n.ne),
                )
          }</td></tr>`,
      )
      .join(""),
  );
}
function alarms() {
  let a = alarmList(),
    d = cs.filter((c) => c.err.length);
  return (
    mini([
      ["Vencidos", a.filter((c) => c.a.days < 0).length],
      ["0 a 15 dias", a.filter((c) => c.a.days >= 0 && c.a.days <= 15).length],
      ["16 a 30 dias", a.filter((c) => c.a.days > 15 && c.a.days <= 30).length],
      ["31 a 90 dias", a.filter((c) => c.a.days > 30).length],
    ]) +
    `<section><h2>Fim de vigência</h2>${a.map((c) => `<button class="due" data-do="open:${c.key}">${tag(c.a.label, c.a.level)}<b>${date(c.end)}</b><div class="fill">${esc(c.no + " · " + abbr(c))}</div>${icon("chevron-right")}</button>`).join("") || "<p>Nenhum prazo crítico.</p>"}</section><section><h2>Divergências · ${d.length}</h2>${d.map((c) => `<button class="due" data-do="open:${c.key}"><b>${esc(c.no)}</b><div class="fill">${esc(abbr(c))}<small>${esc(c.err.join(" · "))}</small></div>${icon("chevron-right")}</button>`).join("")}</section>`
  );
}
function reports() {
  return `<section><h2>Relatórios do exercício de ${year}</h2>${[
    [
      "excel",
      "Planilha de saldos e apostilamentos",
      "Nove abas com memória de cálculo e fórmulas.",
      "file-spreadsheet",
    ],
    [
      "summary",
      "Resumo executivo",
      "Valores confirmados, estimativas e providências.",
      "file-text",
    ],
    [
      "printalerts",
      "Relatório de alertas",
      "Vencimentos e divergências entre fontes.",
      "bell",
    ],
    [
      "page:3",
      "Solicitações de empenho",
      "Seleção de contratos para a GAP.",
      "clipboard-list",
    ],
    [
      "backup",
      "Cópia dos dados em JSON",
      "Carteira, fontes e registros de conferência.",
      "database",
    ],
  ]
    .map(
      ([a, n, p, k]) =>
        `<button data-do="${a}" class="due">${icon(k, 23)}<div class="fill"><strong>${n}</strong><small>${p}</small></div>${icon("chevron-right")}</button>`,
    )
    .join("")}</section>`;
}
function settings() {
  const log = db.log?.body,
    miss = mapa.filter((m) => !cs.some((c) => c.map?.[0] === m[0]));
  return `<section><h2>Publicação</h2><p>As edições ficam neste navegador. Para compartilhar, revise o arquivo exportado e substitua base.json no GitHub. Verifique se outra pessoa publicou mudanças antes de enviar. O site não consulta o TCE automaticamente.</p></section>
 <section><h2>Fontes da UG 410201</h2><p>${links()}</p><p>Os extratos não substituem a leitura dos instrumentos. Execução, pagamentos e saldo acumulado exigem conciliação documental. A carteira omite contratos com fim confirmado no TCE há mais de um ano, preservando as revisões.</p></section>
 <section><h2>Mapa sem vínculo na carteira · ${miss.length}</h2><p>Referências do mapa de 03/12/2026 para pesquisa. Fora dos totais. A ausência no filtro do TCE não comprova encerramento.</p>${grid(["Referência", "Contratada", "Fim no mapa"], miss.map((m) => `<tr><td>${esc(m[7])}</td><td>${esc(m[1])}</td><td>${date(iso(m[11], true))}</td></tr>`).join(""))}</section>`;
}
function links(c) {
  return [
    [c?.tce?.[0] || portal, "Tome Conta"],
    [fonte, "Mapa ARPE"],
    [
      "https://transparencia.pe.gov.br/despesas/menu-despesas/despesas-detalhadas/",
      "Despesas",
    ],
    [
      "https://transparencia.pe.gov.br/despesas/menu-despesas/pagamentos/",
      "Pagamentos",
    ],
    ["https://pncp.gov.br/", "PNCP"],
    ["https://www.peintegrado.pe.gov.br/", "PE-Integrado"],
    ["https://www.cepe.com.br/", "CEPE"],
  ]
    .map((x) => link(...x))
    .join(" &nbsp; ");
}

const edit = (k, i) => btn("form:" + k + ":" + i, "Editar", "pencil", "text");
function modal(title, body, cls = "") {
  dialog.className = cls;
  dialog.innerHTML = `<div class="row top"><h2>${esc(title)}</h2>${btn("close", icon("x"), "", "bare")}</div><div class="inner">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function detail() {
  const c = carteira.find((x) => x.key === active.key);
  active = raw.find((x) => x.key === c.key);
  const m = c.map,
    t = c.tce;
  let intro = `${c.archive.immediate ? '<div class="notice">Entrega imediata · ' + esc(c.archive.reason) + " · " + esc(c.archive.why) + "</div>" : ""}<h2>${esc(c.company)}</h2><p>${esc(c.cnpj)} · ${esc(c.obj || "Objeto pendente")}</p>
 ${c.a.days <= 90 ? `<div class="alert ${c.a.level}">${icon("bell")}<b>Fim de vigência · ${date(c.end)} · ${c.a.label}</b></div>` : ""}
 <div class="tabs">${stages.map((s, i) => btn("tab:" + i, s, "", tab === i ? "on" : "")).join("")}</div>`;
  const head = (title, k) =>
    `<div class="row"><h3>${title}</h3>${btn("form:" + k, "Adicionar", "plus", "text")}</div>`;
  const entries = (k, fn) =>
    c[k]
      .map(
        (x, i) => `<div class="entry"><div>${fn(x)}</div>${edit(k, i)}</div>`,
      )
      .join("");
  let body;
  if (!tab)
    body = `${mini([
      ["Início", date(c.start)],
      ["Fim", date(c.end)],
      [c.valuation && !c.valuationPending ? "Integral vigente" : "Global informado", money(c.global)],
      ["Cálculo " + year, money(c.net)],
    ])}
 ${c.err.length ? '<div class="alert red">' + esc(c.err.join(" · ")) + "</div>" : ""}
 <div class="row"><h3>Conferência das fontes</h3>${st(c)}</div>
 ${grid(["Origem", "Fim", "Mensalidade", "Global"], `<tr><td>${t ? "Tome Conta" : "Cadastro"}</td><td>${date(c.end)}</td><td>—</td><td>${money(active.global)}</td></tr>${m ? `<tr><td>Mapa ARPE</td><td>${date(iso(m[11], true))}</td><td>${esc(m[14])}</td><td>${esc(m[15])}</td></tr>` : ""}`)}
 ${cenarios(c)}<p>${links(c)}</p><p>${esc(c.wait.join(" · "))}</p>
 <h3>Informações contratuais</h3><p>Processo SEI · ${esc(c.sei || "Pendente")}<br>Licitação · ${esc(c.proc || "—")}<br>Modalidade · ${esc(c.mod || "—")}<br>Gestor no mapa · ${esc(m?.[17] || "—")}<br>Fiscal no mapa · ${esc(m?.[18] || "—")}</p>
 ${btn("form:base", "Editar cadastro", "pencil")} ${c.archive.closed ? "" : btn("individual", "Minuta de empenho", "file-text", "primary")}`;
  if (tab === 1)
    body =
      head("Instrumentos conferidos", "terms") +
      entries("terms", (x) =>
        esc([x.type, x.ref, date(x.signed), x.source].join(" · ")),
      ) +
      `<h3>Tome Conta · ${t?.[9].length || 0} alterações</h3><p>Datas e valores do extrato. Cada registro exige análise do efeito financeiro antes de alterar o cálculo.</p>` +
      (t?.[9] || [])
        .slice()
        .sort((a, b) => iso(b[1]).localeCompare(iso(a[1])))
        .map(
          ([n, d, v, s, x]) =>
            `<div class="instrument"><b>${esc(n)} · ${esc(d)}</b> ${tag(x || "Sem valor informado")}<small>Vigência · ${esc(v)}</small><p>${esc(s.replace(/&[lr]dquo;/g, '"').replace(/&ndash;/g, "–"))}</p></div>`,
        )
        .join("");
  if (tab === 2)
    body = `${mini([
      ["Bruto " + year, money(c.gross)],
      ["Cobertura", money(c.cover)],
      ["Líquido", money(c.net)],
      ["Saldo contratual", money(c.balance)],
    ])}${head("Parcelas e preços", "items")}<p>Ao mudar o preço, encerre o trecho anterior na véspera do efeito financeiro e cadastre o novo preço no mesmo grupo. Use códigos distintos para vincular a cobertura de cada trecho.</p>${c.mem.map((x, i) => `<div class="entry"><div><b>${esc(x.key)} · ${esc(x.type)} · ${money(x.price)}</b><p>${date(x.begin)} a ${date(x.finish)}<br>${x.from ? date(x.from) + " a " + date(x.to) + " · " + (x.type === "Mensal" ? x.months + " meses e " + x.days + " dias" : "Saldo " + money(x.remaining)) : "Fora do exercício"} · Bruto ${money(x.gross)}${x.retro != null ? " · Retroativo incluído " + money(x.retro) : ""}<br>Cobertura ${money(x.cover)} · Excesso ${money(x.excess)} · Líquido ${money(x.net)}</p><small>${esc(x.source)}</small></div>${edit("items", i)}</div>`).join("")}<p>Insuficiência contratual · ${money(c.gap)}</p>${btn("form:base", "Informar saldo e medição", "pencil")}`;
  if (tab === 3)
    body =
      painelPE([c]) +
      head("Notas de empenho", "notes") +
      neGrid(c.nes) +
      head("Movimentos e ordens bancárias", "mov") +
      entries("mov", (x) =>
        esc(
          [
            x.ne,
            x.doc,
            x.nf || fiscal(x.source || ""),
            date(x.date),
            x.type,
            money(x.value),
          ].join(" · "),
        ),
      ) +
      "<p>Informe pagamentos líquidos e retenções separadamente. Se usar o empenhado líquido do portal, reforços e anulações ficam apenas no histórico.</p>";
  if (tab === 4)
    body = `${cenarios(c)}<p>${links(c)}</p>${head("Documentos e fontes", "docs")}${entries("docs", (x) => esc([x.source, x.read, date(x.date)].join(" · ")))}${head("Pendências", "issues")}${entries("issues", (x) => esc([x.name, x.risk, x.status].join(" · ")))}<h3>Revisão de ${year}</h3><p>${esc([...c.err, ...c.wait].join(" · ") || c.status)}</p>${btn("form:review", "Registrar conferência", "circle-check", "primary")}`;
  if (tab === 5) body = '<div id="valorCt"></div>';
  modal("Contrato " + c.no, intro + body, "drawer");
  if (tab === 5) panel(dialog.querySelector("#valorCt"), active, year, day, v=>save(v,"valuation"), esc);
}
const basic =
  "no|Contrato*;delivery|Entrega|Automática,Imediata,Manter ativo;company|Contratada*;cnpj|CNPJ*;obj|Objeto|area;sei|Processo SEI;docCt|Doc. SEI do contrato;docAd|Doc. SEI do aditivo vigente;proc|Processo licitatório;mod|Modalidade;start|Início*|date;end|Fim*|date;original|Valor original|num;global|Global da vigência|num;total|Contratado acumulado atualizado|num;executed|Execução comprovada acumulada|num;measure|Critério e serviços ainda não liquidados|area;link|Link do contrato no Tome Conta|url";
const fields = {
  base: basic,
  terms:
    "ref|Número do instrumento*;type|Instrumento|Contrato,Aditivo,Apostilamento,Reajuste,Repactuação,Rerratificação,Reequilíbrio,Prorrogação,Supressão;sw|Efeito|Informativo,Incremental,Global atualizado,Nova vigência;signed|Assinatura*|date;from|Início*|date;to|Fim*|date;effect|Efeitos financeiros|date;before|Valor anterior|num;after|Valor atualizado|num;delta|Impacto incremental|signed;source|Fundamentação e documento*|area",
  items:
    "key|Código da parcela*;type|Tipo|Mensal,Consumo,Limite,Eventual;group|Grupo de preços;fullMonth|Cobrar cada mês iniciado por inteiro conforme instrumento|check;from|Início dos efeitos*|date;to|Fim*|date;signed|Assinatura|date;price|Mensalidade ou preço unitário|num;oldPrice|Mensalidade anterior para retroativo|num;divisor|Divisor comercial (padrão 30)|num;source|Instrumento e cláusula*|area;qty|Quantidade ou limite financeiro|num;add|Acréscimos|num;sub|Supressões|num;used|Consumo efetivo acumulado|num;year|Ano da previsão|num;forecast|Consumo futuro previsto (R$)|num;spent|Consumo anual já feito sem cobertura (R$)|num;basis|Fundamento da previsão anual|area;estimated|Estimativa a validar|check",
  notes:
    "ne|Número da NE*;date|Emissão*|date;comp|Competência da obrigação*|month;kind|Classificação|Ordinária,Restos a pagar,DEA;original|Valor original|num;net|Líquido já apurado no portal|num;item|Código da parcela coberta|items;cover|Cobertura aplicável (R$)|num;sei|Processo SEI;ref|Instrumento;source|Histórico e fonte*|area",
  mov: "ne|Empenho*|notes;doc|Documento*;nf|Nota fiscal conforme histórico da OB;date|Data*|date;comp|Competência*|month;type|Movimento|Reforço,Anulação,Liquidação,Estorno de liquidação,OB,Estorno de OB,Retenção;value|Valor*|num;source|Histórico e fonte*|area",
  docs: "source|Fonte ou documento SEI*;url|Link|url;page|Cláusulas e páginas;date|Consulta*|date;read|Leitura|Extrato consultado,Íntegra lida,Indisponível;notes|Filtros, origem e limitações|area",
  issues:
    "name|Ocorrência*;value|Valor|num;risk|Risco|Médio,Alto,Baixo;action|Providência e documento necessário*|area;status|Situação|Aberta,Resolvida",
  review:
    "reason|Como foram resolvidas as divergências e quais documentos sustentam os valores?*|area;verified|Li todas as íntegras e conferi vigências, reajustes, medição e cobertura do exercício, inclusive eventual ausência de empenhos.*|check",
};
const labels = {
  base: "Cadastro",
  terms: "Instrumento",
  items: "Parcela de cálculo",
  notes: "Nota de empenho",
  mov: "Movimento",
  docs: "Fonte documental",
  issues: "Pendência",
  review: "Conferência",
};
function form(k, index) {
  const old = index != null ? active[k][index] : k === "base" ? active : {};
  if (k === "mov" && !active.notes.length)
    return toast("Cadastre a nota de empenho primeiro.");
  let html = fields[k]
    .split(";")
    .map((f) => {
      const [n, title, t = "text"] = f.split("|"),
        v =
          old[n] ??
          (n === "year" ? year : k === "docs" && n === "date" ? day : "");
      const props = `name="${n}" ${title.endsWith("*") ? "required" : ""} ${k === "base" && active.tce && ["no", "cnpj", "start", "end", "global"].includes(n) ? "readonly" : ""}`;
      let options =
        t === "items"
          ? ["", ...active.items.map((x) => x.key)]
          : t === "notes"
            ? active.notes.map((x) => x.ne)
            : t.split(",");
      const input =
        t === "area"
          ? `<textarea ${props}>${esc(v)}</textarea>`
          : t === "check"
            ? `<input type="checkbox" ${props} ${v ? "checked" : ""}>`
            : t.includes(",") || ["items", "notes"].includes(t)
              ? `<select ${props}>${options.map((o) => opt(o, o || "Sem vínculo", v)).join("")}</select>`
              : `<input type="${["num", "signed"].includes(t) ? "number" : t}" ${props} ${t === "num" ? 'min="0"' : ""} step="any" value="${esc(v)}">`;
      return `<label class="${["area", "check"].includes(t) ? "full " + t : ""}" data-field="${n}">${title}${input}</label>`;
    })
    .join("");
  modal(
    labels[k] + " · " + (active.no || "Novo contrato"),
    `<form id="edit"><div class="form">${html}</div><p id="error"></p><div class="actions"><button class="primary">Salvar</button>${btn("cancel", "Cancelar")}${index != null ? btn("remove:" + k + ":" + index, "Excluir", "trash-2", "text") : ""}</div></form>`,
    "drawer",
  );
  const el = $("#edit");
  if (k === "items") {
    const adjust = () => {
      let m = el.elements.namedItem("type").value === "Mensal";
      for (let n of [
        "qty",
        "add",
        "sub",
        "used",
        "year",
        "forecast",
        "spent",
        "basis",
      ])
        el.elements[n].parentElement.hidden = m;
    };
    el.elements.namedItem("type").onchange = adjust;
    adjust();
  }
  el.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(el)),
      c = structuredClone(active);
    for (let field of el.elements) {
      if (field.type === "number") d[field.name] = num(field.value);
      if (field.type === "checkbox") d[field.name] = field.checked;
    }
    const error = (s) => ($("#error").textContent = s);
    if (d.start > d.end || d.from > d.to) return error("Período invertido.");
    if (k === "base") {
      if (raw.some((t) => t.no === d.no && t.key !== c.key))
        return error("Contrato já cadastrado.");
      Object.assign(c, d);
    } else if (k === "review") {
      if (
        !c.docs.some((x) => x.read === "Íntegra lida") ||
        c.docs.some((x) => x.read !== "Íntegra lida" || x.date > day)
      )
        return error("Registre a leitura das íntegras antes da conferência.");
      Object.assign(c, d, { year, review: day });
    } else {
      if (k === "items" && d.type === "Mensal")
        for (const name of [
          "qty",
          "add",
          "sub",
          "used",
          "year",
          "forecast",
          "spent",
          "basis",
        ])
          d[name] = null;
      if (
        k === "items" &&
        ((d.type !== "Limite" && d.price == null) ||
          d.divisor === 0 ||
          c.items.some((x, i) => x.key === d.key && i !== index))
      )
        return error("Informe preço e divisor válidos e código único.");
      if (k === "notes") {
        d.ne = d.ne.trim().toUpperCase();
        if (
          !/^\d{4}NE\d+$/.test(d.ne) ||
          !d.ne.startsWith(d.date.slice(0, 4)) ||
          (d.original == null && d.net == null)
        )
          return error("Confira o número, ano da emissão e valor da nota.");
        if (
          raw.some((t) =>
            t.notes.some(
              (n, i) => n.ne === d.ne && (t.key !== c.key || index !== i),
            ),
          )
        )
          return error("Essa nota já foi registrada.");
        if (
          index != null &&
          old.ne !== d.ne &&
          c.mov.some((m) => m.ne === old.ne)
        )
          return error("Nota com movimentos vinculados.");
      }
      if (
        k === "mov" &&
        (c.mov.some(
          (x, i) =>
            i !== index &&
            x.doc === d.doc &&
            x.type === d.type &&
            x.ne === d.ne,
        ) ||
          d.date < c.notes.find((n) => n.ne === d.ne).date)
      )
        return error("Movimento duplicado ou anterior à NE.");
      c[k][index ?? c[k].length] = d;
    }
    await save(c, k);
  };
}
async function save(c, k) {
  if (offline) return toast("Sem conexão com a base.");
  if (k !== "review") c.review = "";
  const key = "ct-" + c.key,
    rev = c.version || 0;
  c = JSON.parse(JSON.stringify(c,(_,value)=>maskCPF(value)));
  c.stamp = db["tce-" + c.key]?.rev || 0;
  for (let field of ["map", "tce", "changed", "version"]) delete c[field];
  try {
    db[key] = await api({ key, rev, body: c });
    render();
    active = raw.find((x) => x.key === c.key);
    detail();
    toast("Salvo neste navegador.");
  } catch (e) {
    toast(e.message);
  }
}
function download(name, b, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([b], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function report(kind, li = cs) {
  return relatorio(kind, li);
}
document.addEventListener("click", async (e) => {
  if (e.target.dataset.check) return;
  const el = e.target.closest("[data-do]");
  if (!el) return;
  const [a, b, j] = el.dataset.do.split(":"),
    i = j == null ? undefined : +j;
  if (a === "group") {
    page = ["estimate", "unknown", "Conferido"].includes(b) ? 3 : 1;
    filter = b;
    q = "";
    render();
    scrollTo(0, 0);
  }
  if (a === "menu") return $("aside").classList.toggle("visible");
  if (a === "page" || a === "month") {
    page = a === "month" ? 1 : +b;
    q = "";
    filter = a === "month" ? "m" + b : "";
    render();
    scrollTo(0, 0);
  }
  if (a === "close") dialog.close();
  if (a === "open") {
    active = raw.find((c) => c.key === b);
    tab = i || 0;
    detail();
  }
  if (a === "tab") {
    tab = +b;
    detail();
  }
  if (a === "new") {
    active = {
      key: "local" + crypto.randomUUID(),
      items: [],
      notes: [],
      mov: [],
      issues: [],
      terms: [],
      docs: [],
      div: [],
    };
    tab = 0;
    form("base");
  }
  if (a === "form") form(b, i);
  if (a === "cancel") active.no ? detail() : dialog.close();
  if (a === "remove" && confirm("Retirar o registro da ficha?")) {
    const c = structuredClone(active);
    if (b === "notes" && c.mov.some((m) => m.ne === c.notes[i].ne))
      return toast("Nota com movimentos vinculados.");
    c[b].splice(i, 1);
    await save(c, b);
  }
  if (a === "individual")
    report(
      "request",
      cs.filter((c) => c.key === active.key),
    );
  if (a === "request")
    report(
      a,
      cs.filter((c) => checked.has(c.key)),
    );
  if (["summary", "printalerts"].includes(a)) report(a);
  if (a === "print") window.print();
  if (a === "copy") {
    try {
      await navigator.clipboard.writeText(
        Array.from(dialog.querySelectorAll("pre"), (x) => x.innerText).join(
          "\n\n",
        ),
      );
      toast("Texto copiado.");
    } catch {
      toast("Selecione o texto para copiar.");
    }
  }
  if (a === "txt")
    download(
      "GAP_" + year + ".txt",
      Array.from(dialog.querySelectorAll("pre"), (x) => x.innerText).join(
        "\n\n",
      ),
      "text/plain",
    );
  if (a === "backup")
    download(
      "ARPE_" + day + ".json",
      JSON.stringify({ db, raw }, null, 2),
      "application/json",
    );
  if (a === "excel") {
    try {
      let { workbook } = await import("./excel.js");
      download(
        "ARPE_Controle_de_Saldos_e_Apostilamentos_" + year + ".xlsx",
        workbook(page === 8 ? arquivo : cs, year, day),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
    } catch {
      toast("Erro ao gerar o Excel. Verifique a conexão.");
    }
  }
  if (a === "exportbase") download("base.json",JSON.stringify(db,(_,value)=>maskCPF(value),2),"application/json");
  if (a === "resetbase" && confirm("Descartar as alterações locais e carregar a versão publicada?")) {
    localStorage.removeItem(storageKey);
    location.reload();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    q = e.target.value;
    $("#table").innerHTML = table();
  }
});
document.addEventListener("change", (e) => {
  let el = e.target;
  if (el.id === "filter") {
    filter = el.value;
    $("#table").innerHTML = table();
  }
  if (el.id === "year" || el.id === "day") {
    year = +$("#year").value;
    day = $("#day").value || hoje();
    if (day > hoje()) day = hoje();
    autoDay = day === hoje();
    checked.clear();
    filter = "";
    render();
  }
  if (el.dataset.check) {
    el.checked
      ? checked.add(el.dataset.check)
      : checked.delete(el.dataset.check);
    $(".mini div:last-child strong").textContent = checked.size;
  }
});
async function init() {
  try {
    db = await api();
  } catch {
    offline = true;
  }
  render();

  setInterval(() => {
    if (dialog.open) return;
    if (prevDay !== hoje()) {
      prevDay = hoje();
      if (autoDay) day = prevDay;
      render();
    }

  }, 60000);
}
init();

function otherFilters(c, k) {
  const y = +c.end.slice(0, 4);
  return (
    (k === "year" && y === year) ||
    (k === "add" && c.tce?.[9]?.length) ||
    (k === "before" && y < year) ||
    (k === "after" && y > year) ||
    (k === "Q" + Math.ceil(+c.end.slice(5, 7) / 3) && y === year) ||
    (k === "estimate" &&
      c.gross > 0 &&
      !["Conferido", "Sem necessidade"].includes(c.status)) ||
    (k === "unknown" && c.gross == null)
  );
}
function colorDashboard() {
  const arr = cs.filter((c) => c.start <= day && c.end >= day),
    a = alarmList(),
    count = (k) => cs.filter((c) => otherFilters(c, k)).length;
  const palette = [
    "#0d9d82",
    "#5573e5",
    "#975bd8",
    "#ed8a3c",
    "#eb5870",
    "#4baad6",
  ];
  const data = months.map(
    (n, i) =>
      cs.filter(
        (c) => c.end.startsWith(year + "-") && +c.end.slice(5, 7) === i + 1,
      ).length,
  );
  const hi = Math.max(4, Math.ceil(Math.max(...data) / 2) * 2);
  const cards = [
    [
      "Contratos vigentes",
      arr.length,
      "files",
      "group:active",
      "Total na carteira · " + cs.length,
    ],
    [
      "Valor vigente",
      money(soma(arr, (c) => c.global)),
      "wallet",
      "group:active",
      "Cálculo aplicado ou global cadastrado",
    ],
    [
      "Vencem em 90 dias",
      a.filter((c) => c.a.days >= 0).length,
      "calendar-clock",
      "page:4",
      a.filter((c) => c.a.days >= 0 && c.a.days <= 30).length +
        " em até 30 dias",
    ],
    [
      "Alterações no TCE",
      cs.reduce((v, c) => v + (c.tce?.[9]?.length || 0), 0),
      "layers",
      "group:add",
      count("add") + " contratos com alterações",
    ],
  ];
  let sum = 0;
  const groups = ["Q1", "Q2", "Q3", "Q4", "before", "after"]
    .map((k, i) => {
      let n = count(k),
        from = sum;
      sum += (n / Math.max(1, cs.length)) * 100;
      return {
        k,
        n,
        label:
          i < 4
            ? i + 1 + "º trimestre"
            : i === 4
              ? "Antes de " + year
              : "Após " + year,
        css: palette[i] + " " + from + "% " + sum + "%",
      };
    })
    .filter((g) => g.n);
  const notes = carteira.flatMap((c) => c.portal),
    net = soma(notes, (n) => n.net);
  const stCounts = [
    "Conferido",
    "Pendente",
    "Divergência",
    "Sem necessidade",
  ].map((s) => cs.filter((c) => c.status === s).length);
  const statusColors = ["#0d9d82", "#f2a542", "#e35b6d", "#8797a0"];
  const confirmed = cs.filter((c) => c.status === "Conferido");
  return `<div class="stats vivid">${cards.map(([label, value, k, act, caption], i) => `<button data-do="${act}" class="stat s${i}"><span>${label}<u>${icon(k, 20)}</u></span><strong>${value}</strong><small>${caption}</small><svg class="waves" viewBox="0 0 220 120">${Array.from({ length: 14 }, (_, j) => `<path d="M0 ${95 + j * 4} Q85 ${132 + j * 5} 148 ${64 + j * 4}T250 ${10 + j * 4}" fill="none" stroke="white" stroke-opacity=".18"/>`).join("")}</svg></button>`).join("")}</div>
 <div class="split vividChart"><section><div class="row"><h2>Vencimentos por mês</h2>${btn("group:year", count("year") + " em " + year, "", "text")}</div>
 <div class="chart">${[0, 1, 2, 3, 4].map((i) => `<div class="grid" style="bottom:${i * 25}%"><span>${(i * hi) / 4}</span></div>`).join("")}
 ${data.map((n, i) => `<button data-do="month:${i + 1}" title="${months[i]} · ${n} contratos"><b style="background:${palette[Math.floor(i / 3)]};height:${(n * 100) / hi}%"><span>${n || ""}</span></b><small>${months[i]}</small></button>`).join("")}</div></section>
 <section><div class="row"><h2>Vigências por trimestre</h2>${tag(year, "blue")}</div><div class="circleBox"><button class="donut" data-do="page:1" style="background:conic-gradient(${groups.map((g) => g.css).join(",") || "#ddd 0% 100%"})"><span><b>${cs.length}</b>Contratos</span></button><div class="keys">${groups.map((g) => `<button data-do="group:${g.k}"><i style="background:${g.css.split(" ")[0]}"></i>${g.label}<strong>${g.n}</strong></button>`).join("")}</div></div></section></div>
 <div class="split vividChart"><section class="upcoming"><div class="row"><h2>Próximos vencimentos</h2>${btn("page:4", "Ver alertas", "", "text")}</div>${
   a
     .filter((c) => c.a.days >= 0)
     .slice(0, 4)
     .map(upcoming)
     .join("") || "<p>Sem vencimentos em 90 dias.</p>"
 }</section>
 <section><div class="row"><h2>Abertura do exercício</h2>${btn("page:3", "Planejar", "", "text")}</div>
 <div class="stripe">${stCounts.map((n, i) => `<div style="background:${statusColors[i]};width:${(n / cs.length) * 100}%"></div>`).join("")}</div>
 <div class="keys wide">${["Conferido", "Pendente", "Divergência", "Sem necessidade"].map((s, i) => (stCounts[i] ? `<button data-do="group:${s}"><i style="background:${statusColors[i]}"></i>${s}<strong>${stCounts[i]}</strong></button>` : "")).join("")}</div>
 <div class="planning">${
   btn(
     "group:estimate",
     "Bruto preliminar <b>" +
       money(
         soma(
           cs.filter((c) => otherFilters(c, "estimate")),
           (c) => c.gross,
         ),
       ) +
       "</b>",
   ) +
   btn(
     "group:Conferido",
     "Líquido confirmado <b>" +
       (confirmed.length ? money(soma(confirmed, (c) => c.net)) : "A apurar") +
       "</b>",
   ) +
   btn("group:unknown", "Sem cálculo bruto <b>" + count("unknown") + "</b>")
 }</div></section></div>
 <section><div class="row"><h2>Portal PE · execução vinculada por ano de emissão</h2>${btn("page:2", "Conferir notas", "", "text")}</div>${notes.length ? ["net", "liq", "paid"].map((k, i) => `<button class="bars" data-do="page:2">${["Empenhado", "Liquidado", "Pago"][i]}<span><b style="width:${Math.min(100, Math.max(0, (100 * soma(notes, (n) => n[k])) / Math.max(1, net)))}%;background:${palette[i]}"></b></span>${money(soma(notes, (n) => n[k]))}</button>`).join("") : "<p>Os totais serão exibidos após a conciliação das notas, liquidações e ordens bancárias.</p>"}</section>`;
}

function painelPE(list, all = false) {
  const rows = list
    .flatMap((c) => c.portal.map((n) => ({ ...n, c })))
    .sort((a, b) => b.ne.localeCompare(a.ne));
  const total = (rs, k) => (rs.length ? money(soma(rs, (n) => n[k])) : "—");
  const table = grid(
    ["Contrato", "NE", "Empenhado", "Liquidado", "Pago", "Histórico"],
    rows
      .map(
        (n) =>
          `<tr><td>${esc(n.c.no)}</td><td>${esc(n.ne)}<small>${n.kind}</small></td><td>${money(n.net)}</td><td>${money(n.liq)}</td><td>${money(n.paid)}</td><td><details><summary>${esc(n.link)}</summary><p style="white-space:normal;width:310px">${esc(n.hist)}</p>${link(n.url, "CSV estadual")}</details></td></tr>`,
      )
      .join(""),
  );
  return `<section><div class="row"><h2>Portal da Transparência · PE</h2>${tag(rows.length + " notas vinculadas", "green")}</div>
 <p>Despesas Detalhadas · UG 410201 · posição por ano de emissão. Vínculo por CNPJ e número do contrato ou NE documentada. Valores publicados, sujeitos à conferência das OBs.</p>
 ${grid(
   ["Base", "NEs", "Empenhado", "Liquidado", "Pago"],
   [...new Set(rows.map((n) => n.ano))]
     .map((y) => {
       let r = rows.filter((n) => n.ano === y),
         dt = r[0].dt;
       return `<tr><td>${link(r[0].url, dt.slice(6) + "/" + dt.slice(4, 6) + "/" + y)}</td><td>${r.length}</td><td>${total(r, "net")}</td><td>${total(r, "liq")}</td><td>${total(r, "paid")}</td></tr>`;
     })
     .join(""),
 )}
 ${obTable(list, all)}<details><summary>Consultar notas e históricos</summary>${table}</details>
 ${all ? `<details><summary>Sem vínculo seguro · ${pending.length} notas fora dos totais</summary>${grid(["NE", "CNPJ", "Valor", "Histórico"], pending.map((r) => `<tr><td>${esc(r.ne)}</td><td>${esc(r.doc)}</td><td>${money(r.net)}</td><td style="white-space:normal">${esc(r.hist)}</td></tr>`).join(""))}</details>` : ""}</section>`;
}
function relatorio(kind, li) {
  if (!li.length) return toast("Selecione pelo menos um contrato.");
  const actions =
    btn("print", "Imprimir / PDF", "printer", "primary") +
    btn("copy", "Copiar", "copy") +
    btn("txt", "Salvar texto", "download");
  if (kind === "request") {
    let ready = li.filter((c) => c.gross !== 0 && c.net !== 0);
    if (!ready.length)
      return toast("Nenhuma necessidade no exercício selecionado.");
    modal(
      "Solicitações de empenho · " + year,
      `<div class="actions">${actions}</div><p>Uma minuta por contrato. Documentos SEI são editáveis no cadastro. ${li.length - ready.length} sem necessidade no período.</p>${ready.map((c) => `<div class="letter"><div class="notice">${esc(c.no)} · ${st(c)} · Bruto ${money(c.gross)} · Cobertura ${money(c.cover)} · Líquido ${money(c.net)}${cenarios(c)}</div><pre>${esc(carta(c, year))}</pre></div>`).join("")}`,
    );
    return;
  }
  const ls = kind === "summary" ? li : alarmList();
  modal(
    kind === "summary" ? "Resumo executivo" : "Calendário de vencimentos",
    `<div class="actions">${actions
      .split("<button")
      .slice(1, 2)
      .map((s) => "<button" + s)
      .join(
        "",
      )}</div><div class="paper"><h2>ARPE · UG 410201 · ${year}</h2><p>Corte em ${date(day)} · ${ls.length} contratos</p>${
      kind === "summary"
        ? mini([
            ["Conferidos", li.filter((c) => c.status === "Conferido").length],
            ["Divergências", li.filter((c) => c.err.length).length],
            ["Bruto não apurado", li.filter((c) => c.gross == null).length],
            [
              "Líquido confirmado",
              li.some((c) => c.status === "Conferido")
                ? money(
                    soma(
                      li.filter((c) => c.status === "Conferido"),
                      (c) => c.net,
                    ),
                  )
                : "A apurar",
            ],
          ])
        : ""
    }
 ${grid(["Contrato", "Empresa", "Vigência", kind === "summary" ? "Bruto previsto" : "Prazo", "Providência"], ls.map((c) => `<tr><td>${esc(c.no)}</td><td>${esc(abbr(c))}</td><td>${date(c.end)}</td><td>${kind === "summary" ? money(c.gross) : esc(c.a.label)}</td><td>${esc(c.err[0] || c.wait[0] || c.status)}</td></tr>`).join(""))}</div>`,
  );
}
function cenarios(c) {
  if (c.no !== "007/2022" || year !== 2027 || c.end !== "2027-09-14") return "";
  return "<p>O pedido de 2026 considerou nove mensalidades de R$ 280,15. A NE 2026NE000028 registra R$ 2.521,35. Em 2027, com R$ 292,60 por mês, oito meses e 14/30 resultam em R$ 2.477,35. Nove serviços integrais resultariam em R$ 2.633,40. Confira a medição de setembro no contrato antes de selecionar o critério.</p>";
}

function entregas() {
  const renderRows = (list) =>
    grid(
      [
        "Contrato",
        "Empresa",
        "Fim",
        "Liquidado",
        "Global − liquidado",
        "NE a liquidar",
        "A pagar",
        "Motivo",
      ],
      list
        .map(
          (c) =>
            `<tr data-do="open:${c.key}"><td>${esc(c.no)}</td><td class="company"><strong>${esc(abbr(c))}</strong></td><td>${date(c.end)}</td><td>${money(c.archive.liq)}</td><td>${money(c.archive.remaining)}</td><td>${money(c.archive.balance)}</td><td>${money(c.archive.pay)}</td><td>${tag(c.archive.reason, c.archive.closed ? "green" : "gold")}</td></tr>`,
        )
        .join(""),
    );
  return `<section><h2>Arquivo de entregas · ${arquivo.length}</h2><p>O agente retira da carteira ativa as entregas imediatas integralmente liquidadas ou vencidas sem aditivos no TCE. Os saldos permanecem disponíveis para conferência. Ao editar o cadastro, escolha “Manter ativo” para reverter a retirada.</p>${renderRows(arquivo)}</section><section><h2>Em acompanhamento</h2><p>Compras de bens com parcela única ou equipamentos e mobiliário com uma única NE são classificados por regras. Serviços recorrentes e contratos sob demanda ficam de fora. Confirme casos especiais no campo Entrega.</p>${renderRows(cs.filter((c) => c.archive.immediate))}</section>`;
}
function obTable(list, all) {
  let arr = list
    .flatMap((c) => c.obs.map((o) => ({ ...o, c })))
    .sort((a, b) => b.dt.localeCompare(a.dt));
  const years = [...new Set(arr.map((o) => o.dt.slice(0, 4)))];
  return `<h3>Ordens bancárias e notas fiscais</h3><p>Histórico de Pagamentos de Pernambuco. Lançamento é a data da OB. Os valores podem incluir retenções em ordens separadas. A ausência de uma OB no recorte não indica falta de pagamento.</p>
 ${
   years
     .map((y) => {
       const os = arr.filter((o) => o.dt.startsWith(y)),
         dt = os[0].url.slice(-12, -4);
       return `<details ${!all && y === years[0] ? "open" : ""}><summary>${y} · ${os.length} ordens · arquivo de ${dt.slice(6)}/${dt.slice(4, 6)}/${dt.slice(0, 4)}</summary>${link(os[0].url, "Baixar fonte estadual")}${grid(["Contrato", "Nota fiscal", "Ordem bancária", "Valor", "Histórico"], os.map((o) => `<tr><td>${esc(o.c.no)}<small>${esc(o.ne)}</small></td><td>${tag(o.nf, /\d/.test(o.nf) ? "green" : "gold")}</td><td>${esc(o.ob)}<small>${date(o.dt)} · ${esc(o.status)}</small></td><td>${money(o.value)}<small>${o.recipient ? "Fornecedor" : "Outro favorecido"}</small></td><td><details><summary>Ver histórico</summary><p style="white-space:normal;width:310px">${esc(o.hist)}</p></details></td></tr>`).join(""))}</details>`;
     })
     .join("") || "<p>Sem ordens vinculadas no recorte disponível.</p>"
 }`;
}

