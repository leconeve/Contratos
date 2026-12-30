import {sync} from "./fontes.mjs"
import {createRemoteJWKSet,jwtVerify} from "jose"
import {allowed,api} from "./api.mjs"
let keys
export default {
 async scheduled(event,env){await sync(env,"Agendamento GAP")},
 async fetch(req,env){
   let email
   try{
     const issuer=env.ACCESS_ISSUER
     if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!env.ACCESS_AUD)throw Error()
     keys??=createRemoteJWKSet(new URL("/cdn-cgi/access/certs",issuer))
     const {payload}=await jwtVerify(req.headers.get("Cf-Access-Jwt-Assertion"),keys,{
       issuer,audience:env.ACCESS_AUD,algorithms:["RS256"],requiredClaims:["exp","email","sub"]
     })
     email=payload.email
     if(!allowed(email,env.GAP_EMAILS))throw Error()
   }catch{return new Response("Acesso negado",{status:403})}
   if(new URL(req.url).pathname==="/api/sync"){
     if(req.method!=="POST"||req.headers.get("Origin")!==new URL(req.url).origin)return new Response(null,{status:403})
     return Response.json(await sync(env,email))
   }
   if(new URL(req.url).pathname.startsWith("/api/"))return api(req,env.DB,email)
   const asset=await env.ASSETS.fetch(req)
   const response=new Response(asset.body,asset)
   response.headers.set("Cache-Control","private, no-store")
   response.headers.set("Content-Security-Policy","frame-ancestors 'none'; object-src 'none'; base-uri 'none'; script-src 'self'")
   return response
 }
}