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
function sourceList(){
 const rows=db.portal?.body?.rows||[]
 return rows.map(n=>({...n,asOf:db.portal.body.asOf}))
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
 entries=ledger(cs,sourceList(),config().links,day)
 pending=entries.filter(n=>!n.c)
 for(const c of cs){
   c.portal=c.entries.filter(n=>!n.manual).map(n=>({...n,link:n.reason,kind:n.kind||"A conferir",hist:n.hist||"",dt:(n.date||n.asOf).replaceAll("-",""),url:"https://www.transparencia.pe.gov.br/"}))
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
 return `<section><div class="row"><h2>Fontes · consulta diária às 6h (Recife)</h2>${btn("refreshGap","Atualizar agora","refresh-cw")}</div>${["tome","portal"].map(id=>{
 const s=db[id]?.body
 return `<div class="gapLine"><b>${id==="tome"?"Tome Conta":"Portal da Transparência"}</b> · ${s?.success?clock(s.success):"Sem carga confirmada"} · ${s?.asOf?date(s.asOf):"—"}
 ${s?.error?tag(s.error,"red"):s?.asOf<hoje()?tag("Dados anteriores a hoje","orange"):""}
 <details><summary>${s?.changes?.length||0} incluídos ou alterados · ${s?.removed?.length||0} ausentes na nova carga</summary>${esc(s?.changes?.join(", "))}<p>${esc(s?.removed?.join(", "))}</p></details></div>`
 }).join("")}</section>`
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