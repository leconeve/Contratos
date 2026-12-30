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
  "Execução",
  "Abertura do exercício",
  "Alertas",
  "Relatórios",
  "Configurações",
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
  page = 0,
  q = "",
  filter = "",
  tab = 0,
  day = hoje(),
  year = +day.slice(0, 4),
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
  draft[key] = {author:"Local",body,rev:rev+1,updated:new Date().toISOString()};
  localStorage.setItem(storageKey,JSON.stringify(draft));
  return draft[key];
}
function recalc() {
  raw = prepare();
  cs = raw.map(c => {
    if (!c.valuation) return c;
    try {
      const v = c.valuation, r = calculate(v, year, day);
      const all = calculate(v, year);
      const current = r.from === v.period && day >= c.start && !c.changed &&
        c.start === v.start && Date.parse(c.end)+86400000 === Date.parse(all.until);
      if (!current) return {...c, valuationPending:true, total:null};
      const items=c.control?.auto?all.list.map(u=>({key:u.key,type:"Mensal",group:u.key,from:c.start,to:c.end,price:Number(u.b+u.a-u.s)/100/v.months,annualValue:Number(u.annual)/100,source:v.source,signed:c.start})):c.items;
      return {...c,items, global:Number(r.full)/100, total:Number(r.due)/100,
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
  manage();
  carteira = cs;
  arquivo = cs.filter(c=>c.g.state===states[2]);
  cs = cs.filter(c=>c.g.state!==states[2]);
  for (const c of arquivo) checked.delete(c.key);
}
const alarmList = () =>
  cs
    .filter(c=>c.qual.renew&&c.a.days<=90)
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
  root.innerHTML = `<aside><div class="brand"><img src="./favicon.svg" width="40" height="40" alt=""><div><b>ARPE</b><small>Gestão de contratos</small></div></div><nav>${[0, 7, 1, 2, 4, 8, 5, 6].map((i) => (i === 0 ? "<h5>Gestão</h5>" : i === 4 ? "<h5>Monitoramento</h5>" : "") + btn("page:" + i, names[i] + (i === 4 ? "<em>" + (alarmList().length + waiting().length) + "</em>" : ""), menus[i], page === i ? "on" : "")).join("")}</nav><div class="foot">${icon("landmark", 21)}<div><strong>UG 410201</strong><small>Pernambuco · GAP</small></div></div></aside>
 <main><header>${btn("menu", icon("menu"), "", "hamb")}<span class="crumb">Gestão contratual ${icon("chevron-right", 15)} <b>${names[page]}</b></span><div class="tools">${btn("collapseGap","Menu","","gapDesktop")}${btn("darkGap","Tema")}<label>Exercício<select id="year">${Array.from({ length: 16 }, (_, i) => opt(2020 + i, 2020 + i, year)).join("")}</select></label><label>Corte<input type="date" id="day" max="${hoje()}" value="${day}"></label>${btn("page:4", icon("bell", 21) + "<i></i>", "", "bell")}</div></header>
 <article>${offline ? '<div class="alert red">Base indisponível. Carga inicial em modo de consulta. Recarregue para editar.</div>' : '<div class="alert">Edições locais • Extratos sem atualização automática • UG parcial <button data-do="exportbase">Exportar base</button> <button data-do="resetbase">Descartar edições locais</button></div>'}
 <div class="heading"><div><h1>${names[page]}</h1><p>${["Vigências e execução dos contratos da ARPE", "Consulte os instrumentos e a execução de cada contrato.", "Notas vinculadas e saldos até " + date(day), "Necessidade de empenho da GAP em " + year, "Vencimentos até 90 dias e divergências entre fontes", "Demonstrativos e documentos para conferência", "Consulta periódica ao Tome Conta e controle de alterações", "Contratos, prazos e planejamento orçamentário da GAP", "Entregas imediatas e arquivo financeiro"][page]}</p></div><div class="actions">${page === 6 ? "" : page === 7 ? btn("new","Novo contrato","plus") : page === 3 ? btn("request", "Gerar CI", "file-text", "primary") : btn("excel", "Exportar Excel", "download") + (page <= 1 || page === 7 ? btn("new", "Novo contrato", "plus", "primary") : "")}</div></div>
 ${[overview, () => '<div class="search"><input id="gapSearch" placeholder="Buscar contrato, empresa ou categoria"></div><div id="gapResults">'+contractsGap()+'</div>', ()=>linksGap()+finance(), opening, ()=>alertsPanel()+alarms(), reportHome, adminGap, dash, entregas][page]()}</article></main>`;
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
  let list = cs.filter(c=>page!==3||c.start<year+"-01-01"&&c.end>=year+"-01-01").filter(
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
    '<p class="notice">Selecione o novo exercício no topo e marque os contratos para uma CI única. Pendências ficam fora do total.</p>' +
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
 ${bar(c)}${c.qual.renew && c.a.days <= 90 ? `<div class="alert ${c.a.level}">${icon("bell")}<b>Fim de vigência · ${date(c.end)} · ${c.a.label}</b></div>` : ""}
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
    ])}${(c.control?.auto?"<h3>Parcelas da memória de cálculo</h3>":head("Parcelas e preços", "items"))}<p>Ao mudar o preço, encerre o trecho anterior na véspera do efeito financeiro e cadastre o novo preço no mesmo grupo. Use códigos distintos para vincular a cobertura de cada trecho.</p>${c.mem.map((x, i) => `<div class="entry"><div><b>${esc(x.key)} · ${esc(x.type)} · ${money(x.price)}</b><p>${date(x.begin)} a ${date(x.finish)}<br>${x.from ? date(x.from) + " a " + date(x.to) + " · " + (x.type === "Mensal" ? x.months + " meses e " + x.days + " dias" : "Saldo " + money(x.remaining)) : "Fora do exercício"} · Bruto ${money(x.gross)}${x.retro != null ? " · Retroativo incluído " + money(x.retro) : ""}<br>Cobertura ${money(x.cover)} · Excesso ${money(x.excess)} · Líquido ${money(x.net)}</p><small>${esc(x.source)}</small></div>${c.control?.auto?"":edit("items", i)}</div>`).join("")}<p>Insuficiência contratual · ${money(c.gap)}</p>${btn("form:base", "Informar saldo e medição", "pencil")}`;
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
  "no|Contrato*;delivery|Entrega|Automática,Imediata,Manter ativo;company|Contratada*;manager|Gestor;fiscal|Fiscal;cnpj|CNPJ*;obj|Objeto|area;sei|Processo SEI;docCt|Doc. SEI do contrato;docAd|Doc. SEI do aditivo vigente;proc|Processo licitatório;mod|Modalidade;start|Início*|date;end|Fim*|date;original|Valor original|num;global|Global da vigência|num;total|Contratado acumulado atualizado|num;executed|Execução comprovada acumulada|num;measure|Critério e serviços ainda não liquidados|area;link|Link do contrato no Tome Conta|url";
const fields = {
  base: basic,
  terms:
    "ref|Número do instrumento*;type|Instrumento|Contrato,Aditivo,Apostilamento,Reajuste,Repactuação,Rerratificação,Reequilíbrio,Prorrogação,Supressão;sw|Efeito|Informativo,Incremental,Global atualizado,Nova vigência;signed|Assinatura*|date;from|Início*|date;to|Fim*|date;effect|Efeitos financeiros|date;before|Valor anterior|num;after|Valor atualizado|num;delta|Impacto incremental|signed;source|Fundamentação e documento*|area",
  items:
    "key|Código da parcela*;type|Tipo|Mensal,Consumo,Limite,Eventual;group|Grupo de preços;fullMonth|Cobrar cada mês iniciado por inteiro conforme instrumento|check;from|Início dos efeitos*|date;to|Fim*|date;signed|Assinatura|date;price|Mensalidade ou preço unitário|num;oldPrice|Mensalidade anterior para retroativo|num;divisor|Divisor comercial (padrão 30)|num;source|Instrumento e cláusula*|area;qty|Quantidade ou limite financeiro|num;add|Acréscimos|num;sub|Supressões|num;used|Consumo efetivo acumulado|num;year|Ano da previsão|num;forecast|Consumo futuro previsto (R$)|num;spent|Consumo anual já feito sem cobertura (R$)|num;basis|Fundamento da previsão anual|area;estimated|Estimativa a validar|check",
  notes:
    "ne|Número da NE*;el|Elemento;sub|Subelemento;fund|Fonte;action|Ação;subaction|Subação;date|Emissão*|date;comp|Competência da obrigação*|month;kind|Classificação|Ordinária,Restos a pagar,DEA;original|Valor original|num;net|Líquido já apurado no portal|num;item|Código da parcela coberta|items;cover|Cobertura aplicável (R$)|num;sei|Processo SEI;ref|Instrumento;source|Histórico e fonte*|area",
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
          ? ["", ...(active.control?.auto&&active.valuation?active.valuation.units:active.items).map(x=>x.key)]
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
  const old=raw.find(x=>x.key===c.key)
  const fiscalOnly=k==="base"&&old&&Object.keys(c).every(key=>["manager","fiscal"].includes(key)||JSON.stringify(c[key]??"")===JSON.stringify(old[key]??""))
  if(k!=="review"&&!fiscalOnly)c.review=""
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
  if(["scope","bucket","qual","ack","sampleCI","copyCI","newType","matchGap"].includes(a)||a.endsWith("Gap")&&!["pendingGap","historyGap"].includes(a))return gapAction(a,b)
  if (a === "group") {
    page = ["estimate", "unknown", "Conferido"].includes(b) ? 3 : 1;
    filter = b;
    q = "";
    render();
    scrollTo(0, 0);
  }
  if (a === "menu") return $("aside").classList.toggle("visible");
  if (a === "page" || a === "month") { if(b==="3"&&a==="page"){checked.clear();year=+day.slice(0,4)+(day.slice(5,7)==="12"?1:0)}
    page = a === "month" ? 1 : +b; if(page===1)bucket=states[0];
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
  if(a==="individual")
    report(
      "request",
      cs.filter((c) => c.key === active.key),
    );
  if(a==="request")return makeCI()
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
  if(e.target.id==="gapSearch"){q=e.target.value;$("#gapResults").innerHTML=contractsGap();return}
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
  if (el.id === "year" || el.id === "day") { picks={};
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
import {types,states,subject,category,ledger,stats} from "./gestao.js"
let entries=[], picks={},scope="Contratos",bucket=states[0],filtered=[],reportRows=[],sortBy="",ascending=true
const config=()=>db.config?.body||{categories:[],links:{}}
const custom=()=>config().categories
const allTypes=()=>types.concat(custom())
const styleNames={green:"Regular",red:"Crítico",orange:"Atenção",blue:"Justificado",gray:"A conferir"}
const statusName=c=>styleNames[c.g.ack?"blue":c.g.level]
const ticket=c=>tag(statusName(c),c.g.ack?"blue":c.g.level)
const critical=c=>["red","orange"].includes(c.g.level)
const waiting=()=>carteira.filter(c=>critical(c)&&!c.g.ack)
const fmt=n=>n==null?"A conferir":money(n)
const percent=n=>n==null?"A conferir":n.toLocaleString("pt-BR",{maximumFractionDigits:2,minimumFractionDigits:2})+"%"
const actions=(items)=>'<div class="actions">'+items.join("")+"</div>"
const gotoCt=c=>btn("open:"+c.key,esc(c.no+" · "+c.company),"","text")
const chart=(value,max)=>`<meter min="0" max="${max>0?max:1}" value="${Math.max(0,Math.min(value,max||0))}"></meter>`
const moneyFields=["net","liq","paid"]
import extratos from "./estado.js"
function sourceList(){
 const bases={...extratos}
 for(const [key,row] of Object.entries(db))if(/^pe-\d{4}$/.test(key))bases[key.slice(3)]=row.body
 return Object.entries(bases).flatMap(([ano,{url,rows}])=>{
   const stamp=url.match(/_(\d{4})(\d{2})(\d{2})\.csv$/)
   if(!stamp)return []
   const asOf=stamp.slice(1).join("-")
   return rows.filter(([ne])=>ne.startsWith(ano)).map(([ne,doc,hist,el,net,liq,paid])=>({
      ne,doc,hist,el,net,liq,paid,url,asOf,kind:el==="92"?"DEA":"Do exercício"
   }))
 })
}
function prepare(){
 const src=portfolio(db)
 for(const t of db.tome?.body?.rows||[]){
   const old=src.find(c=>c.key===t.key)
   if(old){
     old.externalObject=t.obj;old.externalEnd=t.end
     if(t.end!==old.end||t.obj!==old.obj){old.changed=true;old.div.push("Revisar objeto e vigência do Tome Conta")}
     continue
   }
   src.push({key:t.key,no:t.no,company:t.company,cnpj:t.cnpj,obj:t.obj,externalObject:t.obj,start:t.start,end:t.end,global:t.global,sei:t.sei,items:[],notes:[],mov:[],docs:[],terms:[],issues:[],div:[]})
 }
 return src
}
function manage(){
 const links={...config().links}
 for(const c of cs)for(const n of c.portal)links[n.ne] ||= c.key
 entries=ledger(cs,sourceList(),links,day)
 for(const n of entries)if(!config().links[n.ne]&&links[n.ne]&&!n.manual)n.reason="Instrumento, mapa ou histórico"
 pending=entries.filter(n=>!n.c)
 for(const c of cs){
   c.portal=c.entries.filter(n=>!n.manual).map(n=>({...n,link:n.reason,kind:n.kind||"A conferir",hist:n.hist||"",dt:(n.date||n.asOf).replaceAll("-",""),url:n.url||"https://www.transparencia.pe.gov.br/"}))
   if(c.portal.some(n=>+n.ano===year)&&c.status==="Conferido"){c.status="Pendente";c.wait.push("Conciliar empenhos do Portal");c.net=null}
   c.qual=category(c,custom())
   c.g=stats(c,year,day,hoje())
   if(c.entries.some(n=>n.conflict)||c.ambiguous){c.err.push("Conferir valores e vínculo da NE");c.status="Divergência";c.net=null;c.g.need=null}
 }
}
function progress(label,liq,ref){
 const pct=ref>0&&liq!=null?100*liq/ref:null
 return `<div class="gapProgress"><div class="row"><b>${label}</b><strong>${percent(pct)}</strong></div>
 ${pct==null?"":chart(liq,ref)}<small>Liquidado ${fmt(liq)} · Referência ${fmt(ref)} · ${ref==null||liq==null?"A conferir":(liq>ref?"Excesso ":"Saldo ")+fmt(round(Math.abs(ref-liq)))}</small></div>`
}
function bar(c){
 const g=c.g,p=g.period,h=c.control?.plans?.[year]||[]
 return `<section class="gapCard"><div class="row"><h3>Execução · ${year}</h3>${ticket(c)}</div>
 <small>${esc(c.qual.name)} · Corte ${date(day)} · ${c.valuation?"Memória de cálculo":"Parcelas cadastradas"} · ${h.length&&h.at(-1).value===g.budget?"Previsão aprovada em "+date(h.at(-1).date):"Previsão a validar"}</small>
 ${progress("Planejamento anual",g.liq,g.budget)}${progress("Empenhado líquido",g.liq,g.net)}
 <p>Necessidade adicional · ${fmt(g.need)} ${g.expected!=null?" · Cronograma "+percent(g.expected):""}</p>
 ${g.level==="gray"?"<p>Confira valores ausentes, divergências ou referência zerada.</p>":""}
 <details><summary>Vigência e previsões anteriores</summary>${p?progress("Vigência desde "+date(p.from),p.liq,p.due):"A conferir · valide a memória de cálculo."}
 ${h.map(x=>"<p>"+date(x.date)+" · "+money(x.value)+" · "+esc(x.note)+"</p>").join("")}</details>
 ${g.causes.length?"<p>"+esc(g.causes.join(" · "))+"</p>":""}
 ${actions([btn("qual:"+c.key,"Classificação e regras"),...(critical(c)?[btn("ack:"+c.key,g.ack?"Desfazer reconhecimento":"Reconhecer e justificar","","primary")]:[])])}
 ${(c.decisions||[]).length?`<details><summary>Histórico de justificativas</summary>${[...c.decisions].reverse().map(d=>`<p>${esc(d.year)} · ${d.undo?"Desfeito":styleNames[d.level]} · ${esc(d.author)} · ${clock(d.at)} · ${esc(d.reason)} · ${d.until?"até "+date(d.until):""}</p>`).join("")}</details>`:""}</section>`
}
function alertsPanel(){
 const list=carteira.filter(critical).sort((a,b)=>Number(!!a.g.ack)-Number(!!b.g.ack))
 return `<section><h2>Execução · ${waiting().length} pendências</h2>${list.map(c=>`<div class="row gapLine">${ticket(c)}${gotoCt(c)}<div class="fill">${esc(c.g.causes.join(" · "))}<small>${c.g.ack?esc(c.g.ack.reason):percent(c.g.pct)}</small></div>${btn("ack:"+c.key,c.g.ack?"Desfazer":"Reconhecer e justificar")}</div>`).join("")||"Nenhum desvio identificado."}</section>`
}
function totals(rows,k){return !rows.length||rows.some(n=>n[k]==null||n.conflict)?null:soma(rows,n=>n[k])}
function overview(){
 const a=alarmList(),changes=Object.entries(db).filter(([k])=>k.startsWith("ct-")).map(([,r])=>r).sort((a,b)=>String(b.updated).localeCompare(a.updated))
 const r=entries.filter(n=>n.c&&+n.ano===year).map(projection)
 const needs=cs.filter(c=>c.g.need>0)
 const list=(title,arr,desc,i)=>`<section><div class="row"><h3>${title} · ${arr.length}</h3>${btn("page:"+i,"Ver todos","","text")}</div>${arr.slice(0,5).map(c=>`<div class="gapLine">${gotoCt(c)}<small>${esc(desc(c))}</small></div>`).join("")||"Sem registros"}</section>`
 return `<div class="gapHero"><small>GAP  /  UG 410201  /  ${year}</small><h2>Central de trabalho</h2><p>${cs.length} contratos em acompanhamento · ${waiting().length} alertas financeiros pendentes</p></div>
 ${mini([["Empenhado líquido",fmt(totals(r,"net"))],["Liquidado",fmt(totals(r,"liq"))],["Pago",fmt(totals(r,"paid"))],["Necessidade apurada",needs.length?fmt(soma(needs,c=>c.g.need)):"—"]])}
 <div class="shortcuts">${[7,1,2,4,8,5,6].map(i=>btn("page:"+i,names[i],menus[i])).join("")}</div>
 <div class="gapCols">${list("Vigências",a,c=>date(c.end)+" · "+c.a.label,4)}${list("Alertas financeiros",waiting(),c=>c.g.causes.join(" · "),4)}
 ${list("Empenhos necessários",needs,c=>money(c.g.need),3)}
 <section><h3>Últimas alterações</h3>${changes.slice(0,5).map(r=>`<div class="gapLine">${btn("open:"+r.body.key,esc(r.body.no),"","text")} · ${esc(r.author)}<small>${clock(r.updated)} · Revisão ${r.rev}</small></div>`).join("")||"Sem alterações registradas"}</section></div>${sources()}`
}
function sources(){
 return '<section><h2>Fontes</h2><p>Extratos publicados, sem atualização automática. A cobertura da UG pode ser parcial. A data do extrato não indica a emissão da nota.</p>'+links()+'</section>'
}
const dimensions={contract:"Contrato",company:"Fornecedor",category:"Classificação",el:"Elemento",sub:"Subelemento",fund:"Fonte",action:"Ação",subaction:"Subação",fiscal:"Fiscal",manager:"Gestor",state:"Situação contratual",financial:"Execução financeira",kind:"Tipo de despesa"}
const detailCols=["ne","date",...Object.keys(dimensions),...moneyFields]
const headings={...dimensions,ne:"Nota de empenho",date:"Emissão",net:"Empenhado",liq:"Liquidado",paid:"Pago"}
function projection(n){
 const c=n.c
 return {...n,liq:n.yearLiq??n.liq,paid:n.yearPaid??n.paid,contract:c?.no||"Sem vínculo",company:c?.company||n.supplier||n.doc,category:c?.qual.name,state:c?.g.state,
 fiscal:c?.fiscal,manager:c?.manager,financial:c?statusName(c):"Sem vínculo",kind:n.kind||"A conferir"}
}
const val=(n,k)=>String(n[k]||"Não informado")
function matches(n){
 return Object.entries(picks).every(([k,v])=>!v||(k==="from"?n.date>=v:k==="to"?n.date<=v:val(n,k)===v))
}
function dash(){
 const rows=entries.filter(n=>+n.ano===year&&(scope==="UG 410201"||n.c&&!["DEA","Restos a pagar"].includes(n.kind))).map(projection)
 const seen=new Set(rows.map(n=>n.c))
 for(const c of carteira)if(!seen.has(c))rows.push(projection({c}))
 filtered=rows.filter(matches)
 const contracts=[...new Set(filtered.map(n=>n.c).filter(Boolean))]
 const detail=filtered.filter(n=>n.ne).sort((a,b)=>(ascending?1:-1)*String(a[sortBy]??"").localeCompare(String(b[sortBy]??""),"pt-BR",{numeric:true}))
 const numbers=moneyFields.map(k=>totals(detail,k)),[net,liq,paid]=numbers
 const fine=["el","sub","fund","action","subaction","from","to","kind"].some(k=>picks[k])
 const budget=!fine&&scope==="Contratos"&&contracts.length&&contracts.every(c=>c.g.budget!=null)?soma(contracts,c=>c.g.budget):null
 const diff=(a,b)=>a==null||b==null?"A conferir":fmt(round(a-b))
 const cells=detail.map(n=>detailCols.map(k=>moneyFields.includes(k)?(n.conflict?"Divergência":n[k]??"A conferir"):val(n,k)))
 reportRows=[detailCols.map(k=>headings[k]),...cells]
 const groups=(data,k)=>[...new Set(data.map(n=>val(n,k)))].sort().map(label=>[label,data.filter(n=>val(n,k)===label)])
 const split=(data,k)=>groups(data,k).map(([label,part])=>{
 const amt=totals(part,"liq")
 return `<details class="gapLine"><summary>${esc(label)} · ${fmt(amt)} · ${percent(liq>0&&amt!=null?100*amt/liq:null)}</summary>
 ${chart(amt||0,liq)}<small>Empenhado ${fmt(totals(part,"net"))} · Pago ${fmt(totals(part,"paid"))}</small>
 ${k==="el"?split(part,"sub"):part.map(n=>`<p>${n.c?gotoCt(n.c):"Sem vínculo"} · ${esc(n.ne)} · ${fmt(n.liq)}</p>`).join("")}</details>`
 }).join("")
 const times=[["Vencidos",-Infinity,-1],["Até 30 dias",0,30],["31 a 60 dias",31,60],["61 a 90 dias",61,90],["Mais de 90 dias",91,Infinity]]
 const ongoing=contracts.filter(c=>c.qual.renew&&c.g.state!==states[2])
 return `<section class="gapFilters">${actions(["Contratos","UG 410201"].map((s,i)=>btn("scope:"+i,s,"",scope===s?"primary":"")).concat([btn("resetGap","Limpar filtros"),btn("xlsGap","Excel"),btn("pdfGap","Imprimir / PDF")]))}
 <details><summary>Filtros combinados · ${Object.values(picks).filter(Boolean).length} aplicados</summary><div class="gapFields">
 ${["from","to"].map((k,i)=>`<label>Emissão ${i?"até":"desde"}<input type="date" data-pick="${k}" value="${esc(picks[k])}"></label>`).join("")}
 ${Object.entries(dimensions).map(([k,t])=>`<label>${t}<select data-pick="${k}">${opt("","Todos",picks[k])}${groups(rows,k).map(([v])=>opt(v,v,picks[k])).join("")}</select></label>`).join("")}</div></details></section>
 <p>${esc(scope)} · ${year} · ${contracts.length} contratos · ${detail.length} notas · Corte ${date(day)} · ${esc(Object.entries(picks).filter(([,v])=>v).map(([k,v])=>(dimensions[k]||k)+" "+v).join(" / "))}</p>
 ${scope!=="Contratos"?"<p>Recorte da UG conforme carga disponível, incluindo notas sem vínculo. Confira a abrangência na fonte.</p>":""}
 ${mini([["Planejado",fmt(budget)],["Empenhado",fmt(net)],["Liquidado",fmt(liq)],["Pago",fmt(paid)],["Planejado − empenhado",diff(budget,net)],["A liquidar",diff(net,liq)],["A pagar",diff(liq,paid)]])}
 ${fine?"<p>Planejamento sem rateio para este filtro.</p>":""}
 <div class="gapCols"><section><h2>Vigências monitoradas</h2>${times.map(([label,min,max])=>{
 const sub=ongoing.filter(c=>c.a.days>=min&&c.a.days<=max)
 return `<details><summary>${label} · ${sub.length}</summary>${sub.map(c=>`<p>${gotoCt(c)} · ${date(c.end)}</p>`).join("")}</details>${chart(sub.length,ongoing.length)}`
 }).join("")}<h3>Vencimentos em ${year}</h3><div class="monthsGap">${months.map((m,i)=>{
 const arr=ongoing.filter(c=>c.end.startsWith(year+"-"+String(i+1).padStart(2,"0")))
 return btn("calGap:"+i,m+" · "+arr.length)
 }).join("")}</div></section>
 <section><h2>Execução financeira</h2>${progress("Liquidado / planejado",liq,budget)}${progress("Liquidado / empenhado",liq,net)}${progress("Pago / liquidado",paid,liq)}</section></div>
 <section><h2>Natureza da despesa · participação no liquidado</h2>${split(detail,"el")||"Sem notas neste recorte"}</section>
 <section><h2>Detalhamento por empenho</h2>${grid(detailCols.map(k=>btn("orderGap:"+k,headings[k]+(sortBy===k?ascending?" ↑":" ↓":""),"","text")),cells.map((row,i)=>"<tr>"+row.map((v,j)=>"<td>"+(j===2&&detail[i].c?gotoCt(detail[i].c):typeof v==="number"?money(v):esc(v))+"</td>").join("")+"</tr>").join(""))}</section>`
}
function gapForm(title,html,submit){
 modal(title,`<form id="gapForm"><div class="gapFields">${html}</div><p role="alert"></p><button class="primary">Confirmar</button></form>`)
 const f=$("#gapForm")
 f.onsubmit=async e=>{
   e.preventDefault()
   try{await submit(Object.fromEntries(new FormData(f)))}catch(err){f.querySelector("p").textContent=err.message}
 }
}
const fieldGap=(name,label,value="",type="text",extra="")=>`<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`
const checkGap=(name,label,v)=>fieldGap(name,label,"sim","checkbox",v?"checked":"")
const optionsGap=(name,label,values,v)=>`<label>${label}<select name="${name}">${values.map(x=>opt(x,x||"Automático",v)).join("")}</select></label>`
async function saveConfig(body){
 try{
   db.config=await api({key:"config",rev:db.config?.rev||0,body})
   dialog.close();render();toast("Configuração salva.")
 }catch(e){
   if(e.current){db.config=e.current;throw Error("Configuração alterada por outra pessoa. Recarregue e confira antes de reaplicar.")}
   throw e
 }
}
function reviewAlert(c){
 const g=c.g,undo=!!g.ack
 const original=structuredClone(raw.find(x=>x.key===c.key))
 gapForm((undo?"Desfazer reconhecimento":"Reconhecer e justificar")+" · "+c.no,
 `<div>${ticket(c)} ${esc(g.causes.join(" · "))}</div>`+fieldGap("reason","Justificativa","","text","required")+
 (undo?"":fieldGap("until","Reavaliar em","","date",'required min="'+hoje()+'"'))+fieldGap("sei","Documento SEI (opcional)"),async data=>{
   if(!data.reason.trim()||!undo&&data.until<=hoje())throw Error("Informe o motivo e uma data futura.")
   original.decisions=[...(original.decisions||[]),{...data,author:"Local",at:new Date().toISOString(),undo,year,level:g.level,signature:g.fingerprint}]
   await save(original,"review")
 })
}
function qualify(c){
 const original=structuredClone(raw.find(x=>x.key===c.key))
 const ctl=c.control||{}
 const suggested=c.qual.suggestion
 const schedule=ctl.schedules?.[year]||[]
 gapForm("Regras · "+c.no,
 `<div>Sugestão · ${esc(suggested||"A classificar")}<small>${esc(c.archive.immediate?c.archive.why:"Objeto analisado · "+(c.externalObject||c.obj||"Ausente"))}</small>${ctl.subject&&ctl.subject!==subject(c)?"Objeto alterado. Revise a classificação.":""}</div>`+
 optionsGap("category","Classificação confirmada",["A classificar",...allTypes().map(t=>t.name)],c.qual.name)+
 fieldGap("margin","Desvio em pontos percentuais",ctl.margin??10,"number",'required min="0" max="100" step="0.01"')+
 `<label>Cronograma acumulado de ${year} · uma linha por data e percentual<textarea name="schedule" placeholder="${year}-06-30 50" rows="5">${esc(schedule.map(x=>x.date+" "+x.pct).join("\n"))}</textarea></label>`+
 checkGap("linear","Usar parcelas mensais uniformes confirmadas neste exercício",false)+
 optionsGap("override","Situação da carteira",["",...states],ctl.override)+
 fieldGap("rollover","Saldo de materiais e cobertura anterior conferidos · referência em "+year,c.rollover?.[year])+
 checkGap("finished","Objeto concluído",ctl.finished)+fieldGap("why","Justificativa da alteração de situação",ctl.why)+
 checkGap("approve","Aprovar previsão anual de "+fmt(c.g.budget),false)+fieldGap("note","Referência da aprovação")+
 (c.valuation?checkGap("auto","Usar a memória por unidade na abertura do exercício",ctl.auto):""),
 async d=>{
   let schedule=[]
   if(d.linear){
     if(!allTypes().find(t=>t.name===d.category)?.uniform||!c.g.budget)throw Error("Confirme uma categoria com consumo uniforme e previsão válida.")
     const from=Math.max(Date.parse(c.start),Date.UTC(year,0,1)),to=Math.min(Date.parse(c.end),Date.UTC(year+1,0,0))
     const months=Array.from({length:12},(_,i)=>Math.min(to,Date.UTC(year,i+1,0))).filter((x,i,a)=>x>=from&&a.indexOf(x)===i)
     schedule=months.map((x,i)=>({date:new Date(x).toISOString().slice(0,10),pct:round(100*(i+1)/months.length)}))
   }else for(const line of d.schedule.trim().split("\n").filter(Boolean)){
     const [dt,pct,...rest]=line.trim().split(/\s+/),p=Number(pct?.replace(",","."))
     if(rest.length||!dt.startsWith(year+"-")||!isFinite(Date.parse(dt))||new Date(dt).toISOString().slice(0,10)!==dt||dt<c.start||dt>c.end||!Number.isFinite(p)||p<0||p>100||dt<=schedule.at(-1)?.date||p<schedule.at(-1)?.pct)throw Error("Confira a sequência de datas e percentuais acumulados.")
     schedule.push({date:dt,pct:p})
   }
   if((d.override||ctl.override||!!d.finished!==!!ctl.finished)&&!d.why.trim())throw Error("Justifique a alteração de situação.")
   const plans=structuredClone(ctl.plans||{})
   if(d.approve){
     if(c.g.budget==null||!d.note.trim())throw Error("Confira a previsão e indique a referência.")
     ;(plans[year]??=[]).push({value:c.g.budget,date:hoje(),note:d.note})
   }
   original.rollover={...original.rollover,[year]:d.rollover.trim()}
   original.control={...ctl,category:d.category,subject:subject(c),margin:+d.margin,finished:!!d.finished,override:d.override,why:d.why,auto:!!d.auto,plans,schedules:{...ctl.schedules,[year]:schedule}}
   await save(original,"control")
 })
}
function adminGap(){
 return `<section><div class="row"><h2>Classificações</h2>${btn("newType","Nova classificação","plus")}</div>
 ${grid(["Categoria","Monitorar vigência","Ritmo uniforme permitido"],allTypes().map(t=>`<tr><td>${esc(t.name)}</td><td>${t.renew?"Sim":"Não"}</td><td>${t.uniform?"Sim":"Não"}</td></tr>`).join(""))}</section>${sources()}`
}
function linksGap(){
 const unlinked=entries.filter(n=>!n.manual&&+n.ano===year)
 return `<section><h2>Vínculos do Portal · ${year}</h2>${grid(["NE","Situação","Candidatos","Revisão"],unlinked.map(n=>`<tr><td>${esc(n.ne)}</td><td>${n.c?esc(n.c.no+" · "+n.reason):"A conferir"}</td><td>${esc(n.choices.map(c=>c.no).join(", "))}</td><td>${btn("matchGap:"+n.ne,"Revisar")}</td></tr>`).join(""))}</section>`
}
function contractsGap(){
 return `<section>${actions(states.map((s,i)=>btn("bucket:"+i,s+" · "+carteira.filter(c=>c.g.state===s).length,"",s===bucket?"primary":"")))}
 ${grid(["Contrato","Classificação","Vigência","Execução","Regras"],carteira.filter(c=>c.g.state===bucket&&fold([c.company,c.no,c.obj,c.qual.name].join(" ")).includes(fold(q))).map(c=>`<tr><td>${gotoCt(c)}</td><td>${esc(c.qual.name)}</td><td>${date(c.end)}</td><td>${ticket(c)} ${percent(c.g.pct)}</td><td>${btn("qual:"+c.key,"Revisar")}</td></tr>`).join(""))}</section>`
}
async function gapAction(a,b){
 if(a==="sampleCI")return makeCI(true)
 if(a==="copyCI"){try{const node=$("#ciGap");await navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([node.outerHTML],{type:"text/html"}),"text/plain":new Blob([node.innerText],{type:"text/plain"})})]);toast("CI copiada.")}catch{toast("Selecione a CI e copie pelo navegador.")}}
 const c=carteira.find(x=>x.key===b)
 if(a==="bucket"){bucket=states[+b];render()}
 if(a==="scope"){scope=["Contratos","UG 410201"][+b];render()}
 if(a==="resetGap"){picks={};render()}
 if(a==="orderGap"){ascending=sortBy!==b||!ascending;sortBy=b;render()}
 if(a==="calGap"){
   const contracts=[...new Set(filtered.map(n=>n.c).filter(c=>c&&c.qual.renew&&c.g.state!==states[2]&&c.end.startsWith(year+"-"+String(+b+1).padStart(2,"0"))))]
   modal(months[+b]+" · "+year,contracts.map(c=>`<p>${gotoCt(c)} · ${date(c.end)}</p>`).join("")||"Sem vencimentos.")
 }
 if(a==="qual")qualify(c)
 if(a==="ack")reviewAlert(c)
 if(a==="newType")gapForm("Nova classificação",fieldGap("name","Nome","","text","required")+checkGap("renew","Monitorar vigência",true)+checkGap("uniform","Permitir cronograma uniforme",false),d=>{
   const name=d.name.trim()
   if(!name||allTypes().some(t=>fold(t.name)===fold(name)))throw Error("Informe um nome único.")
   return saveConfig({...config(),categories:[...custom(),{name,renew:!!d.renew,uniform:!!d.uniform}]})
 })
 if(a==="matchGap"){
   const n=entries.find(x=>x.ne===b)
   gapForm("Vincular "+b,`<p>${esc(n.hist)}</p><label>Contrato<select name="id">${opt("","Reavaliar automaticamente",config().links[b])}${carteira.map(x=>opt(x.key,x.no+" · "+x.company,config().links[b])).join("")}</select></label>`,d=>saveConfig({...config(),links:{...config().links,[b]:d.id}}))
 }
 if(a==="darkGap"||a==="collapseGap"){
   const cl=a==="darkGap"?"night":"compact"
   sessionStorage.setItem("gap-"+cl,document.body.classList.toggle(cl)?"1":"0")
 }
 if(a==="pdfGap"){
   const opened=[...document.querySelectorAll("main details:not([open])")]
   opened.forEach(x=>x.open=true);window.print();opened.forEach(x=>x.open=false)
 }
 if(a==="xlsGap"){
   const {filteredBook}=await import("./excel.js")
   download("GAP_"+year+".xlsx",filteredBook(reportRows),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
 }
}
for(const cl of ["night","compact"])if(sessionStorage.getItem("gap-"+cl)==="1")document.body.classList.add(cl)
document.addEventListener("change",e=>{
 const k=e.target.dataset.pick
 if(k){picks[k]=e.target.value;render();document.querySelector(".gapFilters details").open=true}
})

const ciColumns=["Contrato","Objeto","Vigência","Período em ","Mensal","Previsão bruta","Já coberto","A empenhar"]
function analyzeOpening(c,y){
 const start=y+"-01-01",end=y+"-12-31"
 const spans=c.mem.filter(i=>i.from)
 const fixed=spans.filter(i=>i.type==="Mensal")
 const unit=c.qual.name
 const missing=[]
 const pendingMaterial=["Pronta entrega","Fornecimento parcelado de materiais"].includes(unit)
 if(c.start>=start||c.end<start||c.g.state===states[2])missing.push("Fora da vigência de passagem")
 if(unit==="A classificar")missing.push("Confirmar classificação")
 if(c.status!=="Conferido"||c.g.need==null||!spans.length)missing.push(c.err[0]||c.wait[0]||"Validar cálculo")
 if(!c.obj||!c.docCt)missing.push("Completar objeto e documento SEI")
 if(c.nes.some(n=>n.date<start&&n.left>0)||c.entries.some(n=>+n.ano<y&&n.net>n.liq)){
   if(!c.rollover?.[y])missing.push("Conferir saldos de empenhos anteriores")
 }
 if(pendingMaterial&&!c.rollover?.[y])missing.push("Conferir quantidade pendente e cobertura anterior")
 if(c.entries.some(n=>!n.manual&&+n.ano===y))missing.push("Conciliar cobertura do Portal")
 if(c.g.need<=0)missing.push("Sem necessidade apurada")
 const gross=c.g.budget,need=c.g.need
 if(need>gross)missing.push("Revisar rateio")
 const from=spans.map(i=>i.from).sort()[0]||start,to=spans.map(i=>i.to).sort().at(-1)||end
 let monthly=null
 if(["Serviço contínuo","Locação"].includes(unit)){
   if(c.valuation&&c.control?.auto)monthly=Number(calculate(c.valuation,y,to).monthly)/100
   else if(fixed.length&&fixed.every(i=>i.from===fixed[0].from&&i.to===fixed[0].to))monthly=soma(fixed,i=>i.price)
   else if(fixed.length)monthly="Conforme memória"
   else missing.push("Mensalidade pendente")
 }
 return {c,missing,values:[c.no+" · "+c.company,c.obj,date(c.start)+" a "+date(c.end),date(from)+" a "+date(to),monthly,gross,round(gross-need),need]}
}
function makeCI(sample=false){
 const y=sample?2027:year
 const picked=carteira.filter(c=>checked.has(c.key)).map(c=>analyzeOpening(c,y))
 const blocked=sample?[]:picked.filter(x=>x.missing.length)
 const valid=sample?[]:picked.filter(x=>!x.missing.length)
 const rows=sample?[
 ["001/2026","Limpeza contínua","01/07/2026 a 30/06/2027","Jan–jun",10500,63000,0,63000],
 ["002/2026","Manutenção sob demanda","01/10/2026 a 30/09/2027","Jan–set",null,40000,5000,35000],
 ["003/2026","Papel A4 · 200 resmas pendentes a R$ 30,00","01/11/2026 a 28/02/2027","Jan–fev",null,6000,0,6000]
 ]:valid.map(x=>x.values)
 if(!sample&&!picked.length)return toast("Selecione os contratos da abertura.")
 const totals=[5,6,7].map(k=>soma(rows,r=>r[k]))
 const table=grid(ciColumns.map((x,i)=>i===3?x+y:x),rows.map(row=>"<tr>"+row.map(v=>"<td>"+(typeof v==="number"?money(v):esc(v??"—"))+"</td>").join("")+"</tr>").join("")+
 '<tr><td colspan="5"><b>Total</b></td>'+totals.map(v=>"<td><b>"+money(v)+"</b></td>").join("")+"</tr>")
 const body=`<div class="paper ciGap" id="ciGap">
 <small>ARPE · GAP · ${sample?"EXEMPLO FICTÍCIO":"MINUTA PARA CONFERÊNCIA"}</small>
 <h2>Comunicação Interna · Abertura do exercício de ${y}</h2>
 <p>À Gerência Orçamentária, Financeira e Contábil<br>À CAF, para ciência</p>
 <p><b>Assunto – Solicitação de empenhos para os contratos vigentes em ${y}</b></p>
 <p>Solicitamos a emissão das notas de empenho à conta das dotações orçamentárias de ${y}, no valor total de <b>${money(totals[2])}</b>, para custear as obrigações relacionadas no quadro abaixo. Os valores consideram o período de execução no novo exercício, as entregas pendentes e a cobertura válida já identificada.</p>
 ${table}<p>Para os serviços contínuos, a coluna mensal indica a remuneração de referência. Para despesas sob demanda e materiais, a previsão considera o consumo estimado ou o saldo de entrega conferido.</p>
 ${valid.map(({c})=>`<p>${esc(c.no)} · Processo SEI ${esc(c.sei)} · Contrato ${esc(c.docCt)} ${c.docAd?"· Aditivo "+esc(c.docAd):""} ${esc(c.rollover?.[y]||"")}</p>`).join("")}
 <p>Atenciosamente,</p><p>Gerência responsável</p></div>`
 modal("Reempenhamento · "+y,(rows.length?actions([btn("print","Imprimir / PDF"),btn("copyCI","Copiar CI")])+body:"<p>Nenhuma linha apta para solicitação.</p>")+
 (blocked.length?'<div class="notice noPrint">Fora do pedido · '+blocked.map(x=>esc(x.c.no+" — "+x.missing.join(" · "))).join("<br>")+"</div>":""),"ciModal")
}
function reportHome(){
 return `<section><h2>Abertura do exercício</h2><p>Selecione a vigência de passagem para emitir uma CI consolidada com a dotação do novo exercício.</p>${actions([btn("page:3","Abrir seleção","","primary"),btn("sampleCI","Exemplo de CI · 2027")])}</section>`+reports()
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
          `<tr><td>${esc(n.c.no)}</td><td>${esc(n.ne)}<small>${esc(n.kind)}</small></td><td>${money(n.net)}</td><td>${money(n.liq)}</td><td>${money(n.paid)}</td><td><details><summary>${esc(n.link)}</summary><p style="white-space:normal;width:310px">${esc(n.hist)}</p>${link(n.url, "CSV estadual")}</details></td></tr>`,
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

