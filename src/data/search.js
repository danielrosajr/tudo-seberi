import {normalize} from './model.js';
// Sinônimos apenas de categorias: não afirmam que um produto específico é vendido.
const synonyms={'alimentacao':'comida restaurante restaurantes padaria pizzaria lanche lanchonete cafe refeicao','mercados':'mercado supermercado atacarejo mercearia compras','farmacias':'farmacia drogaria remedio medicamentos','tecnologia e internet':'informatica computador internet provedor tecnologia','automotivo':'mecanica oficina automovel carro moto','agro':'agropecuaria agricultura agronomia cerealista','saude':'clinica medico dentista consultorio','beleza':'salao cabeleireiro barbearia manicure','casa e moveis':'movel mobiliario','combustiveis':'posto gasolina combustivel','construcao':'material materiais construcao','esportes':'academia esporte','financeiro':'banco cooperativa credito','moda':'roupa roupas calcado calcados vestuario','pets':'pet animal veterinaria','hospedagem':'hotel pousada','flores e eventos':'floricultura flor flores','servicos publicos':'prefeitura prefeitura municipal'};
function close(a,b){if(a===b)return true;if(a.length<5||Math.abs(a.length-b.length)>1)return false;let i=0,j=0,d=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++d>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}return d+(a.length-i)+(b.length-j)<=1;}
export function filterBusinesses(rows,{query='',category='',city='',favorites=null,verified=false}={}){
 const q=normalize(query);const tokens=q.split(' ').filter(Boolean);
 return rows.filter(r=>{
 if(city&&`${r.city}|${r.uf}`!==city)return false;if(category&&!r.categories.includes(category))return false;if(favorites&&!favorites.includes(r.id))return false;if(verified&&!r.verified)return false;
 const direct=normalize([r.name,r.address,r.city,r.description,...r.categories,...r.keywords,...r.products,...r.services].join(' '));
 const expanded=direct+' '+r.categories.map(c=>synonyms[normalize(c)]||'').join(' ');
 return tokens.every(t=>expanded.includes(t)||expanded.split(' ').some(w=>close(t,w)));
 }).sort((a,b)=>{const rank=r=>q?(normalize(r.name)===q?0:normalize(r.name).includes(q)?1:2):0;return rank(a)-rank(b)||a.name.localeCompare(b.name,'pt-BR');});
}
