// Configuração pública: nunca colocar service_role, senhas ou chaves privadas aqui.
export default {
  provider: 'csv', // csv | json | supabase
  csvUrl: './public-data/estabelecimentos_aprovados.csv',
  jsonUrl: './public-data/estabelecimentos_aprovados.json',
  supabaseUrl: '',
  supabaseAnonKey: '',
  city: 'Seberi',
  uf: 'RS',
  preview: false,
};
