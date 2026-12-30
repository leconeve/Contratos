import {round,soma} from "./core.js"
import {calculate} from "./valor-periodo.js"

export const types=[
 ["Serviço contínuo",true,true,/continu|vigilância|limpeza/i],
 ["Serviço não contínuo",false,false,/serviço pontual|não contínuo/i],
 ["Fornecimento contínuo",true,false,/fornecimento contínuo/i],
 ["Pronta entrega",false,false,/pronta entrega|entrega (única|imediata)/i],
 ["Fornecimento parcelado de materiais",false,false,/parcelad/i],
 ["Obras e serviços de engenharia",false,false,/obra |engenharia/i],
 ["Locação",true,true,/locação|aluguel/i]
].map(([name,renew,uniform,pattern])=>({name,renew,uniform,pattern}))
export const states=["Ativos","Encerramento pendente","Arquivo histórico"]
export const digits=s=>String(s||"").replace(/\D/g,"")
export const subject=c=>JSON.stringify([c.obj,c.delivery,c.terms.filter(t=>/objeto|escopo/i.test(t.source)).map(t=>[t.ref,t.source]),c.externalObject])
export function category(c,custom=[]){
 const suggestion=c.delivery==="Imediata"||c.archive.immediate?types[3]:
 [3,2,1,4,6,5,0].map(i=>types[i]).find(t=>t.pattern.test(c.obj))
 const signed=c.control?.subject===subject(c)&&[...types,...custom].find(t=>t.name===c.control.category)
 return {name:signed?.name||"A classificar",suggestion:suggestion?.name,renew:signed?signed.renew:!c.archive.immediate&&suggestion!==types[3],uniform:!!signed?.uniform}
}
export function linkNote(n,contracts,manual){
 const fixed=contracts.filter(c=>c.notes.some(x=>x.ne===n.ne))
 if(fixed.length)return {contract:fixed.length===1?fixed[0]:null,choices:fixed,reason:"Registro manual"}
 if(manual)return {contract:contracts.find(c=>c.key===manual),choices:[],reason:"Vínculo confirmado"}
 const numbers=Array.from((n.hist||"").matchAll(/(?:contrato|ct|contr\.)[^\d]{0,25}(\d{1,4})\s*[\/.-]\s*(\d{2,4})\b/gi),m=>+m[1]+"/"+m[2].slice(-2))
 const candidates=contracts.filter(c=>digits(c.cnpj)&&digits(c.cnpj)===digits(n.doc)).map(c=>{
   const period=n.comp||n.date?.slice(0,7)
   const number=+c.no.split("/")[0]+"/"+c.no.slice(-2)
   const sei=!!digits(n.sei)&&digits(n.sei)===digits(c.sei)
   const valid=period&&period>=c.start.slice(0,7)&&period<=c.end.slice(0,7)
   const object=(c.obj||"").toLowerCase().split(/\W+/).some(w=>w.length>5&&n.hist?.toLowerCase().includes(w))
   const nature=!!n.el&&c.notes.some(m=>m.el===n.el)
   const hit=numbers.includes(number)||c.refs?.has(n.ne)
   return {c,ok:valid&&!numbers.some(x=>x!==number)&&(!n.sei||!c.sei||sei)&&(hit||sei&&(object||nature)),rank:4*Number(!!hit)+3*Number(sei)+Number(object)+Number(nature)+Number(!!valid)}
 }).sort((a,b)=>b.rank-a.rank)
 const hits=candidates.filter(x=>x.ok)
 return {contract:hits.length===1?hits[0].c:null,choices:candidates.map(x=>x.c),reason:"CNPJ, instrumento ou SEI e período"}
}
export function ledger(contracts,source,manual,day){
 const rows=new Map()
 for(const c of contracts){
   c.entries=[]
   for(const n of c.nes){
     const row={...n,c,ano:n.ne.slice(0,4),manual:true}
     if(+row.ano<+day.slice(0,4)){
       const moves=c.mov.filter(m=>m.ne===n.ne&&m.date<=day)
       row.yearLiq=soma(moves.filter(m=>m.date.startsWith(row.ano)),m=>m.type==="Liquidação"?+m.value:m.type==="Estorno de liquidação"?-m.value:0)
       row.yearPaid=soma(moves.filter(m=>m.date.startsWith(row.ano)),m=>["OB","Retenção"].includes(m.type)?+m.value:m.type==="Estorno de OB"?-m.value:0)
     }
     if(rows.has(n.ne)){rows.get(n.ne).conflict=true;c.ambiguous=true;continue}
     rows.set(n.ne,row)
   }
 }
 for(const n of source){
   if(n.date>day||n.asOf>day)continue
   const current=rows.get(n.ne)
   if(current){
     current.conflict=!!current.conflict||!current.manual||["net","liq","paid"].some(k=>n[k]!=null&&n[k]!==current[k])
     for(const k of ["el","sub","fund","action","subaction"])current[k]||=n[k]
     continue
   }
   const {contract:c,choices,reason}=linkNote(n,contracts,manual[n.ne])
   rows.set(n.ne,{...n,ano:n.ne.slice(0,4),c,choices,reason})
 }
 for(const row of rows.values())row.c?.entries.push(row)
 return [...rows.values()]
}
export function plan(c,y){
 if(c.valuationPending)return null
 if(c.valuation)return Number(calculate(c.valuation,y).annual)/100
 return c.gross
}
export function periodStats(c,y,day){
 if(!c.valuation||c.valuationPending)return null
 const {from,until,due}=calculate(c.valuation,y,day)
 const list=c.mov.filter(m=>m.date<=day&&["Liquidação","Estorno de liquidação"].includes(m.type))
 const unknown=c.entries.some(n=>n.conflict||(!n.manual&&n.liq!==0))||list.some(m=>!m.comp||
   (m.comp===from.slice(0,7)&&!from.endsWith("-01")||m.comp===until.slice(0,7)&&!until.endsWith("-01")))
 const total=soma(list.filter(m=>m.comp>=from.slice(0,7)&&m.comp<until.slice(0,7)),m=>m.value*(m.type==="Liquidação"?1:-1))
 return {from,until,due:Number(due)/100,liq:unknown?null:total}
}
export function stats(c,y,day,today){
 const rows=c.entries.filter(n=>+n.ano===y&&!["DEA","Restos a pagar"].includes(n.kind))
 const total=k=>rows.some(n=>n[k]==null||n.conflict)||c.ambiguous?null:soma(rows,n=>n[k])
 const net=total("net"),liq=total("liq")==null?null:soma(rows,r=>r.yearLiq??r.liq),paid=total("paid")==null?null:soma(rows,r=>r.yearPaid??r.paid),budget=plan(c,y)
 const ctl=c.control||{},margin=Number(ctl.margin??10)
 const pct=budget>0&&liq!=null?liq/budget*100:null
 const schedule=ctl.schedules?.[y]||[]
 const expected=schedule.filter(x=>x.date<=day).at(-1)?.pct
 const period=periodStats(c,y,day)
 const balance=c.balance
 const critical=[],warn=[]
 if(liq!=null&&budget>0&&liq>budget)critical.push("Execução acima do planejamento")
 if(liq!=null&&net!=null&&liq>net)critical.push("Liquidação superior ao empenhado")
 if(balance<0||c.gap>0||period?.liq>period?.due)critical.push("Saldo contratual insuficiente")
 if(pct!=null&&expected!=null){
   if(Math.abs(pct-expected)>margin+1e-8)warn.push("Desvio do cronograma")
   if(expected>0&&expected<100&&pct>expected+margin&&schedule.at(-1)?.pct===100)
     critical.push("Risco de esgotamento antecipado")
 }
 const missing=!rows.length||pct==null||net==null||net===0
 const level=critical.length?"red":warn.length?"orange":missing?"gray":"green"
 const causes=[...critical,...warn]
 const fingerprint=JSON.stringify([y,budget,net,liq,paid,c.balance,c.gap,period?.due,period?.liq,margin,schedule,expected,causes,
   rows.map(n=>[n.ne,n.net,n.liq,n.paid,n.cover,!!n.conflict]).sort(),c.mov.filter(m=>m.date<=day&&m.ne.startsWith(String(y))).map(m=>[m.ne,m.doc,m.type,m.value,m.date,m.comp]),c.valuation?.events,ctl.plans?.[y]?.length])
 const last=c.decisions?.filter(d=>d.year===y).at(-1)
 const ack=last?.signature===fingerprint&&last.until>today&&!last.undo&&last.level===level?last:null
 const open=c.issues.some(i=>i.status!=="Resolvida")||c.err.length||c.entries.some(n=>n.conflict||n.net!==n.liq||n.liq!==n.paid)
 const settled=c.entries.length&&c.entries.every(n=>n.net!=null&&n.net===n.liq&&n.liq===n.paid)
 const state=ctl.override||((c.end<day||ctl.finished||c.archive.closed)?
    (!open&&settled&&(ctl.finished||c.archive.reason==="Liquidação integral")?states[2]:states[1]):states[0])
 return {rows,net,liq,paid,budget,pct,period,level,ack,causes,fingerprint,state,expected,
    need:c.ok&&c.net!=null&&c.gross===budget?c.net:null}
}