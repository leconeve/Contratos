import { mapa } from "./mapa.js";
import { original } from "./tce.js";
export const hoje = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Recife" }).format(
    new Date(),
  );
export const date = (s) => (s ? s.split("-").reverse().join("/") : "—");
export const moeda = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const round = (x) => Math.round(x * 100 + 1e-7) / 100;
export const num = (x) => (x === "" || x == null ? null : Number(x));
export const soma = (a, f) => round(a.reduce((v, r) => v + (f(r) ?? 0), 0));
export const dias = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
export const iso = (dt, us = false) => {
  if (!dt?.includes("/")) return "";
  let [d, m, y] = dt.split("/");
  if (us) [d, m] = [m, d];
  return (
    (y.length == 2 ? "20" : "") +
    y +
    "-" +
    m.padStart(2, "0") +
    "-" +
    d.padStart(2, "0")
  );
};
export const br = (x) => {
  let s = x?.replace(/^R\$:?/, "").trim();
  return /^\d{1,3}(\.\d{3})*,\d\d$|^\d+,\d\d$/.test(s)
    ? Number(s.replaceAll(".", "").replace(",", "."))
    : null;
};
export const portal =
  "https://tomeconta.tcepe.tc.br/dados/ContratosEstadual!principal?unidadeJurisEstadual.codigo=410201";
export const fonte =
  "https://www.arpe.pe.gov.br/transparencia-busca/487-mapa-de-contratos";
export const id = (r) => r[0].match(/codigoContrato=(\d+)/)[1];
const digits = (x) => x.replace(/\D/g, "");
export const codigo = (r) =>
  r[1].replace(/^Contrato nº /, "").replace(/\/(\d\d)$/, "/20$1");
export function seed(r) {
  const no = codigo(r),
    m = mapa.find(
      (x) =>
        digits(x[2]) === digits(r[5]) &&
        (x[7] === no ||
          x[7] + "/" + x[8] === no ||
          (x[7] === "182.026" && no === "018/2026")),
    );
  let [start, end] = r[3].split(" a ").map((x) => iso(x)),
    global = br(r[7]),
    mensal = br(m?.[14]),
    div = [];
  if (m && br(m[15]) !== global)
    div.push("Global do mapa difere do TCE ou tem formato ambíguo");
  if (m && iso(m[11], true) !== end) div.push("Fim de vigência divergente");
  if (m && m[7] === "182.026")
    div.push("Número do mapa ambíguo. Validar vínculo com a Lavoro");
  if (m && m[14]?.includes("R$") && mensal == null)
    div.push("Mensalidade do mapa ambígua ou mista");
  const yearly = ["007/2022", "006/2023", "011/2024"].includes(no);
  const term = yearly
    ? r[9].find(
        (t) => t[3].includes("12 (doze) meses") && t[3].includes(date(end)),
      )
    : null;
  const base = term
    ? iso(term[3].match(/(?:sendo de |a contar de )(\d\d\/\d\d\/\d{4})/)?.[1])
    : "";
  let price = base && global != null ? round(global / 12) : mensal;
  if (
    !base &&
    (div.length || r[9].some((t) => /reajust|repactua|supressão/i.test(t[3])))
  )
    price = null;
  if (no === "007/2022" && global === 3511.2) {
    price = round(280.15 * 1.044429);
  }

  const items =
    price == null
      ? []
      : [
          {
            key: "Fixa",
            type: "Mensal",
            from: base || iso(m[9], true) || start,
            to: end,
            price,
            source:
              no === "007/2022" && global === 3511.2
                ? "Modelo GAP 2026 × reajuste de 4,4429% (TCE 06/2026). Confirmar medição de setembro."
                : base
                  ? "Hipótese de 12 parcelas iguais sobre o global do TCE. Conferir instrumento."
                  : "Mapa ARPE de 03/12/2026. Confirmar reajustes e início do preço.",
            estimated: true,
          },
        ];
  return {
    key: id(r),
    docCt: no === "007/2022" ? "37111203" : "",
    no,
    company: r[6],
    cnpj: r[5],
    obj: m?.[3] || "",
    proc: r[2] || m?.[4] || "",
    mod: m?.[6] || "",
    start,
    end,
    global,
    items,
    docs: [],
    notes: [],
    mov: [],
    terms: [],
    issues: [],
    tce: r,
    map: m,
    div,
    version: 0,
  };
}
export function expired(end, day) {
  if (!end) return false;
  let a = +end.slice(0, 4) + 1,
    ann = a + end.slice(4);
  if (end.endsWith("02-29") && new Date(ann).getUTCMonth() === 2)
    ann = a + "-02-28";
  return day > ann;
}
export function alarm(c, day) {
  if (!c.end) return { level: "gray", label: "Fim a apurar", days: Infinity };
  const n = dias(c.end, day);
  return {
    days: n,
    level:
      n <= 15
        ? "red"
        : n <= 30
          ? "orange"
          : n <= 60
            ? "gold"
            : n <= 90
              ? "blue"
              : "green",
    label:
      n < 0
        ? "Vencido há " + -n + " dia(s)"
        : n === 0
          ? "Vence hoje"
          : n === 1
            ? "Vence amanhã"
            : "Vence em " + n + " dias",
  };
}
export function portfolio(db, day = hoje()) {
  const raw = new Map(original.map((r) => [id(r), r]));
  for (const [k, v] of Object.entries(db))
    if (k.startsWith("tce-")) raw.set(k.slice(4), v.body);
  let contracts = [...raw.values()].map((r) => {
    const c = seed(r),
      v = db["ct-" + c.key];
    c.lastTce = db["tce-" + c.key]?.at?.slice(0, 10) || "2026-12-28";
    if (db.log?.body?.verified?.[c.key] > c.lastTce)
      c.lastTce = db.log.body.verified[c.key];
    if (!v) return c;
    const old = v.body,
      changed = (old.stamp || 0) !== (db["tce-" + c.key]?.rev || 0);
    return {
      ...c,
      ...old,
      version: v.rev,
      lastTce: c.lastTce,
      end: c.end,
      start: c.start,
      tce: r,
      global: c.global,
      div: c.div,
      changed,
      review: changed ? "" : old.review,
    };
  });
  for (const [k, v] of Object.entries(db))
    if (k.startsWith("ct-local")) contracts.push({ ...v.body, version: v.rev });
  return contracts
    .filter((c) => !c.tce || !expired(c.end, day))
    .sort((a, b) => (a.end || "9999").localeCompare(b.end || "9999"));
}
export function period(a, b, y) {
  let from = a > y + "-01-01" ? a : y + "-01-01",
    to = b < y + "-12-31" ? b : y + "-12-31",
    months = 0,
    days = 0;
  if (!a || !b || from > to) return { months, days, from: "", to: "" };
  for (let i = 0; i < 12; i++) {
    let x = Date.UTC(y, i, 1),
      z = Date.UTC(y, i + 1, 0),
      l = Math.max(x, Date.parse(from)),
      h = Math.min(z, Date.parse(to));
    if (l === x && h === z) months++;
    else if (h >= l) days += 1 + (h - l) / 86400000;
  }
  return { from, to, months, days };
}
export const fixed = (price, p, divisor = 30) =>
  round((price * (p.months * divisor + p.days)) / divisor);
export function calc(c, y, day) {
  let err = [],
    wait = [],
    a = alarm(c, day),
    ok = +c.year === y && c.review === day && !c.changed;
  if (c.tce && day < c.lastTce)
    wait.push("Corte anterior ao extrato. Reconstituir o histórico.");
  if (!c.reason || !ok) err.push(...c.div);
  if (c.changed) wait.push("Nova versão do TCE. Rever preços e documentos.");
  if (!c.tce && !c.link) wait.push("Localizar contrato no Tome Conta");
  if (!c.sei || !c.obj || !c.cnpj) wait.push("Completar objeto e processo SEI");
  if (!ok) wait.push("Conferir cobertura, saldos e instrumentos no corte");
  if (
    !c.docs.some(
      (d) => d.read === "Íntegra lida" && d.date <= day && d.source,
    ) ||
    c.docs.some((d) => d.read !== "Íntegra lida" || d.date > day)
  )
    wait.push("Conferir as íntegras do contrato e alterações");
  if (c.issues.some((i) => i.status !== "Resolvida"))
    err.push("Ocorrência aberta");
  const nes = c.notes
    .filter((n) => n.date <= day)
    .map((n) => {
      const ms = c.mov.filter((m) => m.ne === n.ne && m.date <= day);
      const sum = (t) => soma(ms, (m) => (m.type === t ? +m.value : 0));
      const plus = sum("Reforço"),
        minus = sum("Anulação"),
        net = num(n.net) ?? round(+n.original + plus - minus);
      const liq = round(sum("Liquidação") - sum("Estorno de liquidação")),
        paid = round(sum("OB") + sum("Retenção") - sum("Estorno de OB"));
      const left = round(net - liq),
        pay = round(liq - paid);
      if (Math.min(left, pay, liq, paid, net) < 0)
        err.push(n.ne + " com saldo negativo");
      const eligible =
        +n.date.slice(0, 4) === y &&
        n.kind === "Ordinária" &&
        +n.comp.slice(0, 4) === y;
      if (eligible && num(n.cover) == null)
        err.push(n.ne + " sem rateio de cobertura");
      if (+n.cover > net) err.push(n.ne + " acima do empenhado");
      return {
        ...n,
        plus,
        minus,
        net,
        liq,
        paid,
        left,
        pay,
        applied: eligible ? num(n.cover) : 0,
      };
    });
  const active =
    c.start && c.end && c.start <= c.end && period(c.start, c.end, y).from;
  if (!c.start || !c.end || c.start > c.end)
    err.push("Verificar datas do contrato");
  const mem = c.items.map((i, idx) => {
    const p = period(i.from, i.to, y),
      isFixed = i.type === "Mensal";
    let gross = 0,
      remaining = null,
      spent = 0;
    if (i.from < c.start || i.to > c.end || i.from > i.to)
      err.push("Período inválido em " + i.key);
    if (c.items.slice(0, idx).some((j) => j.key === i.key))
      err.push("Identificador de parcela repetido");
    if (
      isFixed &&
      c.items
        .slice(0, idx)
        .some(
          (j) =>
            j.type === "Mensal" &&
            (j.group || "Base") === (i.group || "Base") &&
            j.from <= i.to &&
            j.to >= i.from,
        )
    )
      err.push("Sobreposição de preços na mesma parcela");
    if (p.from) {
      if (i.estimated || !i.source || !i.signed || i.signed > day)
        wait.push("Validar o preço e o instrumento de " + i.key);
      if (i.signed > day) gross = null;
      else if (isFixed && i.annualValue!=null) gross=i.annualValue;
      else if (isFixed && i.fullMonth)
        gross = round(i.price * (+p.to.slice(5, 7) - +p.from.slice(5, 7) + 1));
      else if (isFixed) gross = fixed(+i.price, p, +i.divisor || 30);
      else {
        const byValue = i.type === "Limite";
        remaining = round(
          (+i.qty + (+i.add || 0) - (+i.sub || 0) - +i.used) *
            (byValue ? 1 : +i.price),
        );
        if (remaining < 0) err.push("Consumo excede o contratado");
        if (
          num(i.qty) == null ||
          num(i.used) == null ||
          +i.year !== y ||
          !i.basis ||
          num(i.forecast) == null ||
          num(i.spent) == null
        ) {
          wait.push("Justificar previsão e consumo anual de " + i.key);
          gross = null;
        } else {
          spent = +i.spent;
          gross = round(+i.forecast + spent);
          if (+i.forecast > remaining)
            err.push("Previsão acima do saldo de " + i.key);
        }
      }
    }
    if (
      i.from &&
      i.to &&
      i.type === "Mensal" &&
      i.signed &&
      i.signed > i.from &&
      p.from &&
      i.signed > p.from &&
      i.signed <= day &&
      i.oldPrice != null
    ) {
      const retroEnd = new Date(Date.parse(i.signed) - 86400000)
        .toISOString()
        .slice(0, 10);
      p.retro = fixed(
        i.price - i.oldPrice,
        period(i.from, retroEnd < i.to ? retroEnd : i.to, y),
        +i.divisor || 30,
      );
    }
    const links = nes.filter((n) => n.item === i.key && n.applied);
    let cover = ok ? soma(links, (n) => n.applied) : null;
    if (!isFixed && links.some((n) => n.applied > n.left))
      err.push("Cobertura de consumo excede saldo a liquidar");
    const net =
      gross == null || cover == null
        ? null
        : round(Math.max(0, gross - spent - cover) + spent);
    const excess =
      net == null ? null : round(Math.max(0, cover - gross + spent));
    if (excess > 0) wait.push("Revisar excesso de cobertura em " + i.key);
    if (spent > 0)
      err.push("Consumo realizado sem cobertura. Regularização separada.");
    return {
      ...i,
      ...p,
      begin: i.from,
      finish: i.to,
      remaining,
      spent,
      gross,
      cover,
      net,
      excess,
    };
  });
  if (
    nes.some((n) => n.applied && !mem.some((i) => i.key === n.item && i.from))
  )
    err.push("NE sem trecho correspondente");
  if (active && !mem.some((i) => i.from))
    wait.push("Faltam períodos ou itens do exercício");
  const calculable =
    !!(c.start && c.end && c.start <= c.end) &&
    (!active || mem.some((i) => i.from)) &&
    mem.every((i) => i.gross != null);
  const gross = calculable ? soma(mem, (i) => i.gross) : null;
  const net = calculable && ok ? soma(mem, (i) => i.net) : null;
  const balance =
    num(c.total) != null && num(c.executed) != null
      ? round(+c.total - c.executed)
      : null;
  const gap =
    balance == null || net == null ? null : round(Math.max(0, net - balance));
  if (
    c.terms.some(
      (t) =>
        t.signed <= day &&
        ["Reajuste", "Repactuação", "Reequilíbrio"].includes(t.type) &&
        (!t.effect ||
          !mem.some((i) => i.source.includes(t.ref) && i.begin >= t.effect)),
    )
  )
    wait.push("Reconciliar efeitos dos reajustes com as parcelas");
  if (balance == null || !c.measure)
    wait.push("Validar acumulado e execução medida");
  if (gap > 0 || balance < 0) err.push("Saldo contratual insuficiente");
  if (!c.tce && c.link && !c.reason) wait.push("Documentar verificação do TCE");
  const status = err.length
    ? "Divergência"
    : wait.length
      ? "Pendente"
      : net === 0
        ? "Sem necessidade"
        : "Conferido";
  return {
    ...c,
    err: [...new Set(err)],
    wait: [...new Set(wait)],
    a,
    ok,
    nes,
    mem,
    gross,
    net,
    balance,
    gap,
    status,
    cover: ok ? soma(mem, (i) => i.cover) : null,
  };
}
export function compute(cs, y, d) {
  const result = cs.map((c) => calc(c, y, d)),
    used = new Map();
  for (const c of result)
    for (const n of c.nes) {
      if (used.has(n.ne))
        for (const x of [c, used.get(n.ne)]) {
          x.err.push("NE repetida em dois contratos");
          x.status = "Divergência";
        }
      used.set(n.ne, c);
    }
  return result;
}
export const alerts = (cs, d) =>
  cs.map((c) => ({ key: c.key, ...alarm(c, d) })).filter((a) => a.days <= 90);
export const due = (last, hours, now = Date.now()) =>
  !last || now - Date.parse(last) >= hours * 3600000;

