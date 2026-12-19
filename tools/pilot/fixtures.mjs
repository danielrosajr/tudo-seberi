import { contract, digest, hash } from './review.mjs';

const examples = [
  ['milho', 'Varanda do Milho', 'Alimentação', 'Pamonha', 'Encomendas', '#9c481c', '🌽'],
  ['mesa', 'Mesa da Colina', 'Restaurante', 'Picadão', 'Entrega de refeições', '#963444', '🍲'],
  ['rede', 'Sinal do Vale', 'Internet', 'Roteador', 'Internet rural', '#24569a', '📡'],
  ['fone', 'Bancada Azul', 'Informática', 'Capinha', 'Conserto de celular', '#235b70', '📱'],
  ['luz', 'Faísca da Serra', 'Serviços elétricos', 'Lâmpada', 'Eletricista', '#765119', '💡'],
  ['gas', 'Chama do Campo', 'Gás', 'Gás de cozinha', 'Entrega', '#674293', '🔥'],
  ['frete', 'Rota das Araucárias', 'Transportes', 'Caixas', 'Frete', '#15634d', '🚚'],
];

// Ilustrações internas de teste. O compilador comercial não aceita SVG de estabelecimentos.
function illustration(color, icon) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 240">
    <rect width="720" height="240" fill="${color}"/>
    <circle cx="568" cy="64" r="105" fill="#fff" opacity=".09"/>
    <path d="M0 150Q120 50 330 173T720 90V240H0" fill="#fff" opacity=".13"/>
    <path d="M0 182Q260 279 492 165T720 184V240H0" fill="#132d29" opacity=".26"/>
    <circle cx="360" cy="120" r="94" fill="#fff3d6"/>
    <text x="360" y="160" font-size="112" text-anchor="middle">${icon}</text>
  </svg>`);
}

export function fixtures(stage) {
  if (!['inicial', 'atualizada', 'retirada', 'vazia'].includes(stage)) throw Error('Cenário desconhecido');
  const records = [], grants = new Map(), images = new Map();
  for (const [i, [key, nome, categoria, product, service, color, icon]] of examples.entries()) {
    const id = 'lab-' + key;
    const record = {
      id, nome: nome + ' · Exemplo', municipio: 'Seberi', uf: 'RS', categoria,
      descricao: 'Estabelecimento fictício para ensaio do guia.',
      produtos: [product], servicos: [service], telefone: '(00) 0000-000' + i,
      horarios: { Segunda: '08:00-17:00', Sábado: '08:00-12:00', Domingo: 'Fechado' },
      status: 'aprovado', demo: true, publicar: true, verificacao: 'verificado', archived: false,
      crm: 'INTERNO-NAO-EXPORTAR', whatsapp: 'CONTATO-PRIVADO',
    };
    if (i === 0 && stage !== 'inicial') record.produtos.push('Bolo de milho');
    const image = illustration(color, icon);
    records.push(record);
    images.set(id, image);
    grants.set(id, {
      contract, reviewed: true, revision: digest(record), index: false,
      publish: stage !== 'vazia' && !(stage === 'retirada' && i === 1),
      fields: ['nome','municipio','uf','categoria','descricao','produtos','servicos','telefone','horarios'],
      businessContacts: ['telefone'], rights: true, cover: hash(image),
    });
  }
  return { records, grants, images, complete: true };
}
