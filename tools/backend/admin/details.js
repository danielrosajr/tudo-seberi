import { Suggestions } from './suggestions.js';
import { Guide } from './guide.js';
import { health } from './support.js';
import { Profile } from './profile.js';
import { Work } from './work.js';
import { Registry } from './registry.js';
import { normalize } from '../src/data/model.js';
import { Field } from './field.js';
import { Offers } from './offers.js';
import { mask, canonical, problem } from '../validation.js';
import { list, rpc } from './api.js';
const fields = {
  nome: 'Nome comercial',
  municipio: 'Cidade',
  uf: 'UF',
  cep: 'CEP',
  endereco: 'Endereço comercial',
  telefone: 'Telefone comercial',
  whatsapp: 'WhatsApp comercial',
  site: 'Site (https://)',
  descricao: 'Descrição',
  palavras_chave: 'Palavras-chave',
};
export const Details = {
  components: { Suggestions, Guide, Profile, Work, Field, Offers, Registry },
  props: ['direct','row', 'section', 'admin', 'guided', 'previous', 'next'],
  emits: ['close', 'refresh', 'step', 'linked'],
  data: () => ({
    health,
    initial: '',
    changed: false,
    offerDirty: false,
    cities: [],
    filter: '',
    importing:false,preview:null,distinct:false,loading: false,
    rejection: '',
    profileDirty: false,
    workDirty: false,
    edit: false,
    form: {},
    fields,
    categories: [],
    reason: '',
    task: '',
    error: '',
    busy: false,
    authorized: false,
  }),
  computed: {
    dirty() {
      return (
        this.importing || this.offerDirty ||
        this.profileDirty ||
        this.workDirty ||
        this.reason !== '' ||
        (this.edit && this.initial !== JSON.stringify(this.form))
      );
    },
    issue() {
      if (!this.edit) return '';
      if (this.section === 'categorias') return problem('nome', this.form.nome, true) || this.categoryError;
      for (const key of Object.keys(fields)) {
        if (problem(key, this.form[key], ['nome', 'uf', 'municipio'].includes(key))) return fields[key];
      }
      return this.categoryError;
    },
    localData(){
      if(!this.form.origem||/maps|google|mapas/i.test(this.row.fonte||''))return null;
      const r=this.row;
      return {nome:r.fantasia||(!r.razao?r.nome:''),municipio:r.municipio,uf:r.uf,categoria:r.categoria,endereco:r.endereco,cep:r.cep};
    },
    categoryError() {
      if (this.section === 'categorias')
        return this.form.nome?.includes('|') ? 'Remova a barra vertical.' : '';
      return this.categories.some((c) => c.id === this.form.categoria)
        ? ''
        : 'Selecione uma categoria válida.';
    },
    options() {
      return this.categories
        .filter((c) => c.id === this.form.categoria || normalize(c.nome).includes(normalize(this.filter)))
        .map((c) => ({ ...c, nome: c.superior ? c.superior + ' / ' + c.nome : c.nome }));
    },
    blocked() {
      return (
        this.busy ||
        this.importing || this.loading ||
        !!this.issue ||
        (this.task === 'rejeitado' && !this.rejection) ||
        (this.task === 'publicar' && !this.authorized) ||
        (this.task === 'recuperar' && this.reason.trim().length < 3) ||
        (this.task === 'nota' && !!problem('nota', this.reason))
      );
    },
  },
  beforeUnmount() {
    window.removeEventListener('beforeunload', this.unload);
    window.removeEventListener('hashchange', this.guard, true);
  },
  async mounted() {
    this.hash = location.hash;
    window.addEventListener('beforeunload', this.unload);
    window.addEventListener('hashchange', this.guard, true);
    this.$refs.dialog.showModal();
    if(this.direct) await this.start(this.row.origem);
    if (this.guided===4 && this.$refs.history) {
      this.$refs.history.open=true;
      this.$refs.history.scrollIntoView();
    }
    const section = new URLSearchParams(location.hash.split('?')[1]).get('secao');
    if (this.section === 'fichas' && ['ofertas', 'perfil', 'imagens'].includes(section)) {
      const target = this.$refs[section === 'imagens' ? 'perfil' : section]?.$el;
      if (target) {
        if (section !== 'ofertas') target.open = true;
        target.scrollIntoView();
      }
    }
    if (!this.row.id) this.start(this.row.origem);
  },
  methods: {
    mask,
    unload(e) {
      if (this.dirty || this.busy) {
        e.preventDefault();
        e.returnValue = true;
      }
    },
    guard(e) {
      if (this.busy || (this.dirty && !confirm('Descartar alterações?'))) {
        e.stopImmediatePropagation();
        history.replaceState(null, '', this.hash);
      }
    },
    close() {
      if (!this.busy && (!this.dirty || confirm('Descartar alterações?')))
        this.$emit(
          this.changed ? 'refresh' : 'close',
          this.changed ? 'Perfil atualizado. Ficha em rascunho.' : '',
        );
    },
    entry(){
      return Object.fromEntries(Object.entries(this.form).map(([k,v])=>[k,canonical(k,v)]));
    },
    profile(confirmation=null){
      return rpc('assistant_profile',{target:this.row.id,seen:this.row.versao,entry:this.entry(),confirmation});
    },
    async check() {
      if (this.blocked) {
        this.$refs.dialog
          .querySelector(
            'input[aria-invalid=true],select[aria-invalid=true],textarea[aria-invalid=true],input:invalid,select:invalid,textarea:invalid',
          )
          ?.focus();
        return;
      }
      if(this.form.origem){
        this.busy=true;this.error='';this.distinct=false;
        try{this.preview=await this.profile();}
        catch(e){
          if(!e.missingProgress){this.error=e.message;return;}
          this.preview=null;
        }finally{this.busy=false;}
      }
      this.task = this.section === 'categorias' ? 'categoria' : 'salvar';
    },
    label(k) {
      return (
        fields[k] ||
        {
          razao: 'Razão social',
          unidade: 'Tipo de unidade',
          cnae: 'CNAE principal',
          secundarios: 'CNAEs secundários',
          fonte: 'Origem dos dados',
          fantasia: 'Nome fantasia',
          criterio: 'Critério da categoria',
          pendencias: 'Pendências',
          situacao: 'Situação da revisão',
          superior: 'Categoria superior',
          parent_id: 'Código da categoria superior',
          base: 'Grupo de registros',
          ficha: 'Ficha comercial',
          fase: 'Situação comercial',
          id: 'Identificador do registro',
          cnpj: 'CNPJ',

          origem: 'ID da origem',
          lote: 'Lote',
          category_id: 'Código da categoria',
          cnpj_anterior: 'CNPJ anterior',
          cidade_anterior: 'Cidade anterior',
          referencia: 'Referência',
          depois: 'Depois',
        }[k] ||
        k.charAt(0).toUpperCase() + k.slice(1)
      );
    },
    async start(source) {
      this.error = '';
      this.edit = true;
      this.form = Object.fromEntries(
        Object.keys(fields).map((k) => [k, this.row.id && !source ? mask(k, this.row[k] || '') : '']),
      );
      if (this.row.id && !source) this.form.id = this.row.id;
      if (source) this.form.origem = source;
      this.form.categoria = this.row.category_id || '';
      if (this.section === 'categorias') this.form.parent_id = this.row.parent_id || '';
      this.initial = JSON.stringify(this.form);
      this.loading = true;
      try {
        for (const section of this.section === 'categorias' ? ['categorias'] : ['categorias', 'cidades']) {
          let page = 1;
          const data = [];
          while (true) {
            const { rows, total } = await list(section, { size: 100 }, page++);
            data.push(...rows);
            if (!rows.length || data.length >= total) break;
          }
          this[section === 'categorias' ? 'categories' : 'cities'] = data;
        }
      } catch (e) {
        this.error = e.message;
      } finally {
        this.loading = false;
      }
    },
    async submit() {
      if (this.blocked) return;
      this.busy = true;
      this.error = '';
      try {
        const op = this.task;
        if(op==='salvar'&&this.preview){
          if(this.preview.matches.length&&!this.distinct)return;
          await this.profile(this.preview.token);
        } else if (['aprovado', 'rejeitado'].includes(op)) {
          await rpc('decide_candidate', {
            candidate_id: this.row.origem,
            decision: op,
            justification:
              op === 'rejeitado' ? [this.rejection, this.reason].filter(Boolean).join(' · ') : this.reason,
          });
        } else {
          const entry =
            op === 'salvar'
              ? this.entry()
              : op === 'categoria'
                ? { id: this.row.id, nome: canonical('nome', this.form.nome), parent_id: this.form.parent_id }
                : op === 'nota'
                  ? { id: this.row.id, versao: this.row.versao, nota: this.reason }
                  : {
                      id: this.row.id,
                      versao: this.row.versao,
                      motivo: this.reason,
                      resultado: op,
                      autorizado: this.authorized,
                    };
          await rpc('panel_write', {
            operation: op,
            entry,
          });
        }
        this.$emit('refresh', op === 'salvar' ? 'Ficha salva como rascunho.' : 'Alteração registrada.');
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<dialog ref="dialog" @cancel.prevent="close()" aria-label="Detalhes">
 <div class="line"><h2>{{task?'Confirmar ação':edit?'Dados comerciais':'Detalhes'}}</h2><button class="light" :disabled="busy" @click="close()">Fechar</button></div>
 <Guide compact="yes" :page="section"/>
 <p role="status" v-if="busy||loading">Aguarde…</p>
 <p v-if="error"  role="alert">{{error}} <Correction :message="error"/></p>
 <form v-if="task" @submit.prevent="submit">
 <p>{{task}} · {{form.nome||row.nome}}</p>
 <p v-if="task==='aprovado'">Este candidato passa a aprovado. A ficha comercial ainda precisa ser criada e autorizada. Confira o nome e os conflitos. A reversão por relatório vale apenas para aprovações de triagem em lote e depende da ausência de vínculos.</p>
 <p v-if="task==='recuperar'">O candidato volta a pendente para uma nova análise. Explique o engano, por exemplo unidade ainda em funcionamento. A decisão anterior fica no histórico.</p>
 <p v-if="task==='publicar'">Esta ficha poderá aparecer no guia dinâmico. Confira contatos, ofertas e imagens antes de confirmar. Para ocultar, use Despublicar. A distribuição estática é separada.</p>
 <p v-if="task==='despublicar'||task==='arquivar'">A ficha sai do guia dinâmico. {{task==='arquivar'?'Restaurar permite editar novamente, sem publicar.':'Para voltar, confira a autorização e publique de novo.'}} Confira a retirada na distribuição estática separadamente.</p>
 <p v-if="task==='restaurar'">A ficha arquivada volta para edição e continua fora do guia até uma nova publicação.</p>
 <p v-if="task==='categoria'">Confira o nome e o grupo superior. Alterar uma categoria compartilhada pode mudar como várias empresas aparecem no guia.</p>
 <section v-if="task==='salvar'&&form.origem">
 <b>Vincular {{form.nome}} a {{row.nome}} · {{form.municipio}} / {{form.uf}}</b>
 <p>Confirme a unidade. O vínculo é permanente no painel. O perfil ficará em rascunho.</p>
 <p v-if="!preview" role="alert">Banco anterior à 7.8. A pesquisa automática de coincidências está indisponível. Volte e confira manualmente os perfis da unidade antes de confirmar.</p>
 <template v-if="preview?.matches.length"><p role="alert">Há perfis semelhantes neste município. Se for a mesma unidade, feche e procure o perfil existente na etapa 6.</p>
 <p v-for="d in preview.matches">{{d.nome}} · {{d.endereco||'Sem endereço'}} · {{d.available?'Disponível para vínculo':d.archived?'Arquivado':'Verificar vínculo'}}</p>
 <label><input type="checkbox" required v-model="distinct"> Conferi que são unidades diferentes.</label></template></section>
 <p v-else-if="task==='salvar'">A edição retira a ficha do catálogo até nova publicação.</p>
 <p v-if="task==='mesmo'">A correspondência fica registrada sem juntar fichas. Rejeite o candidato redundante.</p>
 <template v-if="task==='rejeitado'"><label>Motivo da rejeição<select required v-model="rejection"><option value="">Selecione</option><option v-for="r in ['Estabelecimento encerrado','Fora da região atendida','Atividade não pertinente ao guia','Cadastro incorreto','Registro de teste','Outro motivo']">{{r}}</option></select></label>
 <p>Para rejeitar como duplicado, escolha o principal em Duplicidades. Rejeitar conserva o histórico.</p>
 <label>Complemento opcional<textarea maxlength="850" v-model.trim="reason" placeholder="Ex.: Solicitação registrada pela loja"></textarea></label></template>
 <label v-if="task==='recuperar'">Justificativa para recuperar<textarea required minlength="3" maxlength="1000" v-model.trim="reason" placeholder="Ex.: Solicitação registrada pela loja"></textarea></label>
 <Field v-if="task==='nota'" name="nota" label="Nota interna" v-model="reason"/>
 <label v-if="task==='publicar'" ><input type="checkbox" required v-model="authorized"> Revisei os campos e confirmo a autorização para divulgação comercial.</label>
 <div class="actions"><button :disabled="blocked">Confirmar</button><button class="light" type="button" @click="task='';error='';reason='';authorized=false" :disabled="busy">Voltar</button></div>
 </form>
 <form v-else-if="edit" novalidate @submit.prevent="check">
 <small>* Campo obrigatório</small>
 <template v-if="section==='categorias'">
 <Field name="nome" label="Nome da categoria" :required="true" :error="categoryError" v-model="form.nome"/>
 <Field name="parent_id" label="Categoria superior (opcional)" :options="categories.filter(c=>!c.parent_id&&c.id!==row.id)" v-model="form.parent_id"/>
 </template>
 <template v-else><Suggestions v-if="!loading" :form="form" :categories="categories"
 :local="localData"
 :origin="'Cadastro local · '+(row.fonte||'origem a conferir')" @dirty="importing=$event" @apply="Object.assign(form,$event)"/>
 <p>Informação comercial · poderá aparecer após aprovação. Edite o nome comercial para alterar o nome público. Isso não altera a razão social nem o nome fantasia oficial. Revise a autorização após salvar. Endereço opcional, inclusive linha, estrada ou comunidade sem número.</p>
 <label>Filtrar categorias<input v-model="filter" type="search" placeholder="Ex.: Aurora"></label>
 <Field name="categoria" label="Categoria" :required="true" v-model="form.categoria" :options="options" :error="categoryError"/>
 <p v-if="!loading&&!categories.length">Cadastre uma categoria antes de salvar.</p>
 <div class="grid"><Field v-for="(title,k) in fields" :key="k" :name="k" :label="title" v-model="form[k]" :required="['nome','municipio','uf'].includes(k)" :choices="k==='municipio'?cities.filter(c=>!form.uf||c.uf===form.uf).map(c=>c.nome):null"/></div>
 <h3>Prévia pública</h3><p>{{form.nome}} · {{form.municipio}} {{form.uf}}</p><p>{{form.descricao}}</p></template>
 <p v-if="issue" role="status">{{dirty?'Para salvar, confira '+issue:'Preencha os campos obrigatórios para salvar.'}}</p>
 <button type="button" v-if="issue" class="light" @click="check">Ir ao campo</button>
 <small v-if="importing">Aplique ou descarte as sugestões antes de salvar.</small><button :disabled="blocked||importing">Salvar</button></form>
 <template v-else>
 <a v-if="!guided && health.editorial && admin && section==='fichas' && row.id && !dirty && !busy" :href="'#/admin/publicacao?id='+encodeURIComponent(row.id)">Revisar autorização e publicação</a>
 <section v-if="section==='fichas'" class="box"><small>Prévia do perfil público</small><h2>{{row.nome}}</h2>{{row.categoria}} · {{row.municipio}} / {{row.uf}}<p>{{row.descricao}}</p><p v-for="k in ['endereco','telefone','whatsapp','site']">{{row[k]}}</p></section>
 <details ref="history" v-if="row.id&&admin&&!offerDirty&&!profileDirty&&['fila','fichas'].includes(section)"><summary>{{section==='fila'?'Histórico comercial, contatos e agenda':'Correções e reivindicações'}}</summary>
 <Work @saved="guided && $emit('refresh','Registro comercial salvo.')" :row="row" :section="section==='fila'?'empresa':'nova'" @busy="busy=$event" @dirty="workDirty=$event"/></details>
 <Registry v-if="admin&&!workDirty&&section==='fila'" :row="row" @refresh="$emit('refresh',$event)" @dirty="offerDirty=$event" @busy="busy=$event"/>
 <template v-if="section==='fila'&&!offerDirty&&!workDirty">
 <div class="line"><button :disabled="!previous" @click="$emit('step',-1)">Anterior</button><button :disabled="!next" @click="$emit('step',1)">Próximo</button></div>
 <p v-for="k in (admin?['cnpj','categoria','prioridade','fonte']:['categoria','prioridade'])" v-show="!row[k]">{{label(k)}} não informado</p>
 <button v-if="admin" @click="task='nota';reason=row.nota||''">Anotação interna</button></template>
 <Profile ref="perfil" :row="row" v-if="row.id&&admin&&!workDirty&&!offerDirty&&section==='fichas'&&row.situacao!=='arquivado'" :id="row.id" @busy="busy=$event" @dirty="profileDirty=$event" @changed="changed=true"/>
 <Offers ref="ofertas" v-if="row.id&&admin&&!workDirty&&!profileDirty&&section==='fichas'&&row.situacao!=='arquivado'" :listing="row.id" @dirty="offerDirty=$event" @changed="changed=true"/>
 <p v-if="changed" role="status">Oferta atualizada ou perfil alterado. Feche e reabra a ficha para revisar o rascunho.</p>
 <p role="alert" v-if="row.publicada">Envolve uma ficha publicada. Confira a exposição antes de decidir.</p>
 <details><summary>Informações avançadas</summary>
 <dl><template v-for="(value,k) in row"><template v-if="!['acompanhamento','referencias','versao','duplicado'].includes(k)&&value!==null&&value!==''"><dt>{{label(k)}}</dt><dd>{{k==='cnpj'||k==='cnpj_anterior'?mask('cnpj',value):typeof value==='boolean'?(value?'Sim':'Não'):value}}</dd></template></template></dl></details>
 <div class="actions" v-if="admin&&!changed&&!offerDirty&&!workDirty&&!profileDirty&&!busy">
 <template v-if="section==='fila'&&row.situacao==='pendente'"><button :disabled="row.conflito" @click="task='aprovado'">Aprovar</button><button class="light" @click="task='rejeitado'">Rejeitar</button></template>
 <button v-if="section==='fila'&&row.situacao==='aprovado'&&!row.ficha" @click="start(row.origem)">Criar perfil comercial</button>
 <button v-if="section==='fila'&&row.situacao==='rejeitado'&&!row.duplicado" @click="task='recuperar'">Recuperar candidato</button>
 <a v-if="row.duplicado" :href="'#/admin/conflitos?ticket='+row.id">Reabrir duplicidade para recuperar</a>
 <button v-if="section==='fila'&&row.ficha&&!guided" @click="$emit('linked',row.ficha)">Abrir ficha comercial</button>
 <button v-if="['categorias','fichas'].includes(section)&&row.situacao!=='arquivado'" @click="start()">Editar</button>
 <template v-if="section==='fichas'&&!guided"><button v-if="row.situacao==='arquivado'" @click="task='restaurar'">Restaurar</button>
 <template v-else><button v-if="row.situacao==='publicado'" @click="task='despublicar'">Despublicar</button><button v-else @click="task='publicar'">Publicar</button>
 <button class="light" @click="task='arquivar'">Arquivar</button></template></template></div></template></dialog>`,
};
