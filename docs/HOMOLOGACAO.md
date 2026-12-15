# Homologação local da etapa 6.2

Use a pilha descartável e contas de ensaio para confirmar gravações. No ambiente com dados reais limite o roteiro a consultas e prévias. Nunca publique empresas reais como teste. Anote o módulo, o resultado e o código sanitizado das falhas.

| Módulo | Ensaio e resultado esperado |
|---|---|
| Login | Entre como administrador. Um revisor não deve ver ferramentas de administração. Confira a versão na barra superior. |
| Dashboard | Compare contagens com as listas filtradas. Retorne sem perder os filtros. |
| Triagem | Marque dois candidatos fictícios, confira as exclusões e desmarque um. Confirme somente no ambiente descartável. |
| Aprovação | Verifique o relatório por registro e a ausência de publicação. Reverta uma aprovação sem vínculos. Repita com ficha vinculada e espere bloqueio. |
| Duplicidades | Escolha o principal em dois pares fictícios. Retire uma decisão e confirme a outra após a prévia. Confira o secundário rejeitado e reabra com motivo. Em duas abas, tente confirmar uma prévia antiga e espere bloqueio. |
| Qualidade | Registre “Não existe” para site ausente. Confira que a ausência bruta continua e a pendência sai. Confira Próximas ações. |
| CRM e agenda | Crie uma interação, marque retorno, reagende e conclua. Confira data, hora e histórico. |
| Ficha | Use um comércio fictício. Teste telefone inválido, perda da conexão e descarte cancelado. Salve como rascunho e confira o catálogo vazio para a ficha. |
| Produtos e serviços | Adicione, edite, busque e remova uma oferta sintética. Verifique a associação à ficha. |
| Imagens | Experimente arquivo inválido e imagem sintética. Confirme acesso privado antes da publicação. |
| Prévia pública | Compare texto, imagens, horários e ofertas com o formulário. Não deve haver CNPJ, CRM ou notas privadas. |
| Publicação | Verifique e aprove somente a empresa fictícia. Autorize a divulgação explicitamente. Confira a busca e a imagem no guia sem login. |
| Despublicação | Retire a ficha do guia, atualize a busca e confirme bloqueio da imagem. |
| Usuários | Confira indícios, sessões e último acesso. Simule desativação sem confirmar na base operacional. A própria conta deve ficar fora da seleção. |
| Diagnóstico | Confira serviços, expanda uma falha de teste, copie os detalhes e confirme ausência de dados pessoais. Reabra o painel para verificar o histórico protegido. |
| Celular e temas | Repita comparação, qualidade e prévia em tela estreita nos dois temas. Confira foco, contraste, rolagem e botões. Use emulação local sem expor portas na rede. |

A suíte automatizada prepara e descarta sua própria instância. Para ensaio manual com gravações, mantenha uma instância separada apenas com fixtures. Interrompa se houver dúvida sobre o destino.
