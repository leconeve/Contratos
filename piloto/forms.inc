function gapForm(title,html,submit){
 modal(title,`<form id="gapForm"><div class="gapFields">${html}</div><p role="alert"></p><button class="primary">Confirmar</button></form>`)
 const f=$("#gapForm")
 f.onsubmit=async e=>{
   e.preventDefault()
   try{await submit(Object.fromEntries(new FormData(f)))}catch(err){f.querySelector("p").textContent=err.message}
 }
}
const fieldGap=(name,label,value="",type="text",extra="")=>`<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`
const checkGap=(name,label,v)=>fieldGap(name,label,"sim","checkbox",v?"checked":"")
const optionsGap=(name,label,values,v)=>`<label>${label}<select name="${name}">${values.map(x=>opt(x,x||"Automático",v)).join("")}</select></label>`
async function saveConfig(body){
 try{
   db.config=await api({key:"config",rev:db.config?.rev||0,body})
   dialog.close();render();toast("Configuração salva.")
 }catch(e){
   if(e.current){db.config=e.current;throw Error("Configuração alterada por outra pessoa. Recarregue e confira antes de reaplicar.")}
   throw e
 }
}
function reviewAlert(c){
 const g=c.g,undo=!!g.ack
 const original=structuredClone(raw.find(x=>x.key===c.key))
 gapForm((undo?"Desfazer reconhecimento":"Reconhecer e justificar")+" · "+c.no,
 `<div>${ticket(c)} ${esc(g.causes.join(" · "))}</div>`+fieldGap("reason","Justificativa","","text","required")+
 (undo?"":fieldGap("until","Reavaliar em","","date",'required min="'+hoje()+'"'))+fieldGap("sei","Documento SEI (opcional)"),async data=>{
   if(!data.reason.trim()||!undo&&data.until<=hoje())throw Error("Informe o motivo e uma data futura.")
   original.decisions=[...(original.decisions||[]),{...data,undo,year,level:g.level,signature:g.fingerprint}]
   await save(original,"review")
 })
}
function qualify(c){
 const original=structuredClone(raw.find(x=>x.key===c.key))
 const ctl=c.control||{}
 const suggested=c.qual.suggestion
 const schedule=ctl.schedules?.[year]||[]
 gapForm("Regras · "+c.no,
 `<div>Sugestão · ${esc(suggested||"A classificar")}<small>${esc(c.archive.immediate?c.archive.why:"Objeto analisado · "+(c.externalObject||c.obj||"Ausente"))}</small>${ctl.subject&&ctl.subject!==subject(c)?"Objeto alterado. Revise a classificação.":""}</div>`+
 optionsGap("category","Classificação confirmada",["A classificar",...allTypes().map(t=>t.name)],c.qual.name)+
 fieldGap("margin","Desvio em pontos percentuais",ctl.margin??10,"number",'required min="0" max="100" step="0.01"')+
 `<label>Cronograma acumulado de ${year} · uma linha por data e percentual<textarea name="schedule" placeholder="${year}-06-30 50" rows="5">${esc(schedule.map(x=>x.date+" "+x.pct).join("\n"))}</textarea></label>`+
 checkGap("linear","Usar parcelas mensais uniformes confirmadas neste exercício",false)+
 optionsGap("override","Situação da carteira",["",...states],ctl.override)+
 fieldGap("rollover","Saldo de materiais e cobertura anterior conferidos · referência em "+year,c.rollover?.[year])+
 checkGap("finished","Objeto concluído",ctl.finished)+fieldGap("why","Justificativa da alteração de situação",ctl.why)+
 checkGap("approve","Aprovar previsão anual de "+fmt(c.g.budget),false)+fieldGap("note","Referência da aprovação")+
 (c.valuation?checkGap("auto","Usar a memória por unidade na abertura do exercício",ctl.auto):""),
 async d=>{
   let schedule=[]
   if(d.linear){
     if(!allTypes().find(t=>t.name===d.category)?.uniform||!c.g.budget)throw Error("Confirme uma categoria com consumo uniforme e previsão válida.")
     const from=Math.max(Date.parse(c.start),Date.UTC(year,0,1)),to=Math.min(Date.parse(c.end),Date.UTC(year+1,0,0))
     const months=Array.from({length:12},(_,i)=>Math.min(to,Date.UTC(year,i+1,0))).filter((x,i,a)=>x>=from&&a.indexOf(x)===i)
     schedule=months.map((x,i)=>({date:new Date(x).toISOString().slice(0,10),pct:round(100*(i+1)/months.length)}))
   }else for(const line of d.schedule.trim().split("\n").filter(Boolean)){
     const [dt,pct,...rest]=line.trim().split(/\s+/),p=Number(pct?.replace(",","."))
     if(rest.length||!dt.startsWith(year+"-")||!isFinite(Date.parse(dt))||new Date(dt).toISOString().slice(0,10)!==dt||dt<c.start||dt>c.end||!Number.isFinite(p)||p<0||p>100||dt<=schedule.at(-1)?.date||p<schedule.at(-1)?.pct)throw Error("Confira a sequência de datas e percentuais acumulados.")
     schedule.push({date:dt,pct:p})
   }
   if((d.override||ctl.override||!!d.finished!==!!ctl.finished)&&!d.why.trim())throw Error("Justifique a alteração de situação.")
   const plans=structuredClone(ctl.plans||{})
   if(d.approve){
     if(c.g.budget==null||!d.note.trim())throw Error("Confira a previsão e indique a referência.")
     ;(plans[year]??=[]).push({value:c.g.budget,date:hoje(),note:d.note})
   }
   original.rollover={...original.rollover,[year]:d.rollover.trim()}
   original.control={...ctl,category:d.category,subject:subject(c),margin:+d.margin,finished:!!d.finished,override:d.override,why:d.why,auto:!!d.auto,plans,schedules:{...ctl.schedules,[year]:schedule}}
   await save(original,"control")
 })
}
function adminGap(){
 return `<section><div class="row"><h2>Classificações</h2>${btn("newType","Nova classificação","plus")}</div>
 ${grid(["Categoria","Monitorar vigência","Ritmo uniforme permitido"],allTypes().map(t=>`<tr><td>${esc(t.name)}</td><td>${t.renew?"Sim":"Não"}</td><td>${t.uniform?"Sim":"Não"}</td></tr>`).join(""))}</section>${sources()}`
}
function linksGap(){
 const unlinked=entries.filter(n=>!n.manual&&+n.ano===year)
 return `<section><h2>Vínculos do Portal · ${year}</h2>${grid(["NE","Situação","Candidatos","Revisão"],unlinked.map(n=>`<tr><td>${esc(n.ne)}</td><td>${n.c?esc(n.c.no+" · "+n.reason):"A conferir"}</td><td>${esc(n.choices.map(c=>c.no).join(", "))}</td><td>${btn("matchGap:"+n.ne,"Revisar")}</td></tr>`).join(""))}</section>`
}
function contractsGap(){
 return `<section>${actions(states.map((s,i)=>btn("bucket:"+i,s+" · "+carteira.filter(c=>c.g.state===s).length,"",s===bucket?"primary":"")))}
 ${grid(["Contrato","Classificação","Vigência","Execução","Regras"],carteira.filter(c=>c.g.state===bucket&&fold([c.company,c.no,c.obj,c.qual.name].join(" ")).includes(fold(q))).map(c=>`<tr><td>${gotoCt(c)}</td><td>${esc(c.qual.name)}</td><td>${date(c.end)}</td><td>${ticket(c)} ${percent(c.g.pct)}</td><td>${btn("qual:"+c.key,"Revisar")}</td></tr>`).join(""))}</section>`
}
async function gapAction(a,b){
 if(a==="sampleCI")return makeCI(true)
 if(a==="copyCI"){try{const node=$("#ciGap");await navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([node.outerHTML],{type:"text/html"}),"text/plain":new Blob([node.innerText],{type:"text/plain"})})]);toast("CI copiada.")}catch{toast("Selecione a CI e copie pelo navegador.")}}
 const c=carteira.find(x=>x.key===b)
 if(a==="bucket"){bucket=states[+b];render()}
 if(a==="scope"){scope=["Contratos","UG 410201"][+b];render()}
 if(a==="resetGap"){picks={};render()}
 if(a==="orderGap"){ascending=sortBy!==b||!ascending;sortBy=b;render()}
 if(a==="calGap"){
   const contracts=[...new Set(filtered.map(n=>n.c).filter(c=>c&&c.qual.renew&&c.g.state!==states[2]&&c.end.startsWith(year+"-"+String(+b+1).padStart(2,"0"))))]
   modal(months[+b]+" · "+year,contracts.map(c=>`<p>${gotoCt(c)} · ${date(c.end)}</p>`).join("")||"Sem vencimentos.")
 }
 if(a==="qual")qualify(c)
 if(a==="ack")reviewAlert(c)
 if(a==="newType")gapForm("Nova classificação",fieldGap("name","Nome","","text","required")+checkGap("renew","Monitorar vigência",true)+checkGap("uniform","Permitir cronograma uniforme",false),d=>{
   const name=d.name.trim()
   if(!name||allTypes().some(t=>fold(t.name)===fold(name)))throw Error("Informe um nome único.")
   return saveConfig({...config(),categories:[...custom(),{name,renew:!!d.renew,uniform:!!d.uniform}]})
 })
 if(a==="matchGap"){
   const n=entries.find(x=>x.ne===b)
   gapForm("Vincular "+b,`<p>${esc(n.hist)}</p><label>Contrato<select name="id">${opt("","Reavaliar automaticamente",config().links[b])}${carteira.map(x=>opt(x.key,x.no+" · "+x.company,config().links[b])).join("")}</select></label>`,d=>saveConfig({...config(),links:{...config().links,[b]:d.id}}))
 }
 if(a==="refreshGap"&&!busy){
   busy=true
   try{
     const res=await fetch("/api/sync",{method:"POST",redirect:"error"})
     if(!res.ok)throw Error()
     const summary=await res.json()
     db=await api();offline=false;render();toast(Object.values(summary).join(" · "))
   }catch{toast("Consulta indisponível. Dados anteriores preservados.")}
   finally{busy=false}
 }
 if(a==="darkGap"||a==="collapseGap"){
   const cl=a==="darkGap"?"night":"compact"
   sessionStorage.setItem("gap-"+cl,document.body.classList.toggle(cl)?"1":"0")
 }
 if(a==="pdfGap"){
   const opened=[...document.querySelectorAll("main details:not([open])")]
   opened.forEach(x=>x.open=true);window.print();opened.forEach(x=>x.open=false)
 }
 if(a==="xlsGap"){
   const {filteredBook}=await import("./excel.js")
   download("GAP_"+year+".xlsx",filteredBook(reportRows),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
 }
}
for(const cl of ["night","compact"])if(sessionStorage.getItem("gap-"+cl)==="1")document.body.classList.add(cl)
document.addEventListener("change",e=>{
 const k=e.target.dataset.pick
 if(k){picks[k]=e.target.value;render();document.querySelector(".gapFilters details").open=true}
})
