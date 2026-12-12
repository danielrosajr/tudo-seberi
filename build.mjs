import {cp,mkdir,rm,writeFile,readFile} from 'node:fs/promises';
import {parseCsv, validateRows} from './src/data/model.js';
import config from './config.js';
if(config.preview)throw Error('Desative preview em config.js antes de gerar a versão pública.');
// Distribuição explícita: nunca copiar private, testes, configurações locais ou CSV bruto.
await rm('dist',{recursive:true,force:true}); await mkdir('dist',{recursive:true});
for(const p of ['index.html','config.js','styles.css','logo.svg','src','vendor']) await cp(p,'dist/'+p,{recursive:true});
await mkdir('dist/public-data',{recursive:true});
const source=await readFile('public-data/estabelecimentos_aprovados.csv','utf8');
const rows=validateRows(parseCsv(source)).filter(r=>r.published && r.verified);
const publicRows=rows.map(({id,name,categories,city,uf,address,phone,whatsapp,website,description,keywords,products,services})=>({id,nome:name,categoria:categories.join('|'),municipio:city,uf,endereco:address,telefone:phone,whatsapp,site:website,descricao:description,palavras_chave:keywords.join('|'),produtos:products.join('|'),servicos:services.join('|'),publicar:'true',verificacao:'verificado'}));
const headers=['id','nome','categoria','municipio','uf','endereco','telefone','whatsapp','site','descricao','palavras_chave','produtos','servicos','publicar','verificacao'];
const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
await writeFile('dist/public-data/estabelecimentos_aprovados.csv',headers.join(',')+'\n'+publicRows.map(r=>headers.map(h=>quote(r[h])).join(',')).join('\n'));
await writeFile('dist/public-data/estabelecimentos_aprovados.json',JSON.stringify(publicRows,null,2));
console.log(`dist/ pronto: ${rows.length} registros aprovados e verificados. Nenhum CSV preliminar foi incluído.`);
