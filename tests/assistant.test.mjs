import test from 'node:test';
import assert from 'node:assert/strict';
import { evidence } from '../tools/backend/admin/matching.js';

test('Nomes, abreviações, plurais, referências e grafias próximas são indícios',()=>{
  for(const [nome,alias] of [
    ['Farmácia São João','São João Farmácias'],['Mercado do João','João Mercado'],
    ['Oficina Mecânica Silva','Mecânica Silva'],['Farm. São João','Joao, Sao Farmácia'],
    ['Mercado Silva','Merc. Sliva'],['Silva Comércio Ltda','Com. Silva'],
  ]) assert.equal(evidence({razao:nome},{alias})?.level,'Média',nome);
  assert.equal(evidence({nome:'Mercado'},{nome:'Mercados'}),null);
  assert.equal(evidence({nome:'Silva 1'},{nome:'Silva 2'}),null);
});
test('Endereço reforça o indício e CNPJs diferentes alertam sobre filiais',()=>{
  const a={comercial:'Loja Iris',endereco:'R. Um, 21',cnpj:'00000000000101'};
  const b={fantasia:'Íris Loja',endereco:'Rua Um 21'};
  assert.equal(evidence(a,b).level,'Alta');
  const weak=evidence(a,{...b,cnpj:'00000000000202'});
  assert.equal(weak.level,'Baixa');
  assert.match(weak.reasons.join(' '),/filiais/);
});
