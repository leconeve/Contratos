# Ensaio GAP com dados fictícios

A versão pública continua independente. Não envie dados reais, arquivos de configuração preenchidos, bases exportadas ou credenciais. Use a branch integracao/ensaio-gap como destino das PRs de ensaio.

## Verificação local

Na raiz com Node 24, rode `node valor-periodo.test.mjs` e `node piloto/test.mjs`. O segundo comando prepara piloto/dist com fornecedores e fontes vazios. Ele usa SQLite em memória, simula a renderização inicial e verifica o cabeçalho do XLSX. Não substitui um teste de navegador, D1 e Access. A montagem interrompe o processo se os pontos de integração do main.js mudarem.

## Ambiente isolado

1. Em cópia descartável com Node 24, instale jose 6 e Wrangler 4 em piloto. Prepare um banco D1 vazio exclusivo do ensaio. Execute schema.sql apenas nele. Aplique a configuração em ambiente restrito, fora do Git.
2. Use worker.mjs como main do Wrangler em piloto, com compatibility_date 2026-01-01, d1_databases com binding DB e assets com directory ./dist, binding ASSETS e run_worker_first true. Desative preview_urls. Não publique nenhum arquivo da raiz. Use somente a saída nova do build em diretório limpo.
3. Configure Cloudflare Access sobre toda a origem do ensaio, incluindo /api/*, sem bypass. Restrinja a três endereços por código temporário. Configure no Worker ACCESS_ISSUER (https://equipe.cloudflareaccess.com sem barra final), ACCESS_AUD e GAP_EMAILS (três e-mails separados por vírgula) fora do repositório. Sem essas variáveis o Worker recusa o acesso. Confira a proteção antes de compartilhar. O autor vem do token validado.
4. Cadastre dois contratos fictícios locais. Recarregue em duas sessões. Abra o mesmo contrato nas duas, altere o mesmo campo e salve em sequência. Na segunda compare as três versões. O rascunho fica na sessão da aba até confirmar ou descartar. Não feche a aba com pendência. Para listas, a seleção troca a lista inteira. Se ambos mudaram lançamentos, preserve a lista atual e reconcilie manualmente antes de descartar a proposta.
5. Repita com contratos diferentes. Recarregue na terceira conta e confira ambos. Restaure um pelo histórico e confira a revisão nova e o outro intacto. Teste a recusa de um quarto endereço no painel e API. Teste também perda de conexão, retomada e novo conflito durante a reaplicação.

## Antes da produção

Validar as três contas com PRs independentes, conflito intencional e teste financeiro negativo. Após validar CI, configurar proteção da main incluindo administradores, PR obrigatória, testes e atualização da branch, sem force push nem exclusão. Não integrar o piloto diretamente na produção.

A API do ensaio aceita somente ct-local*. A migração exige suporte às chaves TCE e origem restrita, reconciliação dos rascunhos e cópia de segurança testada. Congelar edições antigas e comparar contratos e totais por exercício e empenho antes de trocar o endereço. Não reverter banco ao reverter código. Não ativar publicação automática de branches de teste.
