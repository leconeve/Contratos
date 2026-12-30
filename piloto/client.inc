// Incluído pelo build isolado do piloto. Uma pendência por aba.
const pendingKey="gap-piloto-pendente"
async function api(payload){
 const res=await fetch("/api/contracts"+(payload?"/"+payload.key:""),payload?
 {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),redirect:"error"}:
 {cache:"no-store",redirect:"error"})
 const obj=await res.json()
 if(res.status===409&&obj.current)throw Object.assign(Error("Outra pessoa salvou primeiro."),{current:obj.current})
 if(!res.ok||payload&&obj.rev!==payload.rev+1)throw Error("Gravação não confirmada")
 return obj
}
function reviewPending(current){
 const draft=JSON.parse(sessionStorage.getItem(pendingKey)||"null")
 if(!draft)return
 const {body,base,key,rev}=draft
 const latest=current||db[key]
 const now=latest?.body||{}
 const fields=[...new Set([...Object.keys(base),...Object.keys(now),...Object.keys(body)])]
 const show=v=>esc(JSON.stringify(v,null,2)??"—")
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const changed=fields.filter(k=>!same(base[k],body[k])||!same(base[k],now[k]))
 modal("Rascunho pendente · "+body.no,
  "<p>Revisão aberta "+rev+" · atual "+(latest?.rev||0)+" · "+esc(latest?.author||"")+" "+esc(latest?.updated||"")+"</p>"+
  "<p>Compare os campos. Listas são escolhidas por inteiro. Confira pagamentos, itens e vínculos antes de reaplicar.</p>"+
  changed.map((k,i)=>'<section><h3>'+esc(k)+'</h3>'+["Anterior","Atual","Proposto"].map((label,j)=>'<b>'+label+'</b><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+show([base,now,body][j][k])+'</pre>').join("")+
   '<select id="pick'+i+'">'+(!same(now[k],base[k])&&!same(body[k],base[k])&&!same(now[k],body[k])?'<option value="">Escolha uma versão</option>':"")+
   '<option value="current">Manter atual</option><option value="mine" '+(same(now[k],base[k])?'selected':'')+'>Aplicar proposta</option></select></section>').join("")+
   '<button id="retryGap">Gravar seleção em nova revisão</button> <button id="discardGap">Descartar rascunho</button>')
 $("#discardGap").onclick=()=>{if(confirm("Descartar esta proposta?")){sessionStorage.removeItem(pendingKey);location.reload()}}
 $("#retryGap").onclick=async()=>{
   const merged=structuredClone(now)
   for(const [i,k] of changed.entries()){
     const v=$("#pick"+i).value
     if(!v)return toast("Escolha uma versão para "+k)
     if(v==="mine")merged[k]=body[k]
   }
   if(!confirm("Gravar após conferir as diferenças?"))return
   merged.review=""
   await sendGap({key,base:now,body:merged,rev:latest?.rev||0})
 }
}
let sendingGap=false
async function sendGap(draft){
 if(sendingGap)return
 sessionStorage.setItem(pendingKey,JSON.stringify(draft))
 sendingGap=true
 try{
   const saved=await api({key:draft.key,rev:draft.rev,body:draft.body})
   db[draft.key]=saved
   sessionStorage.removeItem(pendingKey)
 }catch(e){
   reviewPending(e.current)
   toast(e.current?"Conflito de revisão. Confira as diferenças.":"Pendente nesta aba. Verifique a conexão e recarregue antes de tentar novamente.")
   return
 }finally{sendingGap=false}
 render()
 active=raw.find(x=>x.key===draft.body.key)
 if(active)detail()
 toast("Salvo para a equipe.")
}
async function gapHistory(){
 const key="ct-"+active.key
 const res=await fetch("/api/contracts/"+key+"/history",{redirect:"error"})
 if(!res.ok)throw Error()
 const rows=await res.json()
 modal("Histórico · "+active.no,rows.map((x,i)=>'<section><b>Revisão '+x.rev+'</b> '+esc(x.author)+' · '+esc(x.updated)+'<details><summary>Ver conteúdo</summary><pre style="white-space:pre-wrap">'+esc(JSON.stringify(x.body,null,2))+'</pre></details>'+(i?'<button data-restore="'+i+'">Restaurar como nova revisão</button>':"")+'</section>').join(""))
 for(const b of dialog.querySelectorAll("[data-restore]"))b.onclick=()=>{
   if(sessionStorage.getItem(pendingKey))return reviewPending()
   if(confirm("Restaurar só este contrato como nova revisão?"))sendGap({key,base:rows[0].body,rev:rows[0].rev,body:{...rows[+b.dataset.restore].body,review:""}})
 }
}