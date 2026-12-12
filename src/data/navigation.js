export const navigation = [
  ['', 'home', 'Início'],
  ['buscar', 'search', 'Buscar'],
  ['publicar', 'plus', 'Publicar'],
  ['favoritos', 'heart', 'Favoritos'],
  ['perfil', 'user', 'Perfil'],
];
export const future = [
  'Profissionais e serviços',
  'Empregos',
  'Briques',
  'Imóveis',
  'Transporte',
  'Notícias',
  'Eventos',
  'Telefones úteis',
  'Achados e perdidos',
  'Estou procurando',
];
export const categoryIcons = [
  [/mercado/i, 'cart'],
  [/alimentação|restaurante|pizzaria/i, 'food'],
  [/farmácia|saúde|clínica/i, 'cross'],
  [/padaria/i, 'bread'],
  [/oficina|auto|serviço/i, 'tool'],
  [/roupa|moda/i, 'shirt'],
  [/agro|flor/i, 'leaf'],
  [/pet/i, 'pet'],
  [/internet/i, 'wifi'],
  [/informática/i, 'screen'],
];
export function categoryIcon(name) {
  return categoryIcons.find(([rule]) => rule.test(name))?.[1] || 'shop';
}
export const shortcuts = [
  ['Comércios', ''],
  ['Onde comer', 'comida'],
  ['Farmácias', 'farmácia'],
];
