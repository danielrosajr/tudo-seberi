import { Suggestions,mapLink } from './suggestions.js';
import { list, rpc, client } from './api.js';
import { Details } from './details.js';
import { Conflicts } from './conflicts.js';
import { Quick } from './quick.js';
import { Publication } from './publication.js';
import { Hint } from './hints.js';
import { evidence } from './matching.js';
import { canonical, problem, mask } from '../validation.js';
import { health } from './support.js';

const steps = [
  ['Identificar a unidade','Compare nome, município e origem para evitar trocar filiais. Use Registrar verificação para anotar o que conseguiu comprovar.'],
  ['Conferir CNPJ e razão social','Compare com a fonte da empresa. Sem CNPJ, prossiga sem inventar um número. Registre dúvidas na verificação manual.'],
  ['Comparar duplicidades','Confira os dois lados antes de decidir. Nomes parecidos podem ser lojas diferentes. Se faltar evidência, escolha Investigar.'],
  ['Confirmar contatos','Abra o histórico. Use + Contato comercial apenas com permissão. Se aguarda resposta, registre um compromisso para retornar.'],
  ['Revisar aprovação cadastral','Confira a identidade e os conflitos. Escolha Aprovar apenas se houver evidência. Isso permite criar a ficha privada.'],
  ['Criar ou localizar o perfil comercial','O perfil comercial contém as informações que poderão aparecer no site. Você pode preparar e editar essas informações sem publicar o estabelecimento.'],
  ['Preencher os dados do estabelecimento','Use Editar para nome, categoria, endereço, contatos e site. No perfil, confira horários e redes sociais. Adicione produtos e serviços confirmados.'],
  ['Revisar pendências','Escolha uma informação e indique a situação e a fonte. Uma ausência opcional não impede avançar. Confira a descrição antes da autorização.'],
  ['Registrar autorização','Confira os itens, a prova e os campos permitidos. Sem autorização, salve o progresso e pare. Um novo rascunho suspende a aprovação anterior.'],
  ['Conferir prévia e aprovação','Confira a prévia com a permissão vigente. Só então escolha Aprovar ficha. A decisão fica no histórico privado e pode ser revogada.'],
];
const examples=['Compare a filial do Centro com a da rodoviária.','Use a razão social do documento da empresa.','Mesmo nome e números diferentes podem indicar filiais.','Agende o retorno solicitado para amanhã.','Confira o documento da unidade antes de aprovar.','Use Padaria Aurora como nome comercial fictício.','Descreva a atividade, como fabricação de pães.','Sem site confirmado, registre Ainda não verificado.','Indique a referência privada do termo assinado.','Confira se a prévia mostra apenas campos autorizados.'];
function checkpoint(p){
 const approved=p.state==='aprovado', linked=approved&&!!p.ficha&&!p.archived;
 const ready=linked&&!p.conflict&&p.described;
 const done=[p.checked,p.identity_done,p.conflict===false,p.contact,approved,linked,ready,ready&&p.quality_done,ready&&p.authorized,ready&&p.authorized&&p.action==='aprovar'];
 const priority=p.state==='rejeitado'?1:p.conflict&&p.step>3?3:!approved&&p.step>5?5:!linked&&p.step>6?6:!ready&&p.step>8?7:!p.authorized&&p.step===10?9:p.step;
 const next=priority===p.step && done[priority-1] && priority<10 ? priority+1 : priority;
 return {...p,done,priority,action:p.state==='rejeitado'?'Consultar a decisão de rejeição':
   done[9]?'Aprovação vigente · consultar histórico':steps[next-1][0]};
}
const fields=['Nome fantasia','Nome comercial','Telefone','WhatsApp','Endereço','CEP','E-mail','Site','Instagram','Facebook','Horários','Descrição','Produtos','Serviços','Atendimento','Logotipo','Fotografias'];
const valid = id => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
export const Assistant = {
  components:{Suggestions,Details,Conflicts,Quick,Publication,Hint},
  props:['owner'],
  data(){
    const params=new URLSearchParams(location.hash.split('?')[1]);
    const step=Number(params.get('passo'));
    return {steps,fields,health,id:params.get('id'), n:steps[step-1]?step:1,
      examples,requested:steps[step-1]?step:null,progress:null,ongoing:[],unavailable:false,
      consult:{reference:'',location:''},importing:false,refImport:false,merges:[],drafts:[],chosen:null,reason:'', row:null, card:null, quality:null, conflicts:[],matches:[], meta:null,
      dialog:null, pair:null, review:null, edit:null, editorial:false, busy:false,error:'',notice:'', hash:location.hash};
  },
  computed:{
    pendingRef(){return this.progress&&(this.refImport||this.consult.reference!==this.progress.reference||this.consult.location!==this.progress.location);},
    canAdvance(){
      if(this.n>=10||this.row.situacao==='rejeitado'||this.progress&&this.progress.priority!==this.n)return false;
      if(this.n===3)return !this.row.conflito;
      if(this.n===5)return this.ready;
      if(this.n===6)return !!this.card&&this.card.situacao!=='arquivado';
      if(this.n===8)return !!this.card?.descricao?.trim();
      if(this.n===9&&this.progress)return this.progress.done[8];
      return true;
    },
    ready(){return this.row?.situacao==='aprovado'&&!this.row.conflito;},
    currentStatus(){
      const p=this.progress;
      if(!p)return 'Confira os dados antes de avançar.';
      if(p.done[this.n-1])return 'Requisito atendido pelos registros atuais.';
      return ['Verificação geral ainda sem confirmação.','Conferência manual. CNPJ opcional.','Confira se há conflitos em aberto.','Sem contato ativo. Confirme a permissão antes de registrar.','Aprovação cadastral pendente.','Falta um perfil ativo vinculado a uma unidade aprovada.','Confira vínculo, conflitos e descrição.','Revise as pendências abaixo. Campos opcionais podem ficar ausentes.','Falta autorização válida para esta revisão.','Aprovação editorial pendente.'][this.n-1];
    },
    invalid(){return this.edit && (problem('cnpj',this.edit.cnpj) ||
      (this.row.cnpj && !this.edit.cnpj ? 'Não remova o identificador.' : ''));},
    dirty(){return this.pendingRef || this.importing || this.edit || this.review || this.reason;},
  },
  mounted(){
    window.addEventListener('hashchange',this.guard,true);
    window.addEventListener('beforeunload',this.guard);
    if(valid(this.id)) this.load();
    else if(!this.id) this.resumeList();
  },
  beforeUnmount(){
    this.left=true;
    window.removeEventListener('hashchange',this.guard,true);
    window.removeEventListener('beforeunload',this.guard);
  },
  methods:{
    mask,mapLink,
    resumeList(){
      return this.run(async()=>{this.ongoing=(await this.track({})).map(checkpoint);});
    },
    async track(args){
      try{return await rpc('assistant_progress',args);}
      catch(e){
        if(!e.missingProgress)throw e;
        this.unavailable=true;
        return [];
      }
    },
    applyIdentity(values){
      if(values.alias)values.alias=[...new Set([...(this.edit.alias||'').split('\n'),...values.alias.split('\n')].filter(Boolean))].join('\n');
      Object.assign(this.edit,values);
    },
    async markReviewed(){
      if(!confirm('Guardar que você revisou esta etapa? Isso não confirma valores individuais nem autoriza publicação.'))return;
      await this.run(async()=>{
        const [p]=await this.track({target:this.id,position_no:this.n,consultation:{reviewed:this.progress.review_token,seen:this.progress.touched}});
        if(p)this.progress=checkpoint(p);
      });
    },
    async saveReference(){
      if(!confirm('Salvar esta referência privada apenas para sua conta? O link não será consultado.'))return;
      await this.run(async()=>{
        const [p]=await this.track({target:this.id,consultation:{...this.consult,seen:this.progress.touched}});
        if(p){this.progress=checkpoint(p);this.notice='Referência privada salva.';}
      });
    },
    guard(e){
      if(this.dialog || this.pair) return;
      if(e.type==='beforeunload'){
        if(this.busy || this.dirty || this.$refs.central?.busy || this.$refs.central?.dirty){e.preventDefault();e.returnValue='';}
      } else if(this.busy || this.$refs.central?.busy || ((this.dirty || this.$refs.central?.dirty) && !confirm('Sair e descartar esta edição sem salvar?'))){
        e.stopImmediatePropagation();
        history.replaceState(null,'',this.hash);
      }
    },
    url(n,id=this.id){return '#/admin/assistente?id='+id+'&passo='+n;},
    async run(action){
      if(this.busy) return;
      this.busy=true; this.error='';
      try {await action();} catch(e){this.error=e.issue?e.message:'Não foi possível conferir a etapa. Atualize os dados antes de repetir.';}
      finally{this.busy=false;}
    },
    async load(message=''){
      this.dialog=this.pair=this.review=this.edit=null;this.importing=this.refImport=false;
      this.editorial=false; this.notice=message;
      this.row=this.card=this.quality=this.meta=null;
      this.merges=[]; this.matches=[]; this.conflicts=[]; this.drafts=[]; this.chosen=null; this.reason='';
      await this.run(async()=>{
        const [state]=await this.track({target:this.id,position_no:this.requested});
        if(this.left)return;
        if(state){
          if(state.id!==this.id){
            this.busy=false;
            location.replace(this.url(state.step,state.id));return;
          }
          this.progress=checkpoint(state);
          this.requested=this.n=state.step;
          this.consult={reference:state.reference||'',location:state.location||''};
        }
        const r=(await list('fila',{id:this.id})).rows.find(x=>x.id===this.id);
        if(!r) throw Error();
        this.row=r;

        if(r.ficha && this.n>=3) this.card=(await list('fichas',{id:r.ficha})).rows.find(x=>x.id===r.ficha);
        if(this.n===8) this.quality=(await rpc('quality_page',{filters:{person:r.id}})).rows.find(x=>x.ticket===r.id);
        if(this.n===3) this.conflicts=(await list('conflitos',{ticket:r.id,situacao:'aberto',size:100})).rows;
        if([2,3,6].includes(this.n)){
          const {data,error}=await client.rpc('assistant_read',{person:r.id});
          if(error && error.code!=='PGRST202') throw Error();
          if(data?.contract==='cadastro-1') this.meta=data;
          if(this.meta?.merge_version && this.n===3) this.merges=await rpc('merge_history',{person:r.id});
          if(this.n===6 && this.meta && !r.ficha && !r.conflito)
            this.drafts=await rpc('assistant_read',{person:r.id,page_no:-1});
        }
      });
      if(this.n===3&&this.merges.some(m=>!m.undone&&m.main===this.id)&&!this.notice)
        this.notice='Mesclagem registrada. Confira os contatos na próxima etapa.';
      this.$refs.head?.focus();
    },
    scan(){
      this.matches=[]; this.notice='';
      this.run(async()=>{
        const a={...this.row,aliases:this.meta.aliases,...this.meta.manual,legal:this.meta.manual?.razao,
          razao:this.row.razao,comercial:this.card?.nome,endereco:this.card?.endereco};
        for(let i=1;!this.left;i++){
          const rows=await rpc('assistant_read',{person:this.id,page_no:i});
          for(const b of rows){
            const why=evidence(a,b);
            if(why) this.matches.push({...b,...why});
          }
          if(rows.length<250) break;
        }
        this.notice=this.matches.length+' sugestões. Confira também os conflitos já registrados.';
      });
    },
    async write(changes){
      await this.run(()=>rpc('assistant_write',{person:this.id,seen:this.row.versao,changes,contract:this.meta.contract}));
      if(!this.error) await this.load('Registro salvo. Confira o resultado antes de avançar.');
    },
    link(){
      const d=this.chosen;
      if(d && this.reason.length>=3 && confirm('Vincular '+this.row.nome+' a '+d.nome+' em '+d.municipio+'? A associação é permanente no painel. Não publica nem copia informações.'))
        this.write({listing:d.id,revision:d.revision,reason:this.reason});
    },
    correct(){
      const cnpj=canonical('cnpj',this.edit.cnpj);
      if(!this.importing && !this.invalid && confirm('Registrar correção privada de '+this.row.nome+'? CNPJ de '+(this.row.cnpj||'ausente')+' para '+(cnpj||'ausente')+'. Razão social e nome alternativo ficarão no histórico. O espelho de origem permanece intacto.'))
        this.write({...this.edit,cnpj});
    },
    merged(result){
      this.pair=null;
      if(result.main!==this.id) location.hash=this.url(this.n,result.main);
      else this.load(result.done==='undo'?'Conflito reaberto. Compare as duas unidades.':'Mesclagem concluída. Confira os contatos na próxima etapa.');
    },
    compare(b){
      if(confirm('Abrir conflito entre '+this.row.nome+' e '+b.nome+'? Isso pode retirar uma ficha do guia e bloquear aprovações até a decisão. Não une cadastros.'))
        this.write({other:b.ticket,revision:b.versao});
    },
    async save({status,source,new_value}){
      const {r,k}=this.review;
      if(!confirm(new_value?'Salvar a alteração no rascunho e registrar a avaliação?':'Registrar avaliação privada sem alterar a ficha?')) return;
      await this.run(()=>rpc(new_value?'quick_edit':'check_field',{new_value,person:r.ticket,field_name:k,decision:status,
        source_note:source,revision_seen:r.revision,version_seen:r.checks?.[k]?.version||null}));
      if(!this.error) await this.load('Avaliação registrada.');
    },
  },
  template:`<section class="content assistant">
  <h1 ref="head" tabindex="-1">Assistente de cadastro</h1>
  <div class="line"><a href="#/admin/fila">Escolher na fila</a><a v-if="id" href="#/admin/assistente">Continuar de onde parei</a></div>
  <p v-if="unavailable" role="alert">Retomada e referências privadas dependem da atualização 7.8 do banco. Guarde a etapa antes de sair.</p>
  <template v-if="!id"><h2>Continuar de onde parei</h2>
  <p>Para começar, escolha Cadastro guiado na fila. Salve cada formulário antes de sair.</p>
  <article v-for="p in ongoing" :key="p.id" class="box">
  <strong>{{p.nome}} · {{p.municipio}}</strong><p>Etapa {{p.step}} · {{steps[p.step-1][0]}}</p>
  <small>Última atividade · {{new Date(p.touched).toLocaleString('pt-BR')}}</small>
  <p>Próxima ação · {{p.action}}</p>
  <a :href="url(p.step,p.id)">Retomar cadastro</a> <a v-if="p.priority!==p.step" :href="url(p.priority,p.id)">Resolver pendência</a></article></template>
  <p v-if="id&&!row&&!busy&&!error">Não foi possível identificar a unidade. Volte à fila e escolha o estabelecimento.</p>

  <p role="alert" v-if="error">{{error}} <Correction :message="error"/> <button v-if="!dirty" @click="id?load():resumeList()">Atualizar dados</button></p>
  <p role="status">{{busy?'Consultando…':notice}}</p>
  <template v-if="row">
  <section class="box"><strong>{{row.nome}} · {{row.municipio}} / {{row.uf}}</strong>
  <p>Etapa {{n}} de {{steps.length}} · {{row.situacao}} · {{row.conflito?'Conflito aberto':'Sem conflito registrado'}}</p>
  <progress aria-label="Posição no roteiro" :value="n" :max="steps.length"></progress>
  <h2>{{steps[n-1][0]}}</h2><p>{{steps[n-1][1]}}</p>
  <p class="checkpoint">{{currentStatus}}</p><small>Exemplo · {{examples[n-1]}}</small>
  <p v-if="progress" class="progress-summary">Cadastro · {{row.situacao}} · {{progress.contact?'Contato registrado':'Sem contato ativo'}} · {{progress.ficha?'Perfil vinculado':'Sem perfil'}} · {{progress.authorized?'Autorização vigente':'Sem autorização vigente'}}</p>
  <p v-if="n<10">Depois · {{steps[n][0]}}</p>
  <a v-if="progress&&progress.priority!==n" :href="url(progress.priority)">Resolver antes · {{progress.action}}</a>
  <details v-if="progress"><summary>Etapa salva · consultar andamento</summary>
  <p v-for="(s,i) in steps"><a :href="url(i+1)">{{i+1}} · {{s[0]}}</a> · {{progress.visited.includes(i+1)?'Visitada':'Não visitada'}} · {{progress.done[i]?'Requisito atendido':[1,7].includes(i)?'Conferência manual':'Pendente'}}</p></details>
  <details v-if="progress" class="box"><summary>Referências privadas de consulta</summary>
  <Hint topic="reference"/><label>Link do Google Maps<input name="reference" type="url" maxlength="1500" v-model.trim="consult.reference" placeholder="https://share.google/exemplo"></label>
  <small v-if="consult.reference&&!mapLink(consult.reference)">Confira o endereço HTTPS original do Google Maps.</small>
  <a v-if="mapLink(progress.reference)" :href="progress.reference" target="_blank" rel="noopener noreferrer">Abrir referência original ↗</a>
  <label>Localização privada informada pela empresa<input v-model.trim="consult.location" maxlength="200" placeholder="Entrada pela estrada municipal"></label>
  <Suggestions :form="{location:consult.location}" @dirty="refImport=$event" @apply="consult.location=$event.location"/>
  <button :disabled="busy||!pendingRef||refImport||!!consult.reference&&!mapLink(consult.reference)" @click="saveReference">Salvar referência privada</button>
  <button class="light" v-if="pendingRef&&!refImport" @click="consult={reference:progress.reference,location:progress.location}">Descartar edição</button></details>
  <p v-if="progress?.archived">Perfil arquivado. Confira o histórico antes de restaurar em Estabelecimentos.</p>
  <p role="status" v-if="pendingRef">Salve ou descarte a referência antes de continuar.</p>
  <fieldset :disabled="busy||!!pendingRef">
  <p v-if="row.situacao==='rejeitado'">Candidato rejeitado. Confira o histórico antes de qualquer recuperação.</p>
  <template v-if="n===1 || n===2">
  <p class="source-label">Dado de origem · {{row.fonte||'Não informada'}} · {{row.razao||'Sem razão social'}} · {{row.unidade}}</p>
  <p>CNPJ atual · {{mask('cnpj',row.cnpj||'')||'Não informado'}} · {{row.acompanhamento?.etapa||'Sem verificação manual'}}</p>
  <p>Registro interno · não aparece no site. Registre o que conferiu e a fonte para consultas futuras. O painel guarda a autoria e a data. A verificação geral não confirma cada telefone, endereço ou CNPJ.</p>
  <button v-if="!edit" @click="dialog='fila'">Registrar conferência interna</button>
  <template v-if="n===2&&meta">
  <h3>Correções manuais privadas</h3><Hint topic="identity"/>
  <p>CNPJ de origem · {{meta.original||'Ausente'}}. Razão social revisada · {{meta.manual?.razao||'Sem correção'}}. Nome alternativo · {{meta.aliases?.join(' · ')||meta.manual?.alias||'Ausente'}}</p>
  <details><summary>Últimas correções</summary><p v-for="h in meta.history">{{new Date(h.happened_at).toLocaleString('pt-BR')}} · {{h.cnpj}} · {{h.changes.razao}} · {{h.changes.alias}} · {{h.changes.source}} · {{h.changes.reason}}</p></details>
  <button v-if="!edit&&row.situacao!=='rejeitado'" @click="edit={cnpj:row.cnpj||'',razao:meta.manual?.razao||'',alias:meta.aliases?.join('\\n')||meta.manual?.alias||'',source:'',reason:''}">Revisar dados cadastrais</button>
  <form v-if="edit" @submit.prevent="correct">
  <Suggestions :form="edit" :locked="row.situacao!=='pendente'||row.conflito?['cnpj']:[]" :local="{razao:row.razao,cnpj:meta.original}" origin="Origem cadastral privada" @apply="applyIdentity" @dirty="importing=$event"/>
  <label>CNPJ opcional<input name="cnpj" :aria-invalid="!!invalid" :readonly="row.situacao!=='pendente'||row.conflito" maxlength="18" v-model.trim="edit.cnpj" placeholder="00.000.000/0000-00"></label>
  <p v-if="invalid" role="alert">CNPJ · {{invalid}} Nada foi salvo. <button type="button" @click="$el.querySelector('[name=cnpj]').focus()">Corrigir CNPJ</button></p>
  <label>Razão social revisada<input maxlength="200" v-model.trim="edit.razao" placeholder="Padaria Aurora Ltda."></label>
  <label v-if="meta.merge_version">Nome alternativo · um por linha<textarea name="alias" maxlength="1212" v-model.trim="edit.alias" placeholder="Pães Aurora"></textarea></label>
  <label v-else>Nome alternativo<input name="alias" maxlength="150" v-model.trim="edit.alias" placeholder="Pães Aurora"></label>
  <Hint topic="aliases"/>
  <label>Fonte obrigatória<input name="source" required minlength="3" maxlength="300" v-model.trim="edit.source" placeholder="Documento conferido na visita"></label>
  <label>Justificativa obrigatória<input name="reason" required minlength="3" maxlength="300" v-model.trim="edit.reason" placeholder="Nome anterior desatualizado"></label>
  <button :disabled="importing||!!invalid||edit.reason.length<3||edit.source.length<3">Conferir correção</button>
  <button type="button" @click="edit=null;importing=false">Cancelar</button></form></template></template>
  <template v-if="n===3">
  <section v-for="m in merges" class="box">
  <h3>{{m.undone?'Mesclagem desfeita':'Mesclagem registrada'}} · {{m.name}}</h3>
  <p>{{m.source}} · {{m.reason}} · {{new Date(m.created).toLocaleString('pt-BR')}}</p>
  <button v-if="!m.undone" @click="pair={id:m.pair}">Revisar mesclagem</button>
  <a v-if="!m.undone&&m.main!==id" :href="url(3,m.main)">Continuar no principal</a></section>
  <button v-for="c in conflicts" @click="pair=c">Comparar {{c.nome}} × {{c.anterior}} · {{c.causa}}</button>
  <button v-if="meta&&row.situacao!=='rejeitado'" @click="scan">Procurar nomes semelhantes</button>
  <p v-if="matches.length">Mesmo município e base. Confiança indica semelhança, nunca identidade comprovada.</p>
  <article v-for="b in matches" class="box"><b>{{b.nome}} · {{b.cnpj||'Sem CNPJ'}}</b>
  <p>Confiança {{b.level}} · {{b.reasons.join(' · ')}}</p><button @click="compare(b)">Abrir conflito para revisão</button></article></template>
  <small v-if="[2,3].includes(n)&&!meta&&!busy">Correção estruturada e busca ampliada dependem da atualização do banco. A verificação manual e os conflitos existentes continuam disponíveis.</small>
  <button v-if="n===4" @click="dialog='fila'">Abrir histórico comercial</button>
  <button v-if="n===5" @click="dialog='fila'">Conferir decisão cadastral</button>
  <template v-if="n>=6">
  <p v-if="!card">{{ready?'Sem perfil vinculado. Confira os perfis existentes na etapa 6.':'Confira os conflitos e a aprovação antes de criar o perfil.'}}</p>
  <p v-else>Ficha · {{card.nome}} · {{card.situacao}} · {{card.descricao?'Descrição preenchida':'Falta descrição'}}</p>
  <p v-if="n===6&&!meta&&!card&&!busy">O vínculo com um rascunho existente requer a atualização do banco.</p>
  <template v-if="n===6&&!card&&drafts.length">
  <h3>Rascunhos livres no município</h3><Hint topic="linkDraft"/>
  <label>Escolher ficha existente<select v-model="chosen" @change="reason=''"><option :value="null">Nenhuma</option>
  <option v-for="d in drafts" :value="d">{{d.nome}} · {{d.categoria}} · {{d.endereco||'Sem endereço'}} · {{d.id}}</option></select></label>
  <template v-if="chosen"><p>{{row.nome}} → {{chosen.nome}} · {{chosen.municipio}} / {{chosen.uf}} · {{chosen.endereco}}</p>
  <label>Justificativa do vínculo<input maxlength="300" v-model.trim="reason" placeholder="Unidade e endereço confirmados na visita"></label>
  <button :disabled="reason.length<3" @click="link">Conferir vínculo</button></template></template>
  <button v-if="n===6&&!row.ficha&&!chosen&&ready" @click="dialog='fila'">Criar perfil comercial</button>
  <button v-if="card&&n<=8&&!review" @click="dialog='fichas'">Abrir ficha comercial</button></template>
  <p v-if="n===8&&!quality&&!busy">Sem avaliação na fila de qualidade. Confira a base, a situação e os vínculos.</p>
  <template v-if="n===8&&quality">
  <Quick v-if="review" :review="review" :busy="busy" @save="save" @cancel="review=null;if($event)dialog=card?'fichas':'fila'"/>
  <template v-else><p>Próxima ação sugerida · {{quality.next_action}}</p>
  <button class="light" v-for="k in fields.filter(f=>quality.pending.includes(f))"  @click="review={r:quality,k}">{{k}} · {{quality.checks?.[k]?.status|| (quality.pending.includes(k)?'Conferir':'Revisar')}}</button>
  <details><summary>Outros campos e avaliações anteriores</summary>
  <button class="light" v-for="k in fields.filter(f=>!quality.pending.includes(f))" @click="review={r:quality,k}">{{k}} · {{quality.checks?.[k]?.status||'Revisar'}}</button></details></template></template>
  <p v-if="n>=9&&!health.editorial">Central indisponível. Confira a versão do painel antes de continuar.</p>
  <button v-if="n>=9&&card&&health.editorial&&!editorial" @click="editorial=true">Abrir revisão editorial</button>
  <button class="light" v-if="progress?.review_token&&!dirty&&!progress.done[n-1]&&(n===2||n===8&&ready&&progress.described&&quality)" @click="markReviewed">Marcar etapa como revisada</button>
  </fieldset>
  <Publication v-if="editorial" ref="central" :target="card.id" :phase="n" @return="load($event)"/>
  <div v-if="!edit&&!review&&!editorial&&!busy&&!chosen" class="line">
  <a v-if="n>1" :href="url(n-1)">Voltar uma etapa</a>
  <a v-if="canAdvance" :href="url(n+1)">Avançar · {{steps[n][0]}}</a>
  <a v-else href="#/admin/fila">Voltar à fila</a></div></section>
  <Details v-if="dialog" :direct="n===6&&dialog==='fila'" :row="dialog==='fila'?row:card" :section="dialog" :admin="true" :guided="n" @close="load()" @refresh="load($event)" @linked="dialog='fichas'"/>
  <Conflicts :guided="true" @merged="merged" v-if="pair" :row="pair" :position="Math.max(1,conflicts.indexOf(pair)+1)" :total="Math.max(1,conflicts.length)" @done="load('Decisão registrada.')" @close="load()"/>
  </template></section>`,
};
