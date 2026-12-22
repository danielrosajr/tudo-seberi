import { Hint } from './hints.js';
// Apenas texto local. Nenhum link é resolvido ou carregado pelo importador.
const labels={
 nome:'Nome comercial',razao:'Razão social',alias:'Nomes alternativos',cnpj:'CNPJ',categoria:'Categoria',
 municipio:'Cidade',uf:'UF',endereco:'Endereço',cep:'CEP',bairro:'Bairro',numero:'Número',complemento:'Complemento',
 telefone:'Telefone',whatsapp:'WhatsApp',site:'Site',instagram:'Instagram',facebook:'Facebook',link:'Outra rede',
 email:'E-mail',descricao:'Descrição',location:'Localização privada',
};
const days=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
for(const day of days) labels[day]=day;
const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const keys=new Map(Object.keys(labels).flatMap(k=>[[fold(k),k],[fold(labels[k]),k]]));
for(const [k,v] of Object.entries({fn:'nome',nomefantasia:'nome',razaosocial:'razao',aliases:'alias',
 nomealternativo:'alias',tel:'telefone',fone:'telefone',url:'site',cidade:'municipio',geo:'location',
 localizacao:'location',note:'descricao',outrarede:'link',xwhatsapp:'whatsapp'})) keys.set(k,v);

export function mapLink(v){
 return typeof v==='string' && v.length<=1500 && !/[\s<>\\\x00-\x1f\x7f]/.test(v)
  && /^https:\/\/(?:(?:share\.google|maps\.app\.goo\.gl|maps\.google\.com(?:\.br)?)\/|(?:www\.)?google\.com(?:\.br)?\/maps(?:\/|\?|$)|goo\.gl\/maps\/)/.test(v);
}
export function parseSuggestions(raw){
 const text=raw.trim();
 if(text.length>16000) throw Error();
 const result=Object.create(null);
 function add(key,value){
  const k=keys.get(fold(key).replace(/feira$/,''));
  if(!k) return;
  if(k==='alias'&&Array.isArray(value)&&value.every(v=>typeof v==='string')) value=value.join('\n');
  if(!['number','string'].includes(typeof value)) return;
  const v=String(value).trim();
  if(!v || mapLink(v) || /[<>\x00-\x08\x0b-\x1f]/.test(v)) return;
  if(result[k]&&result[k]!==v) throw Error();
  result[k]=v;
 }
 if(text.startsWith('{')){
  const data=JSON.parse(text);
  for(const [k,v] of Object.entries(data)){
   if(fold(k)==='horarios'&&v&&typeof v==='object'){
    for(const [day,h] of Object.entries(v)) if(days.some(d=>fold(d)===fold(day).replace(/feira$/,''))) add(day,h);
   } else add(k,v);
  }
 }else{
  const card=/^BEGIN:VCARD/im.test(text);
  if(card&&(text.match(/^BEGIN:VCARD/gim)?.length!==1||!/^END:VCARD/im.test(text))) throw Error();
  for(const line of (card?text.replace(/\r?\n[ \t]/g,''):text).split(/\r?\n/)){
   const m=card?line.match(/^([^:]+):\s*(.+)$/):line.match(/^([^:=]+)[:=]\s*(.+)$/);
   if(!m) continue;
   if(!card){ add(m[1],m[2]);continue; }
   const k=m[1].split(';')[0].split('.').pop().toUpperCase();
   if(k==='ADR'){
    const [,comp,street,city,state,zip]=m[2].split(';');
    for(const [field,val] of Object.entries({complemento:comp,endereco:street,municipio:city,uf:state,cep:zip})) add(field,val);
   } else if(['FN','TEL','URL','EMAIL','GEO','X-WHATSAPP'].includes(k))
    add(k,m[2].replace(/^(tel|geo):/i,''));
  }
 }
 return result;
}

export const Suggestions={
 components:{Hint},
 props:['form','local','origin','categories','locked'],
 emits:['dirty','apply'],
 data:()=>({text:'',source:'Informado pelo estabelecimento',selection:[],parsed:null,error:'',notice:''}),
 computed:{
  rows(){
   const data=this.parsed||this.local||{};
   return Object.keys(labels).filter(k=>data[k] && (Object.hasOwn(this.form,k)||this.form.horarios&&days.includes(k))).map(k=>{
    const choices=this.categories||[];
    const category=k==='categoria';
    const found=category?choices.filter(c=>fold(c.nome)===fold(data[k])):[];
    const current=category?choices.find(c=>c.id===this.form[k])?.nome:this.form[k]||this.form.horarios?.[k];
    return {k,title:labels[k],current,value:data[k],next:category?found[0]?.id:data[k],
      blocked:this.locked?.includes(k)||category&&found.length!==1};
   });
  },
 },
 methods:{
  reset(){this.parsed=null;this.error=this.notice='';this.selection=[];this.$emit('dirty',!!this.text);},
  compare(){
   this.reset();
   try{this.parsed=parseSuggestions(this.text);
    if(!this.rows.length)this.error='Nenhum campo deste formulário encontrado. Confira os rótulos e o destino indicado abaixo.';
   }catch{this.error='Confira o JSON ou cole um único cartão, com um valor por campo. Nenhum dado foi aplicado.';}
  },
  apply(){
   const chosen=this.rows.filter(r=>this.selection.includes(r.k)&&!r.blocked);
   if(!chosen.length||!confirm('Usar '+chosen.length+' sugestão(ões) de '+(this.parsed?this.source:this.origin)+' no formulário? Revise antes de salvar.'))return;
   this.$emit('apply',Object.fromEntries(chosen.map(r=>[r.k,r.next])));
   this.text='';this.reset();this.parsed={};this.notice='Sugestões aplicadas ao formulário. Confira e salve para registrar.';
  }
 },
 template:`<details class="box suggestions"><summary>Importar ou sugerir dados</summary>
 <Hint topic="suggestions"/><p>Confira a origem e marque apenas os campos desejados. Nada é salvo ou autorizado aqui.</p>
 <label>Fonte das sugestões<select v-model="source" @change="reset"><option>Informado pelo estabelecimento</option><option>Fonte com licença para reutilização</option></select></label>
 <label>Texto, JSON ou cartão vCard da empresa<textarea maxlength="16000" v-model="text" @input="text=$event.target.value;reset()" placeholder="Nome comercial: Padaria Aurora&#10;Telefone: (55) 3333-1234"></textarea></label>
 <small>Use um campo por linha. Não cole conteúdo do Maps, conversas ou contatos pessoais.</small>
 <button type="button" :disabled="!text.trim()" @click="compare">Comparar sugestões</button>
 <button type="button" class="light" v-if="text" @click="text='';reset()">Descartar texto</button>
 <p v-if="error" role="alert">{{error}}</p><p v-if="notice" role="status">{{notice}}</p>
 <p v-if="rows.length"><b>{{parsed?source:origin}}</b> · dados sem conferência</p>
 <div class="difference" v-for="r in rows" :key="r.k">
 <b>{{r.title}}</b> · {{r.current===r.value?'Igual':r.current?'Divergente':'Ausente'}}
 <p>Atual · {{r.current||'Sem informação'}}</p><p>Sugestão · {{r.value}}</p>
 <small v-if="r.blocked">Confira o vínculo ou escolha a categoria manualmente.</small>
 <label v-else-if="r.current!==r.value"><input type="checkbox" :value="r.k" v-model="selection" @change="$emit('dirty',!!text||selection.length>0)"> Usar {{r.title}}</label></div>
 <button type="button" v-if="rows.length" :disabled="!selection.length" @click="apply">Aplicar ao formulário</button>
 <details><summary>Onde importar cada informação?</summary><p>Etapa 2 para CNPJ, razão social e nomes alternativos. No perfil, use Editar para os dados principais. Abra Endereço, links e horários para bairro, redes e dias da semana, como Segunda: 08:00-12:00. Localização fica nas referências privadas. Cole novamente no formulário correspondente.</p></details>
 </details>`,
};
