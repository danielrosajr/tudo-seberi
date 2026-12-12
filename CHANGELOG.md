# Changelog

## [0.1.1] - 2026-12-11

### Adicionado
- Workflow de testes, build e publicação automática da demonstração no GitHub Pages.
- Aviso de demonstração pública e documentação de deploy.

### Alterado
- Testes automatizados usam registros fictícios e não dependem do CSV preliminar.
- Servidor local funciona sem o CSV privado, usando a base pública como alternativa.
- Pacote para GitHub exclui o CSV preliminar, relatório interno e HTML com dados incorporados.

## [0.1.0] - 2026-12-11

### Adicionado
- Guia comercial responsivo com pesquisa, categorias, filtros, perfis e favoritos locais.
- Tema claro e escuro.
- Adaptadores CSV e JSON; integração Supabase preparada, não conectada.
- Importação local de dados para testes e build separado para registros revisados.
- Testes de parser, pesquisa e repositórios de dados.

### Limitações
- Sem autenticação, CRUD administrativo ou conexão ativa com Supabase.
- Base preliminar não verificada; não distribuída publicamente.
