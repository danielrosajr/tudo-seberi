import { rpc } from './api.js';
import { Hint } from './hints.js';

const titles = {
 cnpj:'CNPJ da unidade',nome:'Nome comercial',aliases:'Nomes alternativos',razao:'Razão social revisada ou oficial',
 categoria:'Categoria',endereco:'Endereço',telefone:'Telefone',whatsapp:'WhatsApp',site:'Site',
 instagram:'Instagram',facebook:'Facebook',descricao:'Descrição',produtos:'Produtos',servicos:'Serviços',
 imagens:'Conjunto de imagens',verificacao:'Verificação geral',contato:'Contatos internos',
 interacao:'Interações',agenda:'Compromissos',pedido:'Solicitações',
};
const notices = {
 city:'As bases ou localidades são diferentes. Confira a origem e o município de cada unidade.',
 owner:'Escolha como principal o registro que já possui o CNPJ. O número não pode ser transferido.',
 branches:'CNPJs diferentes podem indicar filiais. Não una os cadastros. Investigue a identidade ou marque São distintos.',
 rejected:'Há um registro rejeitado. Consulte a decisão e o histórico antes de reconsiderar.',
 archive:'Há uma ficha arquivada. Confira o motivo e a situação em Estabelecimentos.',
 published:'Existe ficha publicada. Confira as consequências e despublique antes de mesclar.',
 draft:'O secundário possui ficha. Mantenha o titular dessa ficha ou prepare primeiro o rascunho do principal, se comprovado.',
 chain:'Já existe uma correspondência ativa. Confira o par anterior e a possibilidade de reversão antes de continuar.',
 other:'Há outro conflito aberto. Compare as demais unidades e resolva os outros pares primeiro.',
 changed:'Os dados mudaram após a mesclagem. A reversão foi bloqueada para preservar o trabalho posterior. Consulte o histórico e revise individualmente.',
};
const historyFields=['contato','interacao','agenda','pedido','verificacao'];
const absent=v=>v==null || v==='' || v===0 || (typeof v==='object' && !Object.keys(v).length);
export const Merge = {
 components:{Hint},props:['pair','resolved'],emits:['return','busy','cancel'],
 data:()=>({titles,notices,historyFields,data:null,busy:false,error:'',main:'',picks:[],reason:'',preview:null,confirmed:false}),
 computed:{
  sides(){return [this.data.a,this.data.b];},
  other(){return this.sides.find(s=>s.id!==this.main);},
  kept(){return this.sides.find(s=>s.id===this.main);},
  blocked(){return this.preview?.blocked;},
 },
 mounted(){this.send('read');},
 methods:{
  state(k){
    const [a,b]=this.sides.map(x=>x.values[k]);
    if(absent(a)||absent(b)) return 'Ausente em '+(absent(a)&&absent(b)?'ambos':absent(a)?'A':'B');
    return JSON.stringify(a)===JSON.stringify(b)?'Iguais':'Divergentes';
  },
  absent,
  show(value){
    if(absent(value)) return 'Sem informação';
    if(Array.isArray(value)) return value.join(' · ');
    if(typeof value==='object') return Object.entries(value).map(([k,v])=>k+' · '+v).join(' / ');
    return value;
  },
  async send(mode,apply=false){
    if(this.busy || (apply && (!this.confirmed||!this.preview||this.blocked))) return;
    this.busy=true;this.$emit('busy',true);this.error='';
    try{
      const result=await rpc('merge_pair',{pair_id:this.pair,principal:this.main||null,picks:this.picks,
        note_text:this.reason,mode,version_name:'merge-1',confirmation:apply?this.preview.token:null});
      if(mode==='read'){
        if(this.resolved&&!result.active){
          this.error='Esta decisão foi registrada pela comparação simples. Volte à comparação para revisar a decisão original.';
          return;
        }
        this.data=result;this.main=result.main||'';
      } else if(apply) this.$emit('return',result);
      else {
        if(JSON.stringify(result.snapshot.main)!==JSON.stringify(this.kept) ||
           JSON.stringify(result.snapshot.secondary)!==JSON.stringify(this.other)){
          this.error='Os dados mudaram desde a comparação. Volte e abra novamente a central para conferir os valores atuais. Nenhuma alteração salva.';
          return;
        }
        this.preview=result;this.confirmed=false;
        await this.$nextTick();this.$refs.summary?.focus();
      }
    }catch(e){this.error=e.issue?.report?.servico==='PGRST202'?'Central indisponível. O banco precisa da atualização 7.7. Nenhuma decisão foi salva.':e.message;this.preview=null;}
    finally{this.busy=false;this.$emit('busy',false);}
  },
 },
 template:`<section class="merge box">
 <h2>Central de mesclagem</h2>
 <p>Registro interno · não aparece no site. Compare as fontes e confirme a unidade antes de escolher o principal. Para filiais ou dúvida, volte à comparação.</p>
 <Hint topic="merge"/>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/></p><p v-if="busy" role="status">Conferindo vínculos…</p>
 <fieldset :disabled="busy"><button class="light" @click="$emit('cancel')">Voltar à comparação</button>
 <template v-if="data">
 <template v-if="data.active">
 <h3>Revisar mesclagem</h3><p>Principal · {{kept.name}} · {{new Date(data.at).toLocaleString('pt-BR')}} · {{data.reason}}</p>
 <p>Campos selecionados · {{data.selected.picks.map(k=>titles[k]).join(', ')||'Mantidos os do principal'}}</p>
 <details><summary>Valores anteriores por origem</summary>
 <div v-for="(label,k) in titles"><b>{{label}}</b><div v-for="s in [data.original.main,data.original.secondary]">{{s.name}} · {{show(s.values[k])}}</div></div></details>
 <p>Desfazer restaura os vínculos e reabre o conflito. Fichas ficam fora do catálogo. Não recupera permissões de publicação.</p></template>
 <template v-else>
 <section class="pair"><article v-for="(s,i) in sides" class="box">
 <b>{{i?'B':'A'}} · {{s.name}}</b><p>{{s.source}} · {{s.city}} / {{s.uf}} · {{s.state}}</p>
 <p>Razão social de origem · {{s.official||'Ausente'}}<br>Fantasia oficial · {{s.fantasy||'Ausente'}}</p>
 <p>Ficha · {{s.listing||'Sem ficha'}} · {{s.followup?'Com acompanhamento':'Sem acompanhamento'}}</p>
 <label><input type="radio" name="principal" :value="s.id" v-model="main" :disabled="!!preview" @change="picks=[]"> Manter {{i?'B':'A'}} como principal</label>
 </article></section>
 <p>Informação comercial · poderá aparecer após aprovação. Os valores abaixo não comprovam verificação. Sem seleção prevalece o principal. Ofertas e nomes alternativos são adicionados. Imagens trocam de ficha como conjunto.</p>
 <p>Todo histórico é preservado. Contatos, interações e agenda passam ao principal com autoria e datas. Solicitações continuam na ficha de origem. Marque os históricos que deseja destacar como referência privada.</p>
 <p v-if="main&&kept.listing&&!other.listing">Sem ficha secundária, a categoria de origem fica apenas como referência.</p>
 <div v-for="(label,k) in titles" class="difference">
 <b>{{label}} · {{state(k)}}</b>
 <div class="pair"><div v-for="(s,i) in sides">{{i?'B':'A'}} · {{show(s.values[k])}}
 <details v-if="['agenda','interacao','pedido','contato'].includes(k)&&s.values[k]"><summary>Consultar registros</summary>
 <p v-for="w in s.work.filter(w=>w.kind===k)">{{new Date(w.at_time).toLocaleString('pt-BR')}} · Autor · {{w.autor||'Sem registro'}} · Responsável · {{w.owner_id}} · {{w.data.resumo}}</p></details></div></div>
 <label v-if="main&&k!=='cnpj'&&!absent(other.values[k])"><input type="checkbox" v-model="picks" :value="k" :disabled="!!preview">
 {{historyFields.includes(k)?'Destacar como referência':'Aproveitar'}} · {{label}} de {{other.name}}</label>
 </div>
 </template>
 <label>Justificativa e evidência da unidade<textarea name="reason" minlength="12" maxlength="500" v-model.trim="reason" :readonly="!!preview" placeholder="Ex.: endereço e unidade conferidos em visita"></textarea></label>
 <small>Obrigatória · 12 a 500 caracteres. Não cole conversas ou documentos.</small>
 <button v-if="!preview" :disabled="!main||reason.length<12" @click="send(data.active?'undo':'merge')">{{data.active?'Prévia da reversão':'Prévia da mesclagem'}}</button>
 <section v-else class="box"><h3 tabindex="-1" ref="summary">Prévia · {{data.active?'desfazer':'mesclar'}}</h3>
 <p v-if="blocked" role="alert">{{notices[blocked]}}</p>
 <template v-else><p>Principal · {{kept.name}}. Secundário · {{other.name}}.</p>
 <template v-if="!data.active">
 <p>O secundário será rejeitado como duplicado. Sua ficha, se houver, será arquivada. Os originais ficam no histórico. O principal mantém seu CNPJ e seu identificador.</p>
 <p v-for="(v,k) in preview.chosen">{{titles[k]}} · {{show(v)}}</p>
 <p v-if="!kept.listing">Sem ficha principal, os dados comerciais escolhidos ficam como referências para preencher o futuro rascunho.</p>
 <p>Revise a ficha e obtenha nova autorização. A reversão só estará disponível enquanto os dados não mudarem.</p></template>
 <label><input type="checkbox" v-model="confirmed"> Conferi a unidade, os vínculos e as consequências desta decisão.</label>
 <button :disabled="!confirmed" @click="send(data.active?'undo':'merge',true)">{{data.active?'Confirmar reversão':'Confirmar mesclagem'}}</button></template>
 <button class="light" @click="preview=null;confirmed=false">Revisar escolhas</button></section>
 </template></fieldset></section>`,
};
