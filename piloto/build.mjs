import {readFileSync as read,writeFileSync as write,copyFileSync,mkdirSync} from "node:fs"
const dir="piloto/dist/"
mkdirSync(dir,{recursive:true})
for(const p of ["index.html","excel.js","zip.js","favicon.svg","core.js","valor-periodo.js","baixas.js","portal.js","icons.js","style.css"])copyFileSync(p,dir+p)
for(const p of ["estado","ordens"])write(dir+p+".js","export default {}")
write(dir+"tce.js","export const original=[]")
write(dir+"mapa.js","export const mapa=[]")
let src=read("main.js","utf8")
function replace(pattern,sub){
 const next=src.replace(pattern,()=>sub)
 if(src===next)throw Error("Revisar integração do piloto: "+pattern)
 src=next
}
replace(/const storageKey[^]*?let published;/,"")
replace(/async function api[^]*?(?=function recalc)/,read("piloto/client.inc","utf8")+"\n")
replace(/  try \{\s*db\[key\] = await api[^]*?(?=\n\}\nfunction download)/,
 '  if(sessionStorage.getItem(pendingKey))return reviewPending()\n  await sendGap({key,rev,body:c,base:db[key]?.body||{}})')
replace(/Edições locais[^]*?Descartar edições locais<\/button>/,
 'PILOTO GAP · Somente dados fictícios · Recarregue para atualizar <button data-do="pendingGap">Rascunho pendente</button>')
replace(/As edições ficam neste navegador[^]*?<\/p>/,"A gravação é por contrato. Não publique dados de trabalho.</p>")
replace(/  if \(a === "exportbase"[^]*?location.reload\(\);\s*\}/,
 '  if(a==="pendingGap")return sessionStorage.getItem(pendingKey)?reviewPending():toast("Sem pendências nesta aba.")\n  if(a==="historyGap")return gapHistory().catch(()=>toast("Histórico indisponível."))')
replace('let intro = `','let intro = `<button data-do="historyGap">Histórico de revisões</button>')
replace("  setInterval(() => {","  if(!offline)reviewPending()\n  setInterval(() => {")
if(/base\.json|localStorage|Salvo neste navegador/.test(src))throw Error("Persistência antiga no piloto")
write(dir+"main.js",src)
