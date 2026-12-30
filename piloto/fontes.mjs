// Contrato dos serviços privados de homologação. Sem URLs ou chaves no cliente.
export async function sync(env,author){
 const db=env.DB, summary={}
 for(const [id,service] of [["tome",env.TOME],["portal",env.PORTAL]]){
   const old=await db.prepare("SELECT * FROM contracts WHERE id=?").bind(id).first()
   const previous=old?JSON.parse(old.body):{}
   const now=new Date().toISOString()
   let body
   try{
     if(!service)throw Error("Conector de teste não configurado")
     const res=await service.fetch("https://fonte.invalid/ug/410201")
     if(!res.ok)throw Error("Fonte indisponível")
     const {rows,asOf,ug}=await res.json()
     const key=id==="tome"?"key":"ne"
     if(String(ug)!=="410201"||!Array.isArray(rows)||!rows.length||!/^20\d\d-\d\d-\d\d$/.test(asOf)||asOf<previous.asOf||
        new Set(rows.map(r=>r[key])).size!==rows.length||
        rows.some(r=>id==="tome"?(!/^localT\d+$/.test(r.key)||!r.no||!r.company||!r.cnpj||!r.start||!r.end):
        (!/^\d{4}NE\d+$/.test(r.ne)||!["net","liq","paid"].every(k=>Number.isFinite(r[k])))))
       throw Error("Carga incompleta, repetida ou desatualizada")
     const map=new Map((previous.rows||[]).map(r=>[r[key],JSON.stringify(r)]))
     const changes=rows.filter(r=>map.get(r[key])!==JSON.stringify(r)).map(r=>r[key])
     body={rows,asOf,changes,success:now,removed:[...map.keys()].filter(k=>!rows.some(r=>r[key]===k))}
   }catch(e){body={...previous,error:service?"Falha na atualização. Confira o serviço e a carga.":"Conector de teste não configurado"}}
   const saved=await db.prepare("INSERT INTO contracts VALUES (?,1,?,?,?) ON CONFLICT(id) DO UPDATE SET rev=contracts.rev+1,body=excluded.body,author=excluded.author,updated=excluded.updated WHERE contracts.rev=? RETURNING rev")
    .bind(id,JSON.stringify(body),author,now,old?.rev||0).first()
   summary[id]=saved?body.error||"Atualizado":"Outra consulta foi concluída primeiro"
 }
 return summary
}