const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}})
const unpack=r=>r && ({...r,body:JSON.parse(r.body)})
export function allowed(email,emails){
 const set=new Set((emails||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean))
 return set.size===3 && typeof email==="string" && set.has(email.toLowerCase())
}
export async function api(req,db,author){
 const path=new URL(req.url).pathname
 if(path==="/api/contracts"&&req.method==="GET"){
   const {results}=await db.prepare("SELECT * FROM contracts").all()
   return json(Object.fromEntries(results.map(r=>[r.id,unpack(r)])))
 }
 const match=path.match(/^\/api\/contracts\/(ct-local[a-zA-Z0-9-]{1,80}|config)(\/history)?$/)
 if(!match)return json({},404)
 const id=match[1]
 if(match[2]&&req.method==="GET"){
   const {results}=await db.prepare("SELECT id,rev,body,author,updated FROM audit WHERE id=? ORDER BY rev DESC").bind(id).all()
   return json(results.map(unpack))
 }
 if(match[2]||req.method!=="PUT")return json({},405)
 if(req.headers.get("Origin")!==new URL(req.url).origin||req.headers.get("Content-Type")!=="application/json")return json({},403)
 const {rev,body}=await req.json().catch(()=>null)||{}
 if(!Number.isSafeInteger(rev)||rev<0||!body)return json({},400)
 if(id==="config"&&(!Array.isArray(body.categories)||!body.links))return json({},400)
 if(id!=="config"&&(body?.key!==id.slice(3)||!body.no||
   !["items","docs","issues","mov","notes","terms","div"].every(k=>Array.isArray(body[k]))))return json({},400)
 const now=new Date().toISOString()
 if(id!=="config"){
   const prev=await db.prepare("SELECT * FROM contracts WHERE id=?").bind(id).first()
   if(prev&&prev.rev!==rev)return json({current:unpack(prev)},409)
   const history=prev?JSON.parse(prev.body).decisions||[]:[]
   const action=body.decisions?.[history.length]
   if(action&&(!action.reason?.trim()||!["red","orange"].includes(action.level)||(!action.undo&&!action.until)))return json({},400)
   body.decisions=action?[...history,{...action,author,at:now}]:history
 }
 const value=JSON.stringify(body)
 if(new TextEncoder().encode(value).length>500000)return json({},413)
 // A instrução e o gatilho de auditoria pertencem à mesma transação.
 const saved=rev===0
   ? await db.prepare("INSERT INTO contracts VALUES (?,1,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING *").bind(id,value,author,now).first()
   : await db.prepare("UPDATE contracts SET rev=rev+1,body=?,author=?,updated=? WHERE id=? AND rev=? RETURNING *").bind(value,author,now,id,rev).first()
 if(saved)return json(unpack(saved))
 const current=await db.prepare("SELECT * FROM contracts WHERE id=?").bind(id).first()
 return json({current:unpack(current)},409)
}