# Homologação da GAP

Esta alteração estende o piloto, isolado da main. Não substituir a base ou publicar o piloto com dados de trabalho. Use Node 24 na raiz.

```
node --check main.js
node --check piloto/worker.mjs
node valor-periodo.test.mjs
node piloto/test.mjs
node piloto/gestao.test.mjs
```

O teste do piloto executa o build que prepara piloto/dist. A simulação do DOM não valida layout, impressão ou identidade. Testar no ambiente isolado com três contas antes de qualquer promoção.

## Roteiro de aceite

1. Em Contratos, use Revisar para confirmar a categoria sugerida, justificar exceções de situação e informar o saldo de entrega. Configurações permite adicionar categorias. Cadastre os atributos da despesa em cada NE. Para cronograma manual, use uma data ISO e um percentual acumulado por linha. Sem cronograma não há extrapolação por tempo decorrido.
2. Em Valor e limites, aplique a memória após conferir os documentos. Em Classificação e regras, escolha usar a memória por unidade para substituir as parcelas fixas no cálculo. Confirme a correspondência das chaves de cobertura. Parcelas manuais permanecem armazenadas. Para consumo variável use as parcelas manuais e o saldo físico. Aprove cada versão da previsão indicando a referência.
3. Em Execução, confira competência, documentos e rateios. A visualização da UG inclui notas sem vínculo. A visão contratual separa DEA e restos a pagar. A execução por vigência fica pendente quando o extrato agregado não permite distribuição. Verifique os filtros em Dashboard. Sem rateio do planejamento por natureza a referência aparece como pendente.
4. Simule justificativas laranja e vermelha, vencimento, alteração cadastral, estorno, conflito de revisão e restauração. Compare o extrato da auditoria. A justificativa vence no início do dia indicado. Confirme a revisão em outra sessão após recarregar.
5. Em Relatórios, consulte o exemplo fictício. Abra Abertura do exercício, selecione o ano e marque os contratos. Confira documentação, cobertura por parcela e entregas remanescentes. A CI só soma linhas validadas. O valor já coberto na CI é a parte da previsão coberta, limitada por parcela. Uma NE anterior com saldo exige conferência documental. O relatório não emite NE. No PDF, use o diálogo de impressão do navegador.
6. Valide as três contas, um quarto acesso recusado, a exportação, impressão em paisagem e o uso em celular.

## Conexões externas pendentes

Seguir piloto/README.md para D1 e Access. O exemplo de Wrangler não é uma configuração ativa. O cron de 09h UTC corresponde às 06h de Recife. Os vínculos TOME e PORTAL são serviços privados a provisionar com cargas fictícias no ensaio. Recebem GET /ug/410201 e retornam JSON com ug, asOf (AAAA-MM-DD) e rows. Não há captura direta dos portais neste pacote.

- TOME usa key estável localT seguida de dígitos, no, company, cnpj, obj, start, end, global e sei. Campos manuais têm precedência. Revise as diferenças sinalizadas antes de consolidar.
- PORTAL usa uma linha por ne, doc (CNPJ), hist, comp (AAAA-MM), date (emissão), sei, kind, el, sub, fund, action, subaction, net, liq e paid. Valores numéricos em reais para a UG inteira. Os serviços devem entregar totais reconciliados e sem duplicação por documento. O painel não infere competências de liquidação a partir do total da nota.
- Cada fotografia é gravada em uma linha do banco. Verificar tamanho com cargas maiores e particionar por exercício antes da migração se necessário. Testar falhas, divergências e reconciliação com os sistemas de origem. A ausência de conector não deve ser tratada como execução zero.
