import "./build.mjs"
import {DatabaseSync} from "node:sqlite"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
import {api,allowed} from "./api.mjs"
import {calc} from "./dist/core.js"
const sql=new DatabaseSync(":memory:")
sql.exec(readFileSync("piloto/schema.sql","utf8"))
const db={prepare(q){
 const stmt=sql.prepare(q)
 return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}},all:()=>({results:stmt.all()})}
}}
const url="https://test.invalid/api/contracts"
const contract=key=>({key,no:key,company:"Fictícia",items:[],docs:[],div:[],issues:[],mov:[],notes:[],terms:[],start:"2026-01-01",end:"2026-12-31"})
const write=(body,rev,author="a")=>api(new Request(url+"/ct-"+body.key,{method:"PUT",headers:{Origin:"https://test.invalid","Content-Type":"application/json"},body:JSON.stringify({body,rev})}),db,author)
const read=async(path="")=>(await api(new Request(url+path),db,"c")).json()
const a=contract("localA"),b=contract("localB")
assert.equal((await write(a,0)).status,200)
assert.equal((await write(a,0)).status,409)
const responses=await Promise.all([write({...a,no:"A1"},1),write({...a,no:"A2"},1,"b")])
assert.deepEqual(responses.map(r=>r.status),[200,409])
assert.equal((await responses[1].json()).current.body.no,"A1")
await Promise.all([write({...a,no:"A3"},2),write(b,0,"b")])
const snapshot=await read()
assert.equal(snapshot["ct-localA"].body.no,"A3")
assert.equal(snapshot["ct-localB"].rev,1)
const history=await read("/ct-localA/history")
assert.equal(history.length,3)
await write(history.at(-1).body,3,"c")
assert.deepEqual((await read())["ct-localB"],snapshot["ct-localB"])
assert.equal((await read())["ct-localA"].rev,4)
assert.equal(JSON.parse(sql.prepare("SELECT previous FROM audit WHERE rev=4").get().previous).no,"A3")
sql.exec("CREATE TRIGGER fail BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'audit failed'); END;")
await assert.rejects(write(a,4),/audit failed/)
assert.equal((await read())["ct-localA"].rev,4)
assert(!allowed("d","a,b,c"))
assert(allowed("c","a,b,c"))
const c={...a,notes:[{ne:"2026NE001",date:"2026-01-01",original:100,kind:"Outra"}],
 mov:[["Liquidação",90],["Estorno de liquidação",10],["OB",60],["Estorno de OB",5]].map(([type,value])=>({ne:"2026NE001",date:"2026-02-01",type,value}))}
const n=calc(c,2026,"2026-03-01").nes[0]
assert.deepEqual([n.liq,n.paid,n.left,n.pay],[80,55,20,25])
console.log("OK: concorrência, auditoria, restauração, lista de acesso, liquidação e pagamentos")

const root={append(){},addEventListener(){},querySelector(){return root},createElement(){return root}}
globalThis.document={...root,head:root,body:root}
globalThis.sessionStorage={getItem:()=>null}
globalThis.fetch=async()=>Response.json(snapshot)
globalThis.setInterval=()=>{}
await import("./dist/main.js")
await new Promise(resolve=>setImmediate(resolve))
assert.match(root.innerHTML,/PILOTO GAP/)
assert.doesNotMatch(root.innerHTML,/Base indisponível/)
const {workbook}=await import("./dist/excel.js")
const file=workbook([calc(c,2026,"2026-03-01")],2026,"2026-03-01")
assert.deepEqual(Array.from(file.slice(0,2)),[80,75])
console.log("OK: renderização inicial simulada e exportação XLSX")
