import dados from "./estado.js";
import { moeda, date, round, soma } from "./core.js";
export function cruzar(cs, db, day) {
  let bases = { ...dados },
    pending = [];
  for (const [k, v] of Object.entries(db))
    if (/^pe-\d{4}$/.test(k)) bases[k.slice(3)] = v.body;
  for (const c of cs) {
    c.portal = [];
    c.refs = new Set(
      [...(c.tce?.[9] || []).map((t) => t[3]), c.map?.[5] || ""]
        .join(" ")
        .match(/\d{4}NE\d+/g) || [],
    );
  }
  for (const [ano, { rows, url }] of Object.entries(bases)) {
    const dt = url.match(/_(\d{8})\.csv$/)?.[1];
    if (!dt || dt > day.replaceAll("-", "")) continue;
    for (const [ne, doc, hist, el, net, liq, paid] of rows) {
      if (ne.slice(0, 4) !== ano) continue;
      const pool = cs.filter((c) => c.cnpj.replace(/\D/g, "") === doc);
      if (!pool.length) continue;
      let nums = [
        ...hist.matchAll(
          /(?:CONTRATO|CT|CONTR\.)[^\d]{0,30}(\d{1,4})\s*[\/.-]\s*(20\d\d|\d\d)\b/gi,
        ),
      ].map((m) => m[1].padStart(3, "0") + "/20" + m[2].slice(-2));
      let hit = pool.filter((c) => nums.includes(c.no) || c.refs.has(ne));
      let row = {
        ne,
        doc,
        hist,
        ano,
        net,
        liq,
        paid,
        url,
        kind: el === "92" ? "DEA" : "Do exercício",
        dt,
      };
      if (hit.length !== 1 || nums.some((n) => n !== hit[0]?.no)) {
        pending.push(row);
        continue;
      }
      let c = hit[0];
      row.link = c.refs.has(ne)
        ? "NE do instrumento ou mapa"
        : "Contrato no histórico";
      c.portal.push(row);
    }
  }
  for (let c of cs) {
    for (const r of c.portal) {
      let n = c.nes.find((n) => n.ne === r.ne);
      if (
        n &&
        ["net", "liq", "paid"].some(
          (k) => r[k] != null && Math.abs(n[k] - r[k]) > 0.005,
        )
      ) {
        c.err.push("Diferença entre cadastro e Portal em " + r.ne);
        c.status = "Divergência";
      }
      if (+r.ano === +c.year && !n && r.kind !== "DEA" && r.net > 0) {
        c.wait.push("Conferir cobertura da " + r.ne);
        if (c.status === "Conferido") c.status = "Pendente";
      }
    }
  }
  return pending;
}
const part = (n, i) => n.split(" ")[i];
function grupo(n) {
  const u =
    "zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove".split(
      " ",
    );
  if (n < 20) return u[n];
  if (n === 100) return "cem";
  let a =
      n < 100
        ? part(
            "_ _ vinte trinta quarenta cinquenta sessenta setenta oitenta noventa",
            Math.floor(n / 10),
          )
        : part(
            "_ cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos",
            Math.floor(n / 100),
          ),
    b = n % (n < 100 ? 10 : 100);
  return a + (b ? " e " + grupo(b) : "");
}
export function extenso(x) {
  let n = Math.round(x * 100),
    v = Math.floor(n / 100),
    s = n % 100,
    p = [];
  for (const [base, label] of [
    [1e9, "bilhão"],
    [1e6, "milhão"],
    [1e3, "mil"],
    [1, ""],
  ]) {
    let t = Math.floor(v / base) % 1000;
    if (!t) continue;
    p.push(
      (p.length ? (t < 100 || t % 100 === 0 ? " e " : " ") : "") +
        (base === 1000 && t === 1 ? "" : grupo(t) + (label ? " " : "")) +
        (t > 1 ? label.replace("ão", "ões") : label),
    );
  }
  return (
    (v
      ? p.join("") +
        (v % 1e6 === 0 ? " de" : "") +
        (v === 1 ? " real" : " reais")
      : s
        ? ""
        : "zero reais") +
    (s
      ? (v ? " e " : "") + grupo(s) + (s === 1 ? " centavo" : " centavos")
      : "")
  );
}
export function carta(c, y) {
  let emp = c.map?.[1] || c.company,
    limp = c.no === "007/2022",
    fix = c.mem.filter((i) => i.from && i.type === "Mensal"),
    val = c.status === "Conferido" ? c.net : null;
  let amount = (n) => moeda(n) + " (" + extenso(n) + ")";
  let label =
    fix.length === 1 && c.mem.length === 1
      ? "cujo valor mensal atualizado é de " + amount(fix[0].price)
      : "com remuneração conforme memória de cálculo anexa";
  const draft = !(val > 0 && c.docAd && (c.docCt || limp));
  return (
    (draft ? "MINUTA PARA CONFERÊNCIA • NÃO ENCAMINHAR\n\n" : "") +
    `Ao Senhor
Thiago Gomes
Gerência Orçamentária, Financeira e Contábil

À CAF
Para Ciência

Assunto: Termo de Apostilamento/${y} – Contrato Arpe nº ${c.no} – ${emp}.

Prezados,

CONSIDERANDO o Contrato Arpe nº ${c.no}, celebrado com a empresa ${emp}, inscrita no CNPJ sob o nº ${c.cnpj}, ${label}, com data final de vigência em ${date(c.end)}, conforme contrato (Doc. SEI nº ${c.docCt || (limp ? "37111203" : "[informar]")}) e Termo Aditivo (Doc. SEI nº ${c.docAd || "[informar o instrumento vigente]"});

CONSIDERANDO que o valor restante a ser executado no exercício de ${y} corresponde a ${val > 0 ? amount(val) : "[valor líquido a validar]"};

Solicitamos a elaboração da respectiva Nota de Empenho para o período remanescente do contrato em ${y}, bem como as providências junto à Coordenadoria Jurídica para elaboração do correspondente Termo de Apostilamento.

Empresa: ${emp}
CNPJ: ${c.cnpj}
Contrato Arpe nº: ${c.no} (${limp ? "DEDETIZAÇÃO" : c.obj || "[informar objeto]"})
Vigência: até ${date(c.end)}

Recife, data da assinatura eletrônica.

Atenciosamente,

Ana Victória Ferreira Siqueira
Assistente Técnica Administrativa
ARPE - Gerência Administrativa e de Planejamento

EDUARDO ROGERIO DA SILVA JR
Gerente Administrativo, de Planejamento e Predial
ARPE - Gerência Administrativa e de Planejamento`
  );
}

