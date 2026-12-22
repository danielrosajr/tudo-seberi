import test from 'node:test';
import assert from 'node:assert/strict';
import {mapLink,parseSuggestions} from '../tools/backend/admin/suggestions.js';

test('Referência privada aceita somente HTTPS e destinos conhecidos',()=>{
 for(const url of ['https://share.google/abc','https://maps.app.goo.gl/teste','https://www.google.com.br/maps/place/demo','https://maps.google.com/?q=demo'])
  assert.ok(mapLink(url));
 for(const url of ['http://share.google/abc','https://share.google@outro.test/a','https://maps.app.goo.gl.evil.test/','javascript:alert(1)','https://google.com/mail','https://share.google/ a'])
  assert.equal(mapLink(url),false);
});
test('Texto rotulado, cartão único e JSON limitado aos campos permitidos',()=>{
 const text=parseSuggestions('Nome comercial: Aurora\nRazão Social: Exemplo Ltda\nCNPJ: 123\nSegunda-feira: 08:00-11:00\nInstagram: https://instagram.com/exemplo\nSenha: exemplo');
 assert.deepEqual({...text},{nome:'Aurora',razao:'Exemplo Ltda',cnpj:'123',Segunda:'08:00-11:00',instagram:'https://instagram.com/exemplo'});
 const card='BEGIN:VCARD\nVERSION:4.0\nFN:Aurora\nADR;TYPE=WORK:;;Rua Fictícia;Vila Guia;RS;99999999;Brasil\nTEL;TYPE=WORK:tel:+555533331111\nGEO:geo:-1,2\nEND:VCARD';
 assert.deepEqual({...parseSuggestions(card)},{nome:'Aurora',endereco:'Rua Fictícia',municipio:'Vila Guia',uf:'RS',cep:'99999999',telefone:'+555533331111',location:'-1,2'});
 assert.throws(()=>parseSuggestions(card+'\n'+card));
 assert.throws(()=>parseSuggestions('Nome: Um\nNome: Dois'));
 assert.throws(()=>parseSuggestions('a'.repeat(16001)));
 assert.deepEqual({...parseSuggestions('{"horarios":{"sábado":"Fechado"},"aliases":["A1","A2"],"site":"https://share.google/demo","autorizado":true,"__proto__":{}}')},{'Sábado':'Fechado',alias:'A1\nA2'});
});
