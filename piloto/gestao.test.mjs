import assert from "node:assert/strict"
import {calculate} from "./dist/valor-periodo.js"
import {ledger,linkNote,stats,category,subject,types} from "./dist/gestao.js"
import {filteredBook} from "./dist/excel.js"
import {sync} from "./fontes.mjs"
import {DatabaseSync} from "node:sqlite"
import {readFileSync} from "node:fs"
const start="2025-07-01",date="2026-07-01",day="2026-12-30",year=2026
const valuation={start,months:12,units:[{key:"A",value:"120000"}],events:[{type:"Prorrogação",date,duration:12,keep:true},{type:"Reajuste",date,value:"5",key:"A"}],spent:"21000",source:"Medição",period:date}
const a={key:"localA",no:"001/2025",obj:"Limpeza contínua",company:"Fictícia",cnpj:"123",terms:[],archive:{},start,end:"2027-06-30",valuation,
 docs:[{date:day,read:"Íntegra lida",source:"Contrato"}],issues:[],div:[],items:[],review:day,year,measure:"Teste",sei:"999",link:"https://example.invalid",
 notes:[{ne:"2026NE001",date:"2026-01-02",comp:"2026-01",kind:"Ordinária",item:"A",cover:60000,original:60000,el:"39"}],
 mov:[{ne:"2026NE001",type:"Liquidação",value:60000,date,doc:"L1",comp:"2026-06"}],nes:[],err:[]}
a.control={auto:true,category:types[0].name,subject:subject(a),schedules:{2026:[{date,pct:50},{date:"2026-12-31",pct:100}]}}
const n={ne:"2026NE002",date,comp:"2026-07",doc:"123",hist:"Contrato 001/2025",net:21000,liq:21000,paid:0,el:"39"}
assert.deepEqual([2025,2026,2027].map(y=>Number(calculate(valuation,y).annual)/100),[60000,123000,63000])
assert.equal(linkNote(n,[a]).contract,a)
assert(!linkNote(n,[a,{...a,key:"localB"}]).contract)
assert.equal(category(a).name,"Serviço contínuo")
assert.equal(category({...a,obj:"Outro objeto"}).name,"A classificar")
assert(!category({...a,obj:"Pronta entrega"}).renew)
const c=structuredClone(a)
c.nes=[{...a.notes[0],net:60000,liq:60000,paid:60000}]
ledger([c],[n],{},day)
const run=()=>stats(c,year,day,day)
assert.equal(run().period.liq,null)
c.nes.push({...n,manual:true})
c.mov.push({ne:n.ne,type:"Liquidação",value:21000,date,comp:"2026-07",doc:"L2"})
assert.equal(ledger([c],[n],{},day).length,2)
assert.equal(run().period.liq,21000)
assert.equal(run().pct.toFixed(2),"65.85")
assert.equal(run().level,"red")
for(const level of ["red","orange"]){
 if(level==="orange")c.control.schedules[2026].pop()
 assert.equal(run().level,level)
 c.decisions=[{signature:run().fingerprint,year,level,until:"2027-01-01"}]
 c.fiscal="Alterado"
 assert(run().ack)
 c.mov.push({ne:n.ne,type:"Estorno de liquidação",value:5,date,comp:"2026-07",doc:"E2"})
 assert(!run().ack)
 c.mov.pop()
 assert(!stats(c,year,day,"2027-01-01").ack)
}
c.control.schedules={}
assert.equal(run().level,"green")
assert.equal(run().period.due,126000)
assert.equal(filteredBook([["NE","Valor"],["A",10]])[0],80)
const sql=new DatabaseSync(":memory:")
sql.exec(readFileSync("piloto/schema.sql","utf8"))
const env={DB:{prepare:q=>({bind:(...args)=>({first:()=>sql.prepare(q).get(...args)})})},PORTAL:{fetch:()=>Response.json({rows:[n],ug:410201,asOf:day})}}
await sync(env,"teste")
delete env.PORTAL
await sync(env,"teste")
const saved=JSON.parse(sql.prepare("SELECT body FROM contracts WHERE id='portal'").get().body)
assert(saved.error&&saved.rows.length===1)
const listeners={}
const root={append(){},addEventListener(k,f){(listeners[k]??=[]).push(f)},querySelector(){return root},createElement(){return root},showModal(){},close(){}}
globalThis.document={...root,head:root,body:root}
globalThis.scrollTo=globalThis.setInterval=()=>{}
globalThis.sessionStorage={getItem:()=>null}
globalThis.fetch=async()=>Response.json({"ct-localA":{body:a,rev:1},portal:{body:{rows:[n],asOf:day}}})
await import("./dist/main.js?management")
await new Promise(r=>setImmediate(r))
async function click(action){
 for(const fn of listeners.click)await fn({target:{dataset:{},closest:()=>({dataset:{do:action}})}})
}
for(const page of [0,1,2,3,4,5,6,7,8])await click("page:"+page)
await click("sampleCI")
assert.match(root.innerHTML,/104\.000,00/)
await click("open:localA")
assert.match(root.innerHTML,/Planejamento anual/)
await click("qual:localA")
assert.match(root.innerHTML,/Classificação confirmada/)
console.log("OK: nove telas, CI, prorrogação, classificações, vínculos, competência, alertas, revisão, carga e XLSX")