// Valores em centavos. Frações exatas para índices, limites e rateios.
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
function decimal(v){
 const s=String(v||"0").trim().replace(",",".")
 check(/^-?\d{1,18}(\.\d{1,16})?$/.test(s),"Use números sem separador de milhar.")
 return [BigInt(s.replace(".","")),10n**BigInt((s.split(".")[1]||"").length)]
}
const round=(n,d)=>n<0n?-round(-n,d):(2n*n+d)/(2n*d)
const cents=v=>{let [n,d]=decimal(v);return round(n*100n,d)}
const add=([a,b],[c,d])=>{let n=a*d+b*c,m=b*d,x=n<0n?-n:n,y=m;while(y)[x,y]=[y,x%y];return [n/x,m/x]}
const iso=d=>d.toISOString().slice(0,10)
const shift=(s,n)=>{
 let d=new Date(s), k=d.getUTCDate()
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n)
 let end=new Date(d);end.setUTCMonth(end.getUTCMonth()+1,0)
 d.setUTCDate(Math.min(k,end.getUTCDate()))
 return iso(d)
}
const valid=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&isFinite(Date.parse(s))&&iso(new Date(s))===s
const order=["Prorrogação","Reajuste","Repactuação","Revisão","Negociação","Supressão","Acréscimo"]
const integral=u=>u.b+u.a-u.s
const limits=(u,k)=>k==="a"&&u.reform?2n:1n
export function calculate(data,year,cut="9999-12-31"){
 const {start,units,events}=data, months=Number(data.months)
 check(valid(start)&&Number.isInteger(months)&&months>0&&months<=120,"Confira início e duração (máximo de dez anos).")
 check(units.length,"Informe a adjudicação.")
 const list=units.map(({key,value,reform},i)=>{
   check(key.trim()&&units.findIndex(x=>x.key.trim()===key.trim())===i&&cents(value)>0n,"Identificação repetida ou valor inicial inválido.")
   return {key,reform,b:cents(value),a:0n,s:0n,pa:[0n,1n],ps:[0n,1n],annual:0n,closed:0n}
 })
 let offset=0,from=start,until=shift(start,months),last=start
 const warnings=new Set(),history=[]
 function book(u,amount,date){
   // Apropriação cumulativa até o início de cada exercício. Preserva centavos entre anos.
   function before(stop){
     if(stop<=date)return 0n
     let sum=[0n,1n]
     for(let i=offset;i<offset+months;i++){
       const l=shift(start,i),r=shift(start,i+1)
       const len=Date.parse(r)-Date.parse(l)
       const span=Math.min(Date.parse(stop),Date.parse(r))-Math.max(Date.parse(date),Date.parse(l))
       if(span>0)sum=add(sum,[BigInt(span),BigInt(len)])
     }
     return round(amount*sum[0],sum[1]*BigInt(months))
   }
   u.due+=before(until)
   u.annual+=before((+year+1)+"-01-01")-before(year+"-01-01")
 }
 function open(){for(const u of list){u.due=0n;book(u,integral(u),from)}}
 open()
 for(const e of events){
   check(order.includes(e.type)&&valid(e.date)&&e.date>=last,"Evento retroativo ou inválido. Revise a sequência.")
   last=e.date
 }
 for(const e of [...events].sort((a,b)=>a.date.localeCompare(b.date)||order.indexOf(a.type)-order.indexOf(b.type))){
   if(e.date>cut)break
   const t=order.indexOf(e.type)
   if(t===0){
     check(e.date===until&&+e.duration===months&&e.keep&&offset+2*months<=120,"Prorrogação exige análise. Confira início em "+until+", prazo, quantitativos e limite decenal.")
     for(const u of list)u.closed+=u.due
     offset+=months;from=until;until=shift(start,offset+months);open()
     continue
   }
   check(e.date>=from&&e.date<until,"Efeito fora da vigência. Próxima prorrogação em "+until)
   const u=list.find(x=>x.key===e.key)
   check(u,"Selecione a unidade de adjudicação.")
   const old=integral(u),v=cents(e.value)
   if(t===1){
     let [n,d]=decimal(e.value);d*=100n
     check(d+n>0n&&n!==0n,"Índice inválido.")
     for(const k of ["b","a","s"])u[k]=round(u[k]*(d+n),d)
   }else if(t<5){
     if(t===3&&(!valid(e.request)||e.request<start||e.request>=until||events.some(p=>p.type==="Prorrogação"&&p.date>e.date&&e.request>=(p.signed||p.date))))
       warnings.add("Revisão de "+e.date+" · conferir protocolo, período a que se refere e data da assinatura da prorrogação (art. 131).")
     u.b+=v;u.a+=cents(e.plus);u.s+=cents(e.minus)
     check(t!==4||v<0n&&integral(u)<old,"A negociação deve reduzir o preço.")
   }else{
     const k=t===5?"s":"a"
     check(v>0n&&!e.restore,"Informe valor positivo. Restabelecimento exige análise.")
     const [n,d]=add(u["p"+k],[v,u.b])
     check(4n*n<=limits(u,k)*d,e.type+" acima do limite. Encaminhe para análise.")
     u["p"+k]=[n,d];u[k]+=v
   }
   check(u.b>0n&&u.a>=0n&&u.s>=0n&&integral(u)>=0n,"Componente inválido.")
   book(u,integral(u)-old,e.date)
   history.push([e.date,e.type,u.key,integral(u),u.due])
 }
 const total=f=>list.reduce((s,u)=>s+f(u),0n)
 const full=total(integral),due=total(u=>u.due)
 return {list,from,until,full,due,monthly:round(full,BigInt(months)),annual:total(u=>u.annual),acc:due+total(u=>u.closed),warnings:[...warnings],history}
}

const cash=n=>(n<0n?"−":"")+"R$ "+((n<0n?-n:n)/100n).toLocaleString("pt-BR")+","+String((n<0n?-n:n)%100n).padStart(2,"0")
const fmt=s=>s.split("-").reverse().join("/")
export function panel(root,c,year,day,save,esc){
 const data=structuredClone(c.valuation||{start:c.start,months:"12",units:[{key:"Fixa",value:""}],events:[]})
 const input=(o,k,label,type="text")=>`<label>${label}<input data-field="${k}" type="${type}" value="${esc(o[k]??"")}" ${type==="checkbox"&&o[k]?"checked":""}></label>`
 const select=(k,label,arr,v)=>`<label>${label}<select data-field="${k}">${arr.map(x=>`<option ${x===v?"selected":""}>${esc(x)}</option>`).join("")}</select></label>`
 function draw(){
 root.innerHTML=`<style>#valorCt section{display:flex;align-items:end;gap:10px;flex-wrap:wrap;border-bottom:1px solid #dbe3e8;padding:12px 0}#valorCt label{display:grid;gap:5px;flex:1 1 135px;font-size:13px}#valorCt input,#valorCt select{min-width:0;width:100%;padding:8px;border:1px solid #acbdca;border-radius:6px}#valorCt input[type=checkbox]{width:18px;height:18px}#valorCt button{padding:9px 13px;border-radius:7px;background:#13516a;color:white;margin:6px 0}#valorCt article{padding:12px;background:#eff7f7;margin:10px 0;border-radius:8px;line-height:1.7}</style>
 <h3>Valor por período · Lei 14.133</h3><p>Serviços e fornecimentos contínuos. Comece pelo contrato original. Use uma linha por item, lote ou grupo adjudicado, ou uma única linha para adjudicação global. Informe reais sem separador de milhar.</p>
 <section>${input(data,"start","Início original","date")}${input(data,"months","Meses iniciais","number")}</section>
 ${data.units.map((u,i)=>`<section data-unit="${i}">${input(u,"key","Identificação")}${input(u,"value","Valor inicial integral")}${input(u,"reform","Reforma de edifício ou equipamento","checkbox")}<button data-remove>Excluir</button></section>`).join("")}
 <button data-unitadd>+ Unidade</button><h3>Histórico de alterações</h3>
 <p>Use o efeito financeiro e a variação do período inteiro. Na mesma data, a prorrogação e os preços vêm antes das alterações de objeto. Dias corridos em cada mês contratual.</p>
 ${data.events.map((e,i)=>{const t=order.indexOf(e.type);return `<section data-event="${i}">${select("type","Evento",order,e.type)}${input(e,"date","Início do efeito","date")}${!t?input(e,"signed","Assinatura da prorrogação","date")+input(e,"duration","Meses","number")+input(e,"keep","Mantém quantitativos","checkbox"):select("key","Unidade",data.units.map(u=>u.key),e.key)+input(e,"value",t===1?"Índice % (ex. 5)":t<5?"Variação da base":"Valor integral")}${t>=2&&t<=4?input(e,"plus","Variação dos acréscimos")+input(e,"minus","Variação das supressões"):""}${t===3?input(e,"request","Data do pedido","date"):""}${t===6?input(e,"restore","Restabelecimento","checkbox"):""}${input(e,"ref","Instrumento / SEI")}<button data-remove>Excluir</button></section>`}).join("")}
 <button data-add>+ Evento</button><section>${input(data,"spent","Executado no período vigente (R$)")}${input(data,"source","Medição / referência")}</section>
 <p>O cálculo usa os percentuais históricos sem compensação. Confira os instrumentos e as parcelas da aba Cálculo antes de aplicar. A gravação é local e atualiza o valor vigente e o saldo. Divergências com a previsão anual impedem a validação.</p>
 <button data-preview>Simular</button> <button data-save>Conferi e aplicar</button> ${c.valuation?"<button data-off>Desativar cálculo</button>":""}<div id="result" aria-live="polite"></div>`
 preview(false)
 }
 function preview(apply){
 const out=root.querySelector("#result")
 try{
 const all=calculate(data,year),r=calculate(data,year,day)
 const end=iso(new Date(Date.parse(all.until)-86400000))
 const issues=[...all.warnings]
 if(c.valuation && (c.valuation.events.some((e,i)=>JSON.stringify(data.events[i])!==JSON.stringify(e))||JSON.stringify(data.units)!==JSON.stringify(c.valuation.units)||data.months!==c.valuation.months||data.start!==c.valuation.start))issues.push("Histórico alterado. Revise e desative a memória anterior antes de reconstruí-la.")
 if(data.events.some(e=>e.type==="Prorrogação"&&(!valid(e.signed)||e.signed>=e.date||e.signed<data.start)))issues.push("Confira a assinatura da prorrogação antes do início do novo período.")
 if(data.start!==c.start||end!==c.end)issues.push("Confira a vigência com o cadastro. Fim calculado em "+fmt(end)+".")
 if(day<data.start)issues.push("Corte anterior à contratação.")
 if(!data.spent?.trim()||!data.source?.trim()||cents(data.spent)<0n)issues.push("Informe execução e medição do período vigente.")
 if(data.events.some(e=>!e.ref?.trim()))issues.push("Identifique cada instrumento.")
 out.innerHTML=`<article><b>Período iniciado em ${fmt(r.from)} · corte em ${fmt(day)}</b><br>Vigente ${cash(r.full)} · Mensal ${cash(r.monthly)}<br>Devido ${cash(r.due)} · Saldo ${data.spent?cash(r.due-cents(data.spent)):"—"}<br>Acumulado ${cash(r.acc)} · Previsão bruta ${year} ${cash(all.annual)}${+data.months>12?"<br>Base anual de garantia "+cash(round(r.full*12n,BigInt(data.months))):""}</article>`
 for(const u of r.list){
 let html="<b>"+esc(u.key)+" · "+cash(integral(u))+"</b><br>Base "+cash(u.b)
 for(const k of ["a","s"]){
 const [n,d]=u["p"+k]
 html+="<br>"+(k==="a"?"Acréscimos":"Supressões")+" "+cash(u[k])+" · "+String(round(n*1000000n,d)).padStart(5,"0").replace(/(....)$/,",$1")+"% de "+limits(u,k)*25n+"% · disponível "+cash(round((limits(u,k)*d-4n*n)*u.b,4n*d))
 }
 out.innerHTML+="<article>"+html+"</article>"
 }
 out.innerHTML+=r.history.map(([d,t,k,v,b])=>"<p>"+fmt(d)+" · "+t+" · "+esc(k)+" · integral "+cash(v)+" · devido "+cash(b)+"</p>").join("")+issues.map(x=>"<p role='alert'>"+esc(x)+"</p>").join("")
 if(apply&&!issues.length)save({...c,valuation:{...data,period:r.from}})
 }catch(e){out.textContent="Revisar antes de aplicar · "+e.message}
 }
 root.oninput=ev=>{
 const el=ev.target,k=el.dataset.field;if(!k)return
 const s=el.closest("section").dataset
 const obj=s.unit!=null?data.units[s.unit]:s.event!=null?data.events[s.event]:data
 if(s.unit!=null&&k==="key")for(const e of data.events)if(e.key===obj.key)e.key=el.value
 obj[k]=el.type==="checkbox"?el.checked:el.value
 if(k==="type"){obj.value="";obj.plus=obj.minus="";obj.restore=false;obj.key=data.units[0]?.key;draw()}
 else root.querySelector("#result").textContent="Alterações pendentes. Simule novamente."
 }
 root.onchange=e=>{if(e.target.dataset.field==="key"&&e.target.tagName==="INPUT")draw()}
 root.onclick=ev=>{
 const b=ev.target;if(b.tagName!=="BUTTON")return
 const a=b.dataset
 if("off" in a){if(confirm("Remover a memória local e voltar ao cadastro anterior?"))save({...c,valuation:null});return}
 if("remove" in a){const s=b.closest("section").dataset
 if(s.unit!=null)data.units.splice(+s.unit,1);else data.events.splice(+s.event,1)}
 else if("unitadd" in a)data.units.push({key:"Unidade "+(data.units.length+1)})
 else if("add" in a)data.events.push({type:"Reajuste",key:data.units[0]?.key,duration:data.months})
 else {preview("save" in a);root.querySelector("#result").scrollIntoView({block:"nearest"});return}
 draw()
 }
 draw()
}
