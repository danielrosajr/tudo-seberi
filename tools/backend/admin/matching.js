const short = new Map(Object.entries({
  farm:'farmacia', merc:'mercado', mec:'mecanica', of:'oficina', com:'comercio',
  dist:'distribuidora', serv:'servico', ind:'industria', av:'avenida', r:'rua',
}));
const words = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !/^(d[aeo]s?|e|ltda|me|eireli|epp)$/.test(w))
  .map(w => short.get(w) || w.replace(/([aeiou])s$/,'$1'));
const generic = new Set(words('farmacia mercado oficina mecanica comercio servico distribuidora industria loja'));
function similar(a,b) {
  if (a===b) return true;
  if (Math.min(a.length,b.length)<4 || Math.abs(a.length-b.length)>1 || /\d/.test(a+b)) return false;
  if (a.length<b.length) return similar(b,a);
  let i=0;
  while(a[i]===b[i]) i++;
  return a.slice(i+1)===b.slice(i+(a.length===b.length?1:0)) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}
const names = r => [...new Set([...(r.aliases||[]),r.nome,r.razao,r.fantasia,r.alias,r.legal,r.comercial].filter(Boolean))];
export function evidence(a,b) {
  const street=words(a.endereco).join(' ');
  const address=street.length>5 && /\d/.test(street) && street===words(b.endereco).join(' ');
  const root=a.cnpj && b.cnpj && a.cnpj.slice(0,8)===b.cnpj.slice(0,8);
  let best=0, label='';
  for(const x of names(a)) for(const y of names(b)) {
    const left=words(x), right=words(y), pool=[...right];
    let hits=0, specific=false, fuzzy=false;
    for(const token of left) {
      let index=pool.indexOf(token);
      if(index<0) index=pool.findIndex(w=>similar(token,w));
      if(index<0) continue;
      const [other]=pool.splice(index,1);
      hits++;
      fuzzy ||= token!==other;
      specific ||= token.length>=3 && !generic.has(token) && !generic.has(other);
    }
    const score=2*hits/(left.length+right.length);
    if(specific && score>best && (hits>=2 || address || root || (score===1 && !fuzzy))) {
      best=score;
      label=(fuzzy?'Grafia próxima':'Termos comuns')+' · '+x+' × '+y+' ('+hits+' em comum)';
    }
  }
  if(!(best>=0.75 || root || (address && best>=0.5))) return null;
  const different=a.cnpj && b.cnpj && a.cnpj!==b.cnpj;
  return {
    level:different?'Baixa':address && best>=0.75?'Alta':best>=0.75?'Média':'Baixa',
    reasons:[label,address && 'Mesmo endereço com número',root && 'Mesma raiz de CNPJ',
      different && 'CNPJs diferentes. Confira se são filiais.'].filter(Boolean),
  };
}
