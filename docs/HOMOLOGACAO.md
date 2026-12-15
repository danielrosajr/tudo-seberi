# Homologação local da etapa 6.2

## Preparar e acessar

Execute os comandos **na raiz do repositório**, onde ficam package.json e AGENTS.md. Esta configuração local usa Linux, systemd de usuário, Docker no socket local, Node 22.12 ou superior, npm, curl, flock, Python 3 com Pillow e WebP. Instale as dependências locais com `npm ci --prefix tools/backend` quando necessário.

| Comando | Efeito |
|---|---|
| `npm run homolog:start` | Inicia o projeto independente. No primeiro uso cria os exemplos. Nas retomadas conserva os dados. |
| `npm run homolog:status` | Mostra a disponibilidade dos serviços. |
| `npm run homolog:stop` | Para os dois servidores de homologação e a pilha de ensaio preservando seus volumes. |
| `npm run homolog:reset` | **Descarta todos os ensaios, contas, sessões, fotos e alterações da homologação** e reinicia com novos exemplos e senhas. |

Acesse o [painel de homologação](http://127.0.0.1:5374/#/admin), o [catálogo fictício](http://127.0.0.1:5375/#/buscar) e o [Mailpit de testes](http://127.0.0.1:56324). O Supabase usa a porta 56321 e o PostgreSQL 56322. Tudo fica restrito ao loopback. Nunca abra essas portas na rede.

Abra `private/homolog/acesso.txt` no editor local. Cada linha contém e-mail e senha de teste, na ordem administrador, revisor e usuário comum. Arquivo privado com modo 600 e pasta 700. Não envie o conteúdo para suporte ou ao Git. Use a primeira conta para revisão. Após o reset, saia de sessões antigas e consulte novamente o arquivo.

Confira o aviso **AMBIENTE DE HOMOLOGAÇÃO — DADOS FICTÍCIOS** antes de alterar registros. As portas 5174 e 5175 pertencem à operação. O projeto Docker seberi-homolog e as unidades de usuário seberi-homolog-admin e seberi-homolog-catalog são independentes. A suíte descartável continua usando 5274 e 5275. A recuperação da senha de teste usa o Mailpit de homologação.

A carga é inteiramente gerada por código. Para exercitar as telas da base consolidada, os exemplos passam pelo mesmo contrato privado somente no banco de homologação. Há 40 candidatos, 32 pendentes, sete aprovados, um rejeitado, cinco pares com casos relacionados, quatro fichas, uma publicada, produtos, serviços, contatos simulados, três compromissos, três interações, três solicitações e seis imagens geométricas. Não use números pessoais reais para testes. As métricas públicas continuam desativadas.

Após alterações de migrations, recrie o ensaio com reset se puder descartar o conteúdo. Se a carga inicial for interrompida, a rotina não sobrescreve contas existentes. Confira o estado e use reset somente para descartar a homologação. A inicialização não restaura dumps nem lê CSVs privados.

## Roteiro

Use somente as contas de ensaio para confirmar gravações. No ambiente com dados reais limite o roteiro a consultas e prévias. Nunca publique empresas reais como teste. Anote o módulo, o resultado e o código sanitizado das falhas.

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

A suíte automatizada prepara e descarta sua própria instância. Interrompa o teste se houver dúvida sobre o destino.
