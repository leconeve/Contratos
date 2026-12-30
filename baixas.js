import pagamentos from "./ordens.js";
import { soma, round } from "./core.js";
export function fiscal(h) {
  let ids = [],
    masked = false;
  for (const m of h
    .toUpperCase()
    .matchAll(
      /\b(?:N\.?F(?:-?S-?E|-?E|S)?|NOTAS?\s+FISCA(?:IS|L))\s*[.:#-]*\s*(?:N[°ºO.]*\s*)?[:. -]*([\d*][\d.*-]*(?:\s*(?:,| E |;|\/)\s*\d[\d.*-]*)*)/g,
    )) {
    for (let val of m[1].split(/\s*(?:,| E |;|\/)\s*/)) {
      val = val.replace(/[.-]+$/, "");
      if (val.includes("*")) masked = true;
      else if ((val && !/^20\d{2}$/.test(val)) || (val && m[1] === val))
        ids.push(val);
    }
  }
  if (masked) ids.push("Mascarada na OB");
  return [...new Set(ids)].join(" · ") || "A conferir";
}
export function entrega(c, day) {
  const obj = (
    c.obj +
    " " +
    c.portal.map((n) => n.hist).join(" ")
  ).toUpperCase();
  const unica = /PARCELA ÚNICA|ENTREGA (?:IMEDIATA|ÚNICA)/.test(
    (c.map?.[14] || "").toUpperCase() + " " + obj,
  );
  const bem =
    /MOBILIÁRIO|MONITORES|WEBCAM|MICROCOMPUTADOR|IMPRESSORA|CADEIRA|CAFÉ|AQUISIÇÃO DE EQUIP|CONFECÇÃO DE ITENS/.test(
      obj,
    );
  const rec =
    /CONTÍNU|CONTINUAD|SOB DEMANDA|POR DEMANDA|LOCAÇÃO|MENSALIDADE|PARCELAD|PRORROGAÇÃO/.test(
      obj,
    ) || c.items.some((i) => i.type === "Mensal");
  const auto =
    bem &&
    !rec &&
    (unica ||
      (c.portal.length === 1 &&
        /MOBILIÁRIO|MONITORES|WEBCAM|MICROCOMPUTADOR|CADEIRA/.test(
          c.obj.toUpperCase(),
        )));
  const immediate =
    c.delivery === "Imediata" || (c.delivery !== "Manter ativo" && auto);
  const entries = c.portal.concat(
    c.nes.filter((n) => !c.portal.some((p) => p.ne === n.ne)),
  );
  const liq = soma(entries, (r) => r.liq),
    net = soma(entries, (r) => r.net),
    paid = soma(entries, (r) => r.paid);
  const target = c.total ?? c.global;
  const settled =
    immediate &&
    target > 0 &&
    liq === target &&
    net === target &&
    entries.every((n) => n.kind !== "DEA" && n.net === n.liq) &&
    !c.issues.some((i) => i.status !== "Resolvida") &&
    !c.err.some((e) => /Portal|repetida|negativo/.test(e)) &&
    !c.changed;
  const expired =
    immediate &&
    !!c.end &&
    c.end < day &&
    c.tce?.[8] === "0" &&
    c.tce[9].length === 0 &&
    !c.terms.some((t) => t.type !== "Contrato") &&
    !c.changed &&
    c.lastTce > c.end &&
    day >= c.lastTce;
  const closed = !!(settled || expired);
  return {
    closed,
    reason: settled
      ? "Liquidação integral"
      : expired
        ? "Vencido sem aditivos"
        : "Em acompanhamento",
    immediate,
    liq: entries.length ? liq : null,
    target,
    remaining: entries.length && target > 0 ? round(target - liq) : null,
    balance: entries.length ? round(net - liq) : null,
    pay: entries.length ? round(liq - paid) : null,
    why:
      c.delivery === "Imediata"
        ? "Indicação manual"
        : unica
          ? "Bem de parcela única"
          : "Aquisição de bens com uma NE vinculada",
  };
}
export function reconcile(list, db, day) {
  const bases = { ...pagamentos },
    index = new Map();
  for (const [k, v] of Object.entries(db))
    if (/^ob-\d{4}$/.test(k)) bases[k.slice(3)] = v.body;
  for (const c of list) {
    c.obs = [];
    for (const n of [...c.portal, ...c.nes])
      index.set(n.ne + "|" + c.cnpj.replace(/\D/g, ""), c);
    c.archive = entrega(c, day);
  }
  const seen = new Set();
  for (const { url, rows } of Object.values(bases)) {
    for (const [ob, ne, doc, dt, value, status, hist, recipient] of rows) {
      const c = index.get(ne + "|" + doc);
      if (!c || dt > day || seen.has(ob + "|" + ne)) continue;
      seen.add(ob + "|" + ne);
      c.obs.push({
        ob,
        ne,
        dt,
        value,
        status,
        hist,
        recipient,
        url,
        nf: fiscal(hist),
      });
    }
  }
  for (const c of list) c.obs.sort((a, b) => b.dt.localeCompare(a.dt));
}

