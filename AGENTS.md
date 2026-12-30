# GAP · Alterações simultâneas

Leia a main atual e crie uma branch por pedido. No piloto, use a branch de integração indicada pela equipe. Abra uma PR com o escopo e os resultados. Aguarde autorização explícita de quem solicitou antes de integrar. Nunca envie diretamente para main, force o envio ou apague o trabalho de outra pessoa.

Antes de integrar, incorpore a base mais recente e repita os testes. Se as mudanças forem incompatíveis, mostre as alternativas e aguarde decisão. Não resolva automaticamente conflitos financeiros.

Use Node 22.13 ou superior e execute `node valor-periodo.test.mjs` e `node piloto/test.mjs`. Execute também a verificação de interface descrita em .github/workflows/verificar.yml.

Nunca substitua base.json, rascunhos, dados do TCE, pagamentos ou dados de produção ao alterar código. Use somente dados fictícios nos testes. Não publique segredos, e-mails da equipe ou bases exportadas. Não migre, publique ou troque a hospedagem do piloto sem teste nas três contas e autorização.
