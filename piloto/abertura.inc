const ciColumns=["Contrato","Objeto","Vigência","Período em ","Mensal","Previsão bruta","Já coberto","A empenhar"]
function analyzeOpening(c,y){
 const start=y+"-01-01",end=y+"-12-31"
 const spans=c.mem.filter(i=>i.from)
 const fixed=spans.filter(i=>i.type==="Mensal")
 const unit=c.qual.name
 const missing=[]
 const pendingMaterial=["Pronta entrega","Fornecimento parcelado de materiais"].includes(unit)
 if(c.start>=start||c.end<start||c.g.state===states[2])missing.push("Fora da vigência de passagem")
 if(unit==="A classificar")missing.push("Confirmar classificação")
 if(c.status!=="Conferido"||c.g.need==null||!spans.length)missing.push(c.err[0]||c.wait[0]||"Validar cálculo")
 if(!c.obj||!c.docCt)missing.push("Completar objeto e documento SEI")
 if(c.nes.some(n=>n.date<start&&n.left>0)||c.entries.some(n=>+n.ano<y&&n.net>n.liq)){
   if(!c.rollover?.[y])missing.push("Conferir saldos de empenhos anteriores")
 }
 if(pendingMaterial&&!c.rollover?.[y])missing.push("Conferir quantidade pendente e cobertura anterior")
 if(c.entries.some(n=>!n.manual&&+n.ano===y))missing.push("Conciliar cobertura do Portal")
 if(c.g.need<=0)missing.push("Sem necessidade apurada")
 const gross=c.g.budget,need=c.g.need
 if(need>gross)missing.push("Revisar rateio")
 const from=spans.map(i=>i.from).sort()[0]||start,to=spans.map(i=>i.to).sort().at(-1)||end
 let monthly=null
 if(["Serviço contínuo","Locação"].includes(unit)){
   if(c.valuation&&c.control?.auto)monthly=Number(calculate(c.valuation,y,to).monthly)/100
   else if(fixed.length&&fixed.every(i=>i.from===fixed[0].from&&i.to===fixed[0].to))monthly=soma(fixed,i=>i.price)
   else if(fixed.length)monthly="Conforme memória"
   else missing.push("Mensalidade pendente")
 }
 return {c,missing,values:[c.no+" · "+c.company,c.obj,date(c.start)+" a "+date(c.end),date(from)+" a "+date(to),monthly,gross,round(gross-need),need]}
}
function makeCI(sample=false){
 const y=sample?2027:year
 const picked=carteira.filter(c=>checked.has(c.key)).map(c=>analyzeOpening(c,y))
 const blocked=sample?[]:picked.filter(x=>x.missing.length)
 const valid=sample?[]:picked.filter(x=>!x.missing.length)
 const rows=sample?[
 ["001/2026","Limpeza contínua","01/07/2026 a 30/06/2027","Jan–jun",10500,63000,0,63000],
 ["002/2026","Manutenção sob demanda","01/10/2026 a 30/09/2027","Jan–set",null,40000,5000,35000],
 ["003/2026","Papel A4 · 200 resmas pendentes a R$ 30,00","01/11/2026 a 28/02/2027","Jan–fev",null,6000,0,6000]
 ]:valid.map(x=>x.values)
 if(!sample&&!picked.length)return toast("Selecione os contratos da abertura.")
 const totals=[5,6,7].map(k=>soma(rows,r=>r[k]))
 const table=grid(ciColumns.map((x,i)=>i===3?x+y:x),rows.map(row=>"<tr>"+row.map(v=>"<td>"+(typeof v==="number"?money(v):esc(v??"—"))+"</td>").join("")+"</tr>").join("")+
 '<tr><td colspan="5"><b>Total</b></td>'+totals.map(v=>"<td><b>"+money(v)+"</b></td>").join("")+"</tr>")
 const body=`<div class="paper ciGap" id="ciGap">
 <small>ARPE · GAP · ${sample?"EXEMPLO FICTÍCIO":"MINUTA PARA CONFERÊNCIA"}</small>
 <h2>Comunicação Interna · Abertura do exercício de ${y}</h2>
 <p>À Gerência Orçamentária, Financeira e Contábil<br>À CAF, para ciência</p>
 <p><b>Assunto – Solicitação de empenhos para os contratos vigentes em ${y}</b></p>
 <p>Solicitamos a emissão das notas de empenho à conta das dotações orçamentárias de ${y}, no valor total de <b>${money(totals[2])}</b>, para custear as obrigações relacionadas no quadro abaixo. Os valores consideram o período de execução no novo exercício, as entregas pendentes e a cobertura válida já identificada.</p>
 ${table}<p>Para os serviços contínuos, a coluna mensal indica a remuneração de referência. Para despesas sob demanda e materiais, a previsão considera o consumo estimado ou o saldo de entrega conferido.</p>
 ${valid.map(({c})=>`<p>${esc(c.no)} · Processo SEI ${esc(c.sei)} · Contrato ${esc(c.docCt)} ${c.docAd?"· Aditivo "+esc(c.docAd):""} ${esc(c.rollover?.[y]||"")}</p>`).join("")}
 <p>Atenciosamente,</p><p>Gerência responsável</p></div>`
 modal("Reempenhamento · "+y,(rows.length?actions([btn("print","Imprimir / PDF"),btn("copyCI","Copiar CI")])+body:"<p>Nenhuma linha apta para solicitação.</p>")+
 (blocked.length?'<div class="notice noPrint">Fora do pedido · '+blocked.map(x=>esc(x.c.no+" — "+x.missing.join(" · "))).join("<br>")+"</div>":""),"ciModal")
}
function reportHome(){
 return `<section><h2>Abertura do exercício</h2><p>Selecione a vigência de passagem para emitir uma CI consolidada com a dotação do novo exercício.</p>${actions([btn("page:3","Abrir seleção","","primary"),btn("sampleCI","Exemplo de CI · 2027")])}</section>`+reports()
}