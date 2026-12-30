import { zipSync, strToU8 } from "./zip.js";
import { date, iso, fonte, br, portal } from "./core.js";
const X = (s) =>
  String(s ?? "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const col = (n) => (n < 26 ? String.fromCharCode(n + 65) : "A" + col(n - 26));
const ns = "http://schemas.openxmlformats.org/",
  main = ns + "spreadsheetml/2006/main",
  rel = ns + "officeDocument/2006/relationships";
const d = (x) => (x ? { v: Date.parse(x) / 86400000 + 25569, s: 4 } : null),
  m = (x) => (x == null ? null : { v: +x, s: 3 }),
  f = (formula, s = 5) => ({ formula, s }),
  fm = (x) => f(x, 6),
  fd = (x) => f(x, 7);
const names = [
  "01 Painel",
  "02 Valores a empenhar",
  "03 Cadastro",
  "04 Histórico",
  "05 Execução",
  "06 Memória",
  "07 Saldos",
  "08 Pendências",
  "09 Fontes",
];
const sheet = (n) => "'" + names[n - 1] + "'!";
function styles() {
  const colors = ["FFFFFF", "FFFFFF", "005E4B", "DDF5EA", "F0F6F5"],
    formats = [0, 0, 0, 164, 165, 0, 164, 165, 164, 10];
  return `<styleSheet xmlns="${main}"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red](&quot;R$&quot; #,##0.00);&quot;–&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="4">${["17352F", "FFFFFF", "205F9E", "006854"].map((v, i) => `<font>${i % 2 ? "<b/>" : ""}<sz val="11"/><color rgb="FF${v}"/><name val="Calibri"/></font>`).join("")}</fonts><fills count="5">${colors.map((c, i) => (i < 2 ? `<fill><patternFill patternType="${i ? "gray125" : "none"}"/></fill>` : `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`)).join("")}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">${formats.map((n, i) => `<xf numFmtId="${n}" fontId="${i === 1 ? 1 : i >= 2 && i <= 4 ? 2 : i === 8 ? 3 : 0}" fillId="${i === 1 ? 2 : i === 8 ? 3 : i >= 5 ? 4 : 0}" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1" applyFill="1" applyFont="1"><alignment vertical="center" wrapText="1"/></xf>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="4">${["BDEBD8", "FFF1B8", "FFD9D2", "E5E9EC"].map((x) => `<dxf><fill><patternFill patternType="solid"><bgColor rgb="FF${x}"/></patternFill></fill></dxf>`).join("")}</dxfs></styleSheet>`;
}
function xml(rows, i) {
  const w = rows[0].length,
    status = i === 1 ? "T" : i === 7 ? "G" : "";
  let conditions = status
    ? `<conditionalFormatting sqref="${status}2:${status}${rows.length}">${["Conferido", "Pendente", "Divergência", "Sem necessidade"].map((s, j) => `<cfRule type="cellIs" dxfId="${j}" priority="${j + 1}" operator="equal"><formula>"${s}"</formula></cfRule>`).join("")}</conditionalFormatting>`
    : "";
  if (!i)
    conditions = ["B6:B8", "B11:B12"]
      .map(
        (r, k) =>
          `<conditionalFormatting sqref="${r}"><cfRule type="dataBar" priority="${k + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="${k ? "FFEBB559" : "FF64C6A6"}"/></dataBar></cfRule></conditionalFormatting>`,
      )
      .join("");
  return `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" state="frozen"/></sheetView></sheetViews><cols>${rows[0].map((v, j) => `<col min="${j + 1}" max="${j + 1}" width="${i === 0 ? [37, 32, 82][j] : /Observa|cláus|Objeto|Justific|Fonte|Histórico|Link|Diverg|Providência|Documento/.test(v) ? 55 : /Empresa|Contratada/.test(v) ? 38 : Math.min(30, Math.max(19, v.length + 3))}" customWidth="1"/>`).join("")}</cols><sheetData>${rows
    .map(
      (r, k) =>
        `<row r="${k + 1}" ht="${!k ? 34 : i === 3 ? 112 : i === 1 || i === 7 ? 74 : i === 8 ? 65 : 42}" customHeight="1">${r
          .map((val, j) => {
            if (val == null || val === "") return "";
            let { v, formula, s } =
                typeof val === "object" ? val : { v: val, s: 2 },
              label = col(j) + (k + 1);
            if (!k) s = 1;
            return `<c r="${label}" s="${s}"${formula || typeof v === "number" ? "" : ' t="inlineStr"'}>${formula ? "<f>" + X(formula) + "</f>" : typeof v === "number" ? "<v>" + v + "</v>" : "<is><t>" + X(v) + "</t></is>"}</c>`;
          })
          .join("")}</row>`,
    )
    .join(
      "",
    )}</sheetData>${i && rows.length > 1 ? `<autoFilter ref="A1:${col(w - 1)}${rows.length}"/>` : ""}${conditions}<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}
export function workbook(cs, y, cut) {
  const headers = [
    "ARPE  ·  UG 410201|Valor|Controle de saldos e apostilamentos",
    "Ordem|Contrato|Empresa|CNPJ|Objeto|Tipo|SEI|Início vigência|Fim vigência|Mensal|Global vigente|Início a empenhar|Fim a empenhar|Meses|Dias|Saldo consumo|Bruto|Cobertura aplicável|Líquido a empenhar|Conferência|Observações",
    "Contrato|Empresa|CNPJ|Objeto|Modalidade|Licitação|SEI|Início|Fim|Original|Global|Acumulado|Execução medida|Medição|Situação|Global mapa|Mensal mapa",
    "Contrato|Instrumento|Nº|Data registrada|Início|Fim|Efeitos|Anterior|Atualizado|Variação|Incremental|Valor do extrato|Justificativa e fonte|Critério",
    "Contrato|Ano|NE|Emissão|Original|Reforços|Anulações|Líquido|Liquidado|Pago|A liquidar|A pagar|Competência|Histórico|SEI|Instrumento|Classe|Líquido portal|Parcela|Cobertura|Documento auxiliar|Movimento|Data movimento|Valor movimento|Nota fiscal da OB|Situação OB",
    "Contrato|Parcela|Tipo|Início preço|Fim preço|Unitário|Divisor|Início anual|Fim anual|Meses|Dias|Qtd. ou limite|Acréscimos|Supressões|Consumido|Saldo consumo|Ano rateio|Previsão futura|Sem cobertura|Bruto|Cobertura|Excesso|Líquido|Fonte e rateio|Assinatura|Grupo|Mensal anterior|Retroativo incluído no bruto (corte original)",
    "Contrato|Empresa|Acumulado|Empenhado|Liquidado|Pago|A liquidar|A pagar|A executar|% medido / acumulado|A empenhar|Insuficiência",
    "Contrato|Divergência|Valor|Risco|Providência|Documento|Situação",
    "Contrato|Fonte|Link|Corte / consulta|Leitura|Filtros e cláusulas|Observações",
  ];
  const data = headers.map((h) => [h.split("|")]),
    [p, gap, cad, hist, exec, mem, sal, issues, docs] = data;
  const Y = sheet(1) + "$B$2",
    last = cs.length + 1,
    range = (s, k) => sheet(s) + k + "2:" + k + last;
  const sum = (k, s = 7) =>
    fm(`IF(COUNT(${range(s, k)})=0,"",SUM(${range(s, k)}))`);
  p.push(
    [
      "Exercício",
      y,
      "Edite o ano para simular outros períodos. Revalide os documentos e a cobertura no painel web.",
    ],
    [
      "Corte",
      d(cut),
      "Fotografia da base. Para trocar a data, gere outro arquivo.",
    ],
    [
      "Contratos",
      f("COUNTA(" + range(2, "B") + ")"),
      "Valores em azul são entradas. Campos vazios indicam ausência de dados ou item inaplicável.",
    ],
    [
      "Contratado acumulado",
      sum("C"),
      "Valores cadastrados. Não somar os aditivos aos globais atualizados.",
    ],
    [
      "Empenhado líquido",
      sum("D"),
      "Execução financeira acumulada até o corte.",
    ],
    ["Liquidado", sum("E")],
    ["Pago conciliado", sum("F")],
    ["Saldo a executar", sum("I")],
    ["A liquidar", sum("G")],
    [
      "Confirmado líquido",
      fm(
        `IF(COUNTIF(${range(2, "T")},"Conferido")=0,"",SUMIF(${range(2, "T")},"Conferido",${range(2, "S")}))`,
      ),
      "Somente parcelas conferidas no exercício exportado.",
    ],
    [
      "Estimativa bruta",
      fm(
        `SUMIF(${range(2, "T")},"Pendente",${range(2, "Q")})+SUMIF(${range(2, "T")},"Divergência",${range(2, "Q")})`,
      ),
      "Inclui divergências com valores preliminares. Não usar como solicitação.",
    ],
    [
      "Pendências e divergências",
      f(
        `COUNTIF(${range(2, "T")},"Pendente")+COUNTIF(${range(2, "T")},"Divergência")`,
      ),
    ],
    [
      "Globais publicados",
      sum("K", 2),
      "Referência de cadastro. O período pode variar por contrato.",
    ],
    ["Saldo liquidado a pagar", sum("H")],
    [
      "Referências financeiras",
      null,
      "A aba 05 contém linhas de NE e linhas auxiliares de movimentos, sem repetir os totais.",
    ],
  );
  const nrows =
    1 +
    cs.reduce(
      (a, c) =>
        a +
        (c.portal?.length || 0) +
        c.nes.length +
        (c.obs?.length || 0) +
        c.mov.filter((u) => u.date <= cut).length,
      0,
    );
  for (const c of cs) {
    let r = gap.length + 1,
      first = mem.length + 1,
      neStart = exec.length + 1;
    const ref = (k, s = 3) => sheet(s) + k + r;
    cad.push([
      c.no,
      c.company,
      c.cnpj,
      c.obj,
      c.mod,
      c.proc,
      c.sei,
      d(c.start),
      d(c.end),
      m(c.original),
      m(c.global),
      m(c.total),
      m(c.executed),
      c.measure,
      c.a.label,
      m(br(c.map?.[15])),
      c.map?.[14],
    ]);
    const ts = (c.tce?.[9] || []).map(([n, dt, v, s, x]) => [
      c.no,
      "Extrato TCE",
      n,
      d(iso(dt)),
      ...v.split(" a ").map((z) => d(iso(z))),
      null,
      null,
      null,
      null,
      null,
      m(br(x)),
      s,
      "Verificar efeitos",
    ]);
    c.terms.forEach((t) =>
      ts.push([
        c.no,
        t.type,
        t.ref,
        d(t.signed),
        d(t.from),
        d(t.to),
        d(t.effect),
        m(t.before),
        m(t.after),
        null,
        m(t.delta),
        null,
        t.source,
        t.sw,
      ]),
    );
    for (const row of ts.sort((a, b) => a[3].v - b[3].v)) {
      let n = hist.length + 1;
      row[9] = fm(`IF(COUNT(H${n}:I${n})=2,I${n}-H${n},"")`);
      hist.push(row);
    }
    for (const n of c.nes) {
      const j = exec.length + 1,
        calc = (t) =>
          `SUMIFS(X$2:X$${nrows},C$2:C$${nrows},C${j},V$2:V$${nrows},"${t}")`;
      exec.push([
        c.no,
        +n.date.slice(0, 4),
        n.ne,
        d(n.date),
        m(n.original),
        fm(calc("Reforço")),
        fm(calc("Anulação")),
        fm(`IF(ISNUMBER(R${j}),R${j},E${j}+F${j}-G${j})`),
        fm(calc("Liquidação") + "-" + calc("Estorno de liquidação")),
        fm(calc("OB") + "+" + calc("Retenção") + "-" + calc("Estorno de OB")),
        fm(`H${j}-I${j}`),
        fm(`I${j}-J${j}`),
        n.comp,
        n.source,
        n.sei,
        n.ref,
        n.kind,
        m(n.net),
        n.item,
        m(n.applied),
      ]);
    }
    for (const n of c.portal || []) {
      if (c.nes.some((x) => x.ne === n.ne)) continue;
      const j = exec.length + 1;
      exec.push([
        c.no,
        +n.ano,
        n.ne,
        null,
        null,
        null,
        null,
        m(n.net),
        m(n.liq),
        m(n.paid),
        fm("H" + j + "-I" + j),
        fm("I" + j + "-J" + j),
        null,
        n.hist,
        null,
        n.link,
        n.kind,
        m(n.net),
      ]);
    }
    for (const url of new Set((c.portal || []).map((n) => n.url)))
      docs.push([
        c.no,
        "Despesas Detalhadas PE",
        url,
        null,
        "Extrato consultado",
        "UG 410201 · ano da NE",
        "Sem conciliação individual de OB",
      ]);
    let neEnd = exec.length;
    for (const o of c.obs || [])
      exec.push([
        c.no,
        +o.ne.slice(0, 4),
        o.ne,
        ...Array(10).fill(null),
        o.hist,
        ...Array(6).fill(null),
        o.ob,
        "OB publicada",
        d(o.dt),
        m(o.value),
        o.nf,
        o.status,
      ]);
    for (const url of new Set((c.obs || []).map((o) => o.url)))
      docs.push([
        c.no,
        "Pagamentos PE",
        url,
        null,
        "Extrato consultado",
        "UG 410201 · NE e CNPJ",
        "NF extraída da finalidade da OB",
      ]);
    for (const u of c.mov.filter((u) => u.date <= cut))
      exec.push([
        c.no,
        null,
        u.ne,
        ...Array(9).fill(null),
        u.comp,
        u.source,
        ...Array(6).fill(null),
        u.doc,
        u.type,
        d(u.date),
        m(u.value),
      ]);
    for (const i of c.mem) {
      const j = mem.length + 1,
        H = "H" + j,
        I = "I" + j,
        J = "J" + j,
        K = "K" + j;
      let full = `MONTH(${I})-MONTH(${H})+1-IF(DAY(${H})=1,0,1)-IF(${I}=DATE(YEAR(${I}),MONTH(${I})+1,0),0,1)`;
      let days = `IF(MONTH(${H})=MONTH(${I}),IF(${J}=1,0,${I}-${H}+1),IF(DAY(${H})=1,0,DATE(YEAR(${H}),MONTH(${H})+1,1)-${H})+IF(${I}=DATE(YEAR(${I}),MONTH(${I})+1,0),0,DAY(${I})))`;
      const coverage =
        neEnd < neStart
          ? "0"
          : `SUMIF(${sheet(5)}S${neStart}:S${neEnd},B${j},${sheet(5)}T${neStart}:T${neEnd})`;
      mem.push([
        c.no,
        i.key,
        i.type,
        d(i.begin),
        d(i.finish),
        m(i.price),
        +i.divisor || 30,
        fd(
          `IF(OR(YEAR(D${j})>${Y},YEAR(E${j})<${Y}),"",MAX(D${j},DATE(${Y},1,1)))`,
        ),
        fd(`IF(${H}="","",MIN(E${j},DATE(${Y},12,31)))`),
        f(`IF(${H}="",0,MAX(0,${full}))`),
        f(`IF(${H}="",0,${days})`),
        i.qty,
        i.add,
        i.sub,
        i.used,
        fm(
          `IF(COUNT(L${j},O${j})=2,ROUND((L${j}+M${j}-N${j}-O${j})*IF(C${j}="Limite",1,F${j}),2),"")`,
        ),
        i.year,
        m(i.forecast),
        m(i.spent),
        fm(
          `IF(${H}="",0,IF(Y${j}>${sheet(1)}B3,"",IF(C${j}="Mensal",IF(AND(ISNUMBER(F${j}),G${j}>0),ROUND(F${j}*(${i.fullMonth ? "MONTH(" + I + ")-MONTH(" + H + ")+1" : J + "+" + K + "/G" + j}),2),""),IF(AND(Q${j}=${Y},COUNT(R${j}:S${j})=2,ISNUMBER(P${j}),${i.basis ? 1 : 0}=1),R${j}+S${j},""))))`,
        ),
        c.ok ? fm(`IF(${Y}=${y},${coverage},"")`) : null,
        fm(`IF(COUNT(T${j}:U${j})=2,MAX(0,U${j}-T${j}+S${j}),"")`),
        fm(`IF(COUNT(T${j}:U${j})=2,MAX(0,T${j}-S${j}-U${j})+S${j},"")`),
        [i.source, i.basis].join(" "),
        d(i.signed),
        i.group,
        m(i.oldPrice),
        i.retro == null ? null : fm(`IF(${Y}=${y},${i.retro},"")`),
      ]);
    }
    const count = c.mem.length,
      mr = (k) => sheet(6) + k + first + ":" + k + mem.length;
    const tot = (k, s = 6) =>
      count ? f(`IF(COUNT(${mr(k)})=${count},SUM(${mr(k)}),"")`, s) : null;
    const empty = `OR(YEAR(H${r})>${Y},YEAR(I${r})<${Y})`;
    const gross = count
      ? fm(
          `IF(${empty},0,IF(OR(COUNT(${mr("H")})=0,COUNT(${mr("T")})<${count}),"",SUM(${mr("T")})))`,
        )
      : fm(`IF(${empty},0,"")`);
    const av = (k) =>
      count
        ? fd(`IF(COUNT(${mr(k)})=0,"",${k === "H" ? "MIN" : "MAX"}(${mr(k)}))`)
        : null;
    gap.push([
      r - 1,
      c.no,
      c.company,
      c.cnpj,
      c.obj,
      [...new Set(c.items.map((i) => i.type))].join(" + ") || "A apurar",
      c.sei,
      fd(ref("H")),
      fd(ref("I")),
      count === 1 && c.mem[0].type === "Mensal"
        ? fm(sheet(6) + "F" + first)
        : null,
      c.global == null ? null : fm(ref("K")),
      av("H"),
      av("I"),
      tot("J", 5),
      tot("K", 5),
      count ? fm(`IF(COUNT(${mr("P")})=0,"",SUM(${mr("P")}))`) : null,
      gross,
      tot("U"),
      count
        ? f(`IF(OR(Q${r}="",COUNT(${mr("W")})<${count}),"",SUM(${mr("W")}))`, 8)
        : c.net === 0
          ? f(`IF(${Y}=${y},0,"")`, 8)
          : null,
      f(`IF(${Y}=${y},"${c.status}","Pendente")`),
      [...c.err, ...c.wait, c.reason].filter(Boolean).join(" · "),
    ]);
    const moneyExec = (k) =>
      neStart <= neEnd
        ? fm(`SUM(${sheet(5)}${k}${neStart}:${k}${neEnd})`)
        : null;
    sal.push([
      c.no,
      c.company,
      fm(`IF(ISNUMBER(${ref("L")}),${ref("L")},"")`),
      ...["H", "I", "J", "K", "L"].map(moneyExec),
      fm(`IF(COUNT(C${r},${ref("M")})=2,C${r}-${ref("M")},"")`),
      f(`IF(AND(ISNUMBER(I${r}),C${r}>0),${ref("M")}/C${r},"")`, 9),
      fm(`IF(ISNUMBER(${ref("S", 2)}),${ref("S", 2)},"")`),
      fm(`IF(COUNT(I${r},K${r})=2,MAX(0,K${r}-I${r}),"")`),
    ]);
    for (const s of [...c.err, ...c.wait])
      issues.push([
        c.no,
        s,
        m(s.includes("insuficiente") ? c.gap : null),
        c.err.includes(s) ? "Alto" : "Revisão",
        "Conferir com gestor e documentar a solução",
        "Instrumentos, SEI e execução",
        c.status,
      ]);
    c.issues.forEach((u) =>
      issues.push([
        c.no,
        u.name,
        m(u.value),
        u.risk,
        u.action,
        "Ver ficha",
        u.status,
      ]),
    );
    if (c.tce)
      docs.push([
        c.no,
        "Tome Conta",
        c.tce[0],
        d(c.lastTce || "2026-12-28"),
        "Extrato consultado",
        "UG 410201 · " + c.cnpj,
        "Conferir íntegra e efeitos financeiros.",
      ]);
    if (c.map)
      docs.push([
        c.no,
        "Mapa ARPE",
        fonte,
        d("2026-12-28"),
        "Extrato consultado",
        "Ordem " + c.map[0] + " · base 03/12/2026",
        "NE de referência " + c.map[5],
      ]);
    c.docs.forEach((u) =>
      docs.push([c.no, u.source, u.url, d(u.date), u.read, u.page, u.notes]),
    );
  }
  const files = {},
    add = (path, s) =>
      (files[path] = strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s,
      ));
  const rels = (a) =>
    `<Relationships xmlns="${ns}package/2006/relationships">${a.map(([k, t], j) => `<Relationship Id="rId${j + 1}" Type="${rel}/${k}" Target="${t}"/>`).join("")}</Relationships>`;
  const paths = names.map((_, i) => "worksheets/sheet" + (i + 1) + ".xml");
  add("_rels/.rels", rels([["officeDocument", "xl/workbook.xml"]]));
  add(
    "xl/_rels/workbook.xml.rels",
    rels([...paths.map((s) => ["worksheet", s]), ["styles", "styles.xml"]]),
  );
  add("xl/styles.xml", styles());
  add(
    "xl/workbook.xml",
    `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
  );
  add(
    "[Content_Types].xml",
    `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[...paths, "styles.xml", "workbook.xml"].map((s, i) => `<Override PartName="/xl/${s}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${i < 9 ? "worksheet" : i === 9 ? "styles" : "sheet.main"}+xml"/>`).join("")}</Types>`,
  );
  data.forEach((r, i) => add("xl/" + paths[i], xml(r, i)));
  return zipSync(files);
}


export function filteredBook(rows){const names=["Execução"],data=[rows]
  const files = {},
    add = (path, s) =>
      (files[path] = strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s,
      ));
  const rels = (a) =>
    `<Relationships xmlns="${ns}package/2006/relationships">${a.map(([k, t], j) => `<Relationship Id="rId${j + 1}" Type="${rel}/${k}" Target="${t}"/>`).join("")}</Relationships>`;
  const paths = names.map((_, i) => "worksheets/sheet" + (i + 1) + ".xml");
  add("_rels/.rels", rels([["officeDocument", "xl/workbook.xml"]]));
  add(
    "xl/_rels/workbook.xml.rels",
    rels([...paths.map((s) => ["worksheet", s]), ["styles", "styles.xml"]]),
  );
  add("xl/styles.xml", styles());
  add(
    "xl/workbook.xml",
    `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
  );
  add(
    "[Content_Types].xml",
    `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[...paths, "styles.xml", "workbook.xml"].map((s, i) => `<Override PartName="/xl/${s}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${i < 1 ? "worksheet" : i === 1 ? "styles" : "sheet.main"}+xml"/>`).join("")}</Types>`,
  );
  data.forEach((r, i) => add("xl/" + paths[i], xml(r, 2)));
  return zipSync(files);
}

