# Central de publicação · etapa 7.4

> Registro histórico da etapa 7.4. Para o estado atual dos ambientes e das cópias, consulte [rotina editorial](ROTINA_EDITORIAL.md) e [continuidade](CONTINUIDADE.md).

## Ensaio diário

Abra [Central de publicação](http://127.0.0.1:5574/#/admin/publicacao) e use a primeira conta sintética de `private/editorial/acesso.txt`. Não copie credenciais para relatórios. Para reiniciar o laboratório após desligar a máquina, o responsável local com acesso ao Docker usa `bash tools/backend/editorial/start.sh`. O projeto seberi-editorial usa API 57321 e banco 57322. Não use dados reais. O guia de sete exemplos em 5475 é independente.

1. Clique em **Como utilizar esta página?** ou filtre pelos indicadores. Uma mesma ficha pode estar incluída e aguardar retirada. Pesquise por nome, cidade ou categoria. Confira a fila e resolva duplicidades antes de criar ou vincular a ficha.
2. Abra a revisão. Confira nome, município, UF e categoria. Use os atalhos de ficha, ofertas, perfil e imagens. Confira as ofertas com o responsável. Categoria não prova oferta. Salve o progresso antes de trocar de módulo e retorne à central. Alterações cadastrais invalidam a revisão anterior. O histórico guarda as decisões e os rascunhos.
3. Marque as seis conferências após revisar os campos e a prévia. Escolha somente informações autorizadas. Registre responsável, método, data, referência privada e eventual validade. Contatos comerciais, capa e indexação têm controles próprios. O laboratório simula os telefones, aceita apenas capa na distribuição e mantém a indexação bloqueada.
4. **Registrar autorização** e depois **Aprovar ficha** são decisões distintas. Cadastro verificado, CNPJ, presença na internet e visibilidade dinâmica não concedem autorização. Salvar novo rascunho suspende a aprovação anterior.
5. Em **Prévia coletiva**, confira campos, inclusões, atualizações, exclusões e bloqueios. A geração substitui o conjunto completo de até 500 fichas após confirmação. Se a prévia vencer, atualize a central e confira tudo novamente. Use **Verificar integridade** e consulte o histórico das últimas 50 versões. Não há deploy.
6. Para retirar, informe o motivo e revogue. Gere imediatamente a distribuição sem a ficha. O mesmo cuidado vale para vencimento ou edição. **Preparar retorno** reconstrói a interseção com a versão imediatamente anterior e exige a mesma decisão válida. Confira as retiradas antes de confirmar, inclusive se o resultado for vazio. Nunca restaure diretamente uma pasta antiga.

O cenário local inclui candidatos novos, pares duplicados, Ateliê Prisma incompleto, Oficina Pixel para autorizar, Café Neblina revogado e retirado, Livraria Horizonte incluída, Horta Aurora alterada e Estúdio Brisa pronto. Os últimos três exemplos foram montados na instância local após a carga inicial. Em uma instalação nova, crie três fichas sintéticas, aprove duas e gere. Edite e aprove novamente uma das duas, depois aprove a terceira para comparar.

## Segurança e continuidade

O painel 74 usa contrato de banco 20261216000100 e extensão editorial-1. Somente o laboratório e o teste descartável habilitam a extensão. O servidor local exige origem, sessão e autorização administrativa no banco. O gerador relê decisões e revisões, valida a lista permitida e o hash da capa e recodifica a imagem. Uma falha de validação interrompe o lote. Corrija a ficha ou suspenda a aprovação e gere nova prévia.

As versões e recibos em `private/editorial/distributions` são privados. O ponteiro current identifica a distribuição local, sem atestar visibilidade externa. Não compartilhar manifestos nem evidências. A cópia do banco sozinha não inclui essas pastas. Antes de uso real, testar restauração conjunta com mídia, decisões e revogações recentes, proteger cópias e chaves separadamente e revalidar tudo após restauração. A revisão usa também versões internas de linhas do PostgreSQL, que podem mudar na restauração e exigir nova aprovação.

O proprietário precisa aprovar separadamente alterações na operação, tratamento de dados reais, hospedagem e publicação. Antes de liberar, validar o adaptador real, autorizações documentadas, retirada urgente, expiração, monitoramento, HTTPS, cache e indexação por ficha. Em incidente, bloquear a página e a mídia na origem, substituir o conjunto completo, invalidar caches e verificar página, busca, catálogo e sitemap. Seguir [piloto](PILOTO_7_3.md), [continuidade](CONTINUIDADE.md) e [hospedagem](HOSPEDAGEM.md). A opção dinâmica mantém requisitos próprios de gateway, sessão, RLS e Storage.

## Otimização em homologação

Após confirmar projeto seberi-homolog e porta 56322, conferir 16 migrations, guardar a definição anterior e verificar o backup cifrado 20261219T043847Z.tsb com seis objetos de mídia, foi aplicada somente 20261219000100. Média de 30 chamadas locais de quality_page em milissegundos, com resultados e hashes iguais.

| Cenário | Resultados | Antes | Depois |
|---|---:|---:|---:|
| Geral | 39 | 3,874 | 3,461 |
| Alimentação | 10 | 1,876 | 1,852 |
| Busca loja | 35 | 3,636 | 3,482 |

A amostra pequena não garante ganho em produção. Permaneceram iguais os inventários de dados, políticas, permissões e mídia. A função mantém SECURITY DEFINER, search_path vazio, bloqueio anônimo, concessão a authenticated e verificação interna de acesso. Em regressão, suspender o uso, restaurar a definição anterior por migration corretiva revisada e comparar novamente. Não apagar o histórico.

A operação continua com 16 migrations. A otimização depende de autorização própria e novo backup. A extensão 20261219000200 fica fora da sequência normal em tools/backend/editorial e exige revisão e autorização separadas antes de qualquer uso persistente com dados reais.

## Evidências locais

- Inventários finais idênticos aos iniciais. Operação com 1.772 candidatos, 1.756 reais, 31 contas, 21 vínculos de função e 2.034 eventos de histórico. Homologação com 40 candidatos de ensaio, três contas, dois vínculos, 153 eventos e seis objetos.
- Playwright em celular e desktop, temas claro e escuro, teclado, rascunho após recarga, autorização, aprovação, distribuição, retirada e prévia de retorno sem reincluir a revogada. Conferência separada com capa, horários, oferta e navegação de ida e volta entre central e ficha.
- Supabase descartável com conflito de gravação editorial, auditoria, RLS, MFA, sessão revogada, Storage, recusa de backup adulterado e restauração em segundo projeto com login AAL2. Nenhuma escrita de teste nos dois ambientes existentes.
- Suíte principal com 36 aprovações e uma verificação opcional pulada por ausência do CSV privado. Testes do backend, build, catálogo estático e auditoria de dependências concluídos.
