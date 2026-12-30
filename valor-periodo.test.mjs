import {calculate as calc} from './valor-periodo.js'
import assert from 'node:assert/strict'
let d
function reset(value){d={start:"2025-01-01",months:12,units:[{key:"A",value}],events:[]}}
const run=()=>calc(d,2025)
const push=(type,value,date="2025-01-01")=>d.events.push({key:"A",type,value,date,keep:true,duration:12})
function test(b,v,s){
 const r=run(),u=r.list[0]
 assert.equal(u.b,b);assert.equal(r.full,v)
 assert.equal((u.pa[1]-4n*u.pa[0])*u.b,4n*u.pa[1]*s)
}
reset(1200000);test(120000000n,120000000n,30000000n)
const jan="2026-01-01"
push("Prorrogação",0,jan);push("Reajuste",5,jan);test(126000000n,126000000n,31500000n)
push("Revisão",60000,jan);test(132000000n,132000000n,33000000n)
push("Acréscimo",330000,jan);test(132000000n,165000000n,0n)
push("Acréscimo",1,jan);assert.throws(run);d.events.pop()
push("Prorrogação",0,"2027-01-01");assert.equal(run().acc,450000000n)
reset(1260000);push("Revisão",60000,"2025-07-01");assert.equal(run().due,129000000n)
reset(1200000);push("Acréscimo",120000);push("Reajuste",5,"2025-01-02");test(126000000n,138600000n,18900000n)
d.events[1].date=d.start;assert.equal(run().full,138000000n)
reset(1320000);push("Acréscimo",132000);push("Supressão",132000);test(132000000n,132000000n,19800000n);assert.deepEqual(run().list[0].ps,[1n,10n])
reset("2420682,96");push("Acréscimo",605170);test(242068296n,302585296n,74n)
reset(1200);push("Revisão",372,"2025-12-26");assert.equal(run().annual,120600n)
d.start="2025-02-12";assert.equal(run().annual+calc(d,2026).annual,run().due)
reset(100);d.units.push({key:"B",value:500});push("Acréscimo","25.01");assert.throws(run)
d.units[0].reform=true;assert.equal(run().full,62501n)
push("Prorrogação",0,jan);d.events[1].keep=false;assert.throws(run)
console.log("OK")