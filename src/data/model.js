// Modelo canônico e parser CSV (UTF-8 BOM, aspas, vírgulas e quebras internas).
export const normalize = value => String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function parseCsv(text){
 text=String(text).replace(/^\uFEFF/,'');
 let rows=[],row=[],cell='',quoted=false,afterQuote=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;afterQuote=true;}}else cell+=c;continue;}
  if(c==='"'&&!cell&&!afterQuote){quoted=true;continue;}
  if(c===','){row.push(cell);cell='';afterQuote=false;continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';afterQuote=false;continue;}
  if(afterQuote)throw new Error('CSV inválido: caracteres após aspas.');
  cell+=c;
 }
 if(quoted)throw new Error('CSV inválido: aspas não fechadas.');
 if(cell||row.length){row.push(cell);rows.push(row);}
 const headers=(rows.shift()||[]).map(x=>x.trim());
 if(!headers.includes('id')||!headers.some(h=>['nome','name','nome_fantasia'].includes(h)))throw new Error('CSV precisa ter as colunas id e nome (ou name/nome_fantasia).');
 if(new Set(headers).size!==headers.length)throw new Error('CSV contém cabeçalhos repetidos.');
 return rows.map((values,i)=>{if(values.length!==headers.length)throw new Error(`CSV: quantidade de colunas incorreta na linha ${i+2}.`);return Object.fromEntries(headers.map((h,j)=>[h,values[j]]));});
}
const field=(r,...keys)=>{for(const k of keys){if(r[k]!=null&&String(r[k]).trim())return String(r[k]).trim();}return '';};
const list=v=>Array.isArray(v)?v.map(String).map(s=>s.trim()).filter(Boolean):String(v??'').split('|').map(s=>s.trim()).filter(Boolean);
export function normalizeRow(r){
 const name=field(r,'nome','name','nome_fantasia','razao_social');
 return {demo: ['true','1','sim'].includes(normalize(r.demo)),id:field(r,'id'),name,categories:list(r.categorias??r.categories??r.categoria??'Outros').length?list(r.categorias??r.categories??r.categoria??'Outros'):['Outros'],city:field(r,'municipio','cidade','city'),uf:field(r,'uf'),address:field(r,'endereco','address'),phone:field(r,'telefone','phone'),whatsapp:field(r,'whatsapp'),website:field(r,'site','website'),description:field(r,'descricao','description'),keywords:list(r.palavras_chave??r.keywords),products:list(r.produtos??r.products),services:list(r.servicos??r.services),source:field(r,'origem','source'),reference:field(r,'referencia','reference'),notes:field(r,'observacoes','notes'),verified:['verificado','verificada','verified'].includes(normalize(field(r,'verificacao','verification')))||r.verified===true,published:['true','1','sim'].includes(normalize(field(r,'publicar','published')))};
}
export function validateRows(rows){
 if(!Array.isArray(rows))throw new Error('A base deve conter uma lista de registros.');
 const result=rows.map(normalizeRow);const ids=new Set();
 for(const r of result){if(!r.id||!r.name||!r.city||!r.uf)throw new Error('Cada registro precisa de id, nome, município e UF.');if(ids.has(r.id))throw new Error(`ID duplicado: ${r.id}`);ids.add(r.id);}
 return result;
}
export function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}}
export function phoneDigits(value){const s=String(value||'').replace(/\D/g,'');return /^(?:\d{10,11}|55\d{10,11})$/.test(s)?(s.length<=11?'55'+s:s):'';}

export function businessPath(id, name) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return null;
  const slug = normalize(name).slice(0, 72).trim().replaceAll(' ', '-') || 'local';
  return '/comercio-' + slug + '~' + id;
}
