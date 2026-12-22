import { Quick, destination } from './quick.js';
import { Assisted, Reports } from './review.js';
import { rpc } from './api.js';
import { routes } from './routes.js';
const columns = [
  'Nome fantasia',
  'Nome comercial',
  'Ficha',
  'Descrição',
  'Telefone',
  'WhatsApp',
  'E-mail',
  'Site',
  'Instagram',
  'Facebook',
  'Endereço',
  'CEP',
  'Horários',
  'Logotipo',
  'Fotografias',
  'Produtos',
  'Serviços',
  'Atendimento',
  'Verificação',
  'Conflito',
  'Desatualizado',
];
const cache = new Map();
export function clearQueues() {
  cache.clear();
}
export const Intelligence = {
  components: { Quick, Assisted, Reports },
  props: ['page'],
  data() {
    return {
      routes,
      simple:false, offset:0,
      success: '',
      actions: {
        'Encontrar telefone': 'Telefone',
        'Confirmar WhatsApp': 'WhatsApp',
        'Completar endereço': 'Endereço',
        'Confirmar horários': 'Horários',
        'Adicionar descrição': 'Descrição',
        'Adicionar produtos e serviços': 'Produtos',
        'Adicionar imagens': 'Fotografias',
      },
      assisted: true,
      preparing: false,
      columns,
      shown: ['Telefone', 'WhatsApp', 'Endereço', 'Horários', 'Verificação'],
      criteria:
        this.page === 'triagem'
          ? { priority: 'Alta', city: 'Seberi', valid: true, active: true, previous: true }
          : { priority: '', state: '', sort: '', missing: [], mode: 'pending' },
      review: null,
      onlyMarked: false,
      result: null,
      busy: false,
      num: 1,
      omitted: [],
      error: '',
      report: null,
      ready: false,
    };
  },
  computed: {
    pairs() {
      return this.page === 'pares';
    },
    quality() {
      return ['acoes', 'qualidade'].includes(this.page);
    },
    total() {
      return this.result?.[this.page === 'triagem' ? 'eligible' : 'total'] || 0;
    },
    limit() {
      return this.pairs ? 100 : 2000;
    },
  },
  beforeUnmount() {
    this.leaving = true;
    if (this.quality && cache.has(this.page)) Object.assign(cache.get(this.page), this.position());
    window.removeEventListener('beforeunload', this.guard);
    window.removeEventListener('hashchange', this.guard, true);
  },
  mounted() {
    this.currentHash = location.hash;
    window.addEventListener('beforeunload', this.guard);
    window.addEventListener('hashchange', this.guard, true);
    const saved = cache.get(this.page);
    if (saved) {
      this.criteria = saved.criteria;
      this.num = saved.num;
      this.shown = saved.shown;
    }
    this.load(this.num).then(() => this.restore(saved));
  },
  methods: {
    guard(e) {
      if (!this.preparing && !this.review && !this.ready && !this.sending) return;
      if (e.type === 'beforeunload') {
        e.preventDefault();
        e.returnValue = true;
      } else if (this.sending || !confirm('Descartar alterações pendentes?')) {
        e.stopImmediatePropagation();
        history.replaceState(null, '', this.currentHash);
      }
    },
    destination,
    suggestedStep(r){
      if(r.conflict) return 3;
      if(r.state==='pendente') return 5;
      if(['Atualizar verificação','Pesquisar estabelecimento','Confirmar nome comercial'].includes(r.next_action)) return 1;
      if(!r.listing_id) return 6;
      if(r.next_action==='Pronto para publicação') return 9;
      return r.archived || r.publicar ? 7 : 8;
    },
    position() {
      return { top: window.scrollY, left: this.$el.querySelector('.scroll')?.scrollLeft || 0 };
    },
    restore(saved) {
      if (!saved || saved.top == null) return;
      this.$nextTick(() => {
        const el = this.$el.querySelector('.scroll');
        if (el && !this.$el.closest("main")?.querySelector(".tour")) {
          el.scrollLeft = saved.left;
          window.scrollTo(0, saved.top);
        }
      });
    },
    cancel(url) {
      if (url && !confirm('Sair da avaliação sem salvar?')) return;
      this.review = null;
      this.restore(this.savedPosition);
      if (url) this.$nextTick(() => (location.hash = url));
    },
    evaluate(r, k) {
      this.success = '';
      this.savedPosition = this.position();
      this.review = { r, k };
      this.$nextTick(() => this.$el.querySelector('form.box')?.scrollIntoView());
    },
    invalidate() {
      this.offset=0; this.result = null;
      this.ready = false;
      this.omitted = [];
      this.report = null;
    },
    toggle(id) {
      this.omitted = this.omitted.includes(id) ? this.omitted.filter((v) => v !== id) : [...this.omitted, id];
      this.load(this.num);
    },
    filter(key) {
      const list = this.criteria.missing;
      this.criteria.missing = list.includes(key) ? list.filter((v) => v !== key) : [...list, key];
      this.load();
    },
    async saveCheck({ status, source, new_value }) {
      const { r, k } = this.review;
      if (
        this.busy ||
        !confirm(
          new_value
            ? 'Salvar no rascunho e registrar a avaliação ' + status + '?'
            : 'Registrar avaliação privada sem alterar o perfil?',
        )
      )
        return;
      this.busy = true;
      try {
        this.sending = true;
        await rpc(new_value ? 'quick_edit' : 'check_field', {
          new_value,
          person: r.ticket,
          field_name: k,
          decision: status,
          source_note: source,
          revision_seen: r.revision,
          version_seen: r.checks?.[k]?.version || null,
        });
        this.review = null;
      } catch (e) {
        this.error = e.message;
      } finally {
        this.sending = false;
        this.busy = false;
      }
      if (!this.review) {
        this.success = 'Avaliação registrada. ' + (new_value ? 'Rascunho atualizado.' : '');
        await this.load(this.num);
        this.restore(this.savedPosition);
      }
    },
    mark(r, k) {
      if (r.checks?.[k]) return r.checks[k].status;
      const absent = r.missing.includes(k);
      if (['Conflito', 'Desatualizado'].includes(k)) return absent ? 'Sim' : 'Não';
      if (absent) return 'Pendente';
      if (k === 'Verificação') return r.stale ? 'Antiga' : 'Verificado';
      return 'Preenchido · não verificado';
    },
    async load(page_no = 1, apply = false) {
      this.offset=0;
      if (this.busy) return;
      if (
        apply &&
        (!this.ready ||
          !this.result?.token ||
          !confirm(
            'Confirmar ' +
              this.result.selected +
              ' registros nesta prévia? ' +
              (this.pairs
                ? 'Os secundários serão rejeitados como duplicados.'
                : 'Nenhuma ficha será publicada.'),
          ))
      )
        return;
      const confirmation = apply ? this.result.token : null;
      this.sending = apply;
      this.ready = false;
      this.busy = true;
      this.error = '';
      this.report = null;
      try {
        const reply = await rpc(
          this.quality ? 'quality_page' : this.pairs ? 'pair_batch' : 'smart_batch',
          this.quality
            ? { filters: this.criteria, page_no }
            : {
                ...(this.pairs ? {} : { criteria: this.criteria, only_marked: this.onlyMarked }),
                page_no,
                omitted: this.omitted,
                confirmation,
              },
        );
        if (apply) {
          this.invalidate();
          this.report = reply;
        } else {
          if (this.quality && page_no > 1 && !reply.rows.length) {
            this.busy = false;
            return this.load(Math.max(1, Math.min(page_no - 1, Math.ceil(reply.total / 25) || 1)));
          }
          this.result = reply;
          this.num = page_no;
          if (this.quality && !this.leaving)
            cache.set(this.page, { criteria: this.criteria, num: page_no, shown: this.shown });
        }
      } catch (e) {
        this.error = e.message;
        if (!this.pairs) this.result = null;
      } finally {
        this.sending = false;
        this.busy = false;
      }
    },
  },
  template: `<section class="smart"><h1>{{routes[page]}}</h1>
 <button v-if="page==='acoes'" :disabled="!!review" :aria-pressed="simple" @click="simple=!simple">{{simple?'Ver tabela completa':'O que fazer agora?'}}</button>
 <Reports v-if="!quality"/>
 <label v-if="pairs"><span><input type="checkbox" v-model="assisted" :disabled="preparing||busy"> Revisão assistida com decisão humana por par</span></label>
 <Assisted v-if="pairs&&assisted" :rows="result?.rows||[]" @dirty="preparing=$event" @done="load(num)"/>
 <p v-if="!quality">Somente prévia até a confirmação. A situação da Receita é histórica. <span v-if="!pairs">Competência informada · {{result?.months?.map(m=>m.slice(0,7)).join(', ')||'sem referência registrada'}}.</span> CNPJ ativo não comprova atendimento ou funcionamento.</p>
 <form v-if="!pairs" @submit.prevent="load()"><fieldset :disabled="busy||!!review" @input="invalidate"><div class="grid">
 <label>Prioridade<select v-model="criteria.priority"><option value="">Todas as prioridades</option><option>Alta</option><option>Média</option><option>Baixa</option><option>Revisar</option></select></label>
 <label>Categoria<input placeholder="Todas as categorias" v-model.trim="criteria.area" maxlength="150"></label>
 <template v-if="quality"><label>Pesquisar nome<input v-model.trim="criteria.q" placeholder="Ex.: Aurora"></label>
 <label>Situação<select v-model="criteria.state"><option value="">Todas as situações</option><option value="pendente">Pendente</option><option value="aprovado">Aprovado</option></select></label>
 <label>Ordenação<select v-model="criteria.sort"><option value="">Prioridade e compromissos</option><option value="nome">Nome</option><option value="perfil">Perfil mais completo</option></select></label></template>
 <template v-else><label>Município<input v-model.trim="criteria.city" maxlength="100" placeholder="Ex.: Vila Exemplo"></label><label>Subcategoria<input v-model.trim="criteria.sub" placeholder="Ex.: Padaria"></label>
 <label v-for="(label,k) in {active:'Ativa na fonte',valid:'CNPJ válido',previous:'Excluir rejeições anteriores',brand:'Com nome fantasia',contact:'Com contato comercial registrado',approved:'Somente aprovados sem ficha',drafts:'Criar fichas comerciais como rascunho para os candidatos aprovados.'}">
 <span><input type="checkbox" v-model="criteria[k]" :disabled="k==='drafts'&&criteria.approved"> {{label}}</span></label></template></div>
 <p v-if="!quality">Conflitos, rejeições atuais e duplicados vinculados ficam fora. Sem nome fantasia utilizável ou categoria, confirme os dados antes de criar a ficha. Somente aprovados gera rascunhos sem nova aprovação.</p>
 <button>{{quality?'Aplicar filtros':'Gerar prévia'}}</button></fieldset></form>
 <p v-else-if="!assisted">Exigimos CNPJ completo válido e igual, identidade compatível, sem vínculos, outros pares ou decisões anteriores. Raiz comum não basta. A pontuação orienta a revisão e não mede probabilidade.</p>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/> <button @click="load(num)">Consultar novamente</button></p>
 <div v-if="busy" role="status"><progress></progress> {{sending?'Aplicando a transação. Aguarde a confirmação do banco.':'Consultando registros…'}}</div>
 <section v-if="report" role="status" class="box">{{report.repeated?'Operação já registrada':'Operação concluída'}} · {{report.done}} processados · lote {{report.batch}}. Consulte o relatório individual. <span v-if="!pairs">{{report.approved}} aprovados · {{report.drafts}} rascunhos.</span><button @click="load()">Nova consulta</button></section>
 <Quick v-if="review" :review="review" :busy="busy" @save="saveCheck" @cancel="cancel"/>
 <p v-if="success" role="status">{{success}}</p>
 <template v-if="result"><fieldset :disabled="busy||!!review">
 <template v-if="quality">
 <template v-if="simple">
 <p>Até três sugestões desta página, na ordem dos filtros. Abra uma por vez.</p>
 <p v-if="!result.rows.length">Sem resultados. Confira os filtros.</p>
 <article class="box" v-for="r in result.rows.slice(offset,offset+3)" :key="r.ticket">
 <h2>{{r.nome}}</h2><p>Categoria · {{r.area}} · Prioridade · {{r.priority}}</p>
 <button v-if="actions[r.next_action]" @click="evaluate(r,actions[r.next_action])">{{r.next_action}}</button>
 <a v-else :href="'#/admin/assistente?id='+r.ticket+'&passo='+suggestedStep(r)">{{r.next_action}}</a>
 <div v-if="r.scheduled"><a :href="'#/admin/assistente?id='+r.ticket+'&passo=4'">Conferir compromisso e retorno</a></div>
 <div><a :href="'#/admin/assistente?id='+r.ticket+'&passo='+(r.listing_id?9:2)">{{r.listing_id?'Conferir autorização e finalizar ficha':'Verificar CNPJ'}}</a></div>
 </article><div class="line">
 <button v-if="offset" @click="offset-=3">Sugestões anteriores</button>
 <button v-if="offset+3<result.rows.length" @click="offset+=3">Outras sugestões</button></div></template>
 <template v-else><p>Indicadores da seleção por nome, categoria, prioridade e situação. Combine pendências clicando nos cartões. As pendências descontam ausências justificadas. Preenchimento não comprova veracidade.</p>
 <label>Indicadores<select v-model="criteria.mode" @change="load()"><option value="pending">Pendências efetivas</option><option value="raw">Ausência bruta</option></select></label>
 <div class="cards"><button class="box" v-for="k in columns" :aria-pressed="criteria.missing.includes(k)" @click="filter(k)">{{k}} · {{(criteria.mode==='raw'?result.raw:result.counts)?.[k]||0}}</button></div>
 <div class="line"><button v-for="(n,k) in result.groups" class="light" :aria-pressed="criteria.action===k" @click="criteria.action=criteria.action===k?'':k;load()">{{k}} · {{n}}</button><button @click="criteria={priority:'',state:'',sort:'',missing:[],mode:'pending'};load()">Limpar filtros</button></div>
 <details><summary>Escolher colunas</summary><div class="grid"><label v-for="k in columns"><span><input type="checkbox" :value="k" v-model="shown"> {{k}}</span></label></div></details>
 <p>{{total}} resultados · pontuações de cadastro, comercial e perfil. Atualidade avaliada após 180 dias.</p>
 <p v-if="!total">Nenhum cadastro corresponde aos filtros atuais.</p><div class="scroll"><table><thead><tr><th>Empresa</th><th v-for="k in shown">{{k}}</th><th>Completude</th><th>Próxima ação</th></tr></thead>
 <tbody><tr v-for="r in result.rows"><td><a :href="destination(r)">{{r.nome}}</a><br><a :href="destination(r)">{{r.listing_id?'Abrir ficha':'Abrir candidato'}}</a><div>Categoria · {{r.area}}</div><div>Prioridade · {{r.priority}}</div></td><td v-for="k in shown"><button v-if="!['Ficha','Conflito','Desatualizado','Verificação'].includes(k)" class="light" @click="evaluate(r,k)">{{k}} · {{mark(r,k)}}</button><span v-else>{{k}} · {{mark(r,k)}}</span></td><td>Cadastro {{r.registry}}% · Comercial {{r.commercial}}% · Perfil {{r.profile}}%<small>{{r.stage||'Sem verificação'}} · {{r.checked?new Date(r.checked).toLocaleDateString('pt-BR'):'Sem data'}}</small></td>
 <td><button v-if="actions[r.next_action]" @click="evaluate(r,actions[r.next_action])">{{r.next_action}}</button><a v-else :href="r.conflict?'#/admin/conflitos?situacao=aberto&ticket='+r.ticket:destination(r)">{{r.next_action}}</a> <small v-if="r.scheduled">Compromisso pendente</small></td></tr></tbody></table></div></template></template>
 <template v-else>
 <template v-if="!pairs||!assisted"><h2>Prévia · {{result.total}} analisados</h2><p>{{result.eligible}} elegíveis · {{result.total-result.eligible}} excluídos · {{result.selected}} selecionados em todas as páginas.</p>
 <template v-if="!pairs"><p>{{result.conflicts}} com conflito · {{result.rejected}} com rejeição anterior · {{result.drafts}} rascunhos previstos.</p>
 <details v-for="(title,key) in {excluded:'Primeiro motivo de exclusão',areas:'Categorias selecionadas',priorities:'Prioridades selecionadas'}"><summary>{{title}}</summary><p v-for="(n,k) in result[key]">{{k}} · {{n}}</p></details></template>
 <button class="light" @click="omitted=[];onlyMarked=false;load(num)">Selecionar todos os elegíveis</button><button v-if="!pairs" class="light" @click="omitted=[];onlyMarked=true;load(num)">Desmarcar todos</button>
 <section v-for="r in result.rows" class="box"><label v-if="!pairs||r.eligible"><span><input type="checkbox" :checked="onlyMarked===omitted.includes(r.ticket)" @change="toggle(r.ticket)"> {{pairs?'Selecionar par':r.nome}}</span></label>
 <template v-if="pairs"><b>{{r.label}} · {{r.evidence}}</b><p>{{r.same?'CNPJ igual':r.root?'Raiz em comum':'Sem CNPJ coincidente'}} · {{r.related}} pares relacionados · {{r.previous?'Análise anterior':'Sem análise anterior'}}</p>
 <div class="pair"><div v-for="(s,i) in [r.a,r.b]"><b>{{i?'B':'A'}} · {{s.nome}}</b> · {{i?r.scoreB:r.scoreA}} pontos<p>{{s.fonte}} · {{s.cidade}} · {{s.unidade}} · {{s.cnpj||'Sem CNPJ'}}</p><p>{{s.fantasia}} · {{s.razao}} · {{s.categoria}} · {{s.subcategoria}} · {{s.cnae}}</p><p>{{s.dependencias.join(' · ')||'Sem vínculos identificados'}}</p></div></div>
 <p v-if="r.keep">Maior pontuação · {{r.keep}}. {{r.eligible?'Manter este cadastro e rejeitar como duplicado '+r.secondary+'. Nome, fantasia, categoria, subcategoria e CNAE serão referências privadas.':'Exige comparação individual.'}}</p>
 <a :href="'#/admin/conflitos?situacao=aberto&ticket='+(r.a.ticket||r.b.ticket)">Comparar individualmente</a></template>
 <small v-else>{{r.area}} · {{r.priority}} {{!r.possible?'· Confirmar nome comercial ou categoria':''}}</small></section>
 </template></template>
 <div class="line"><button @click="load(num-1)" :disabled="num<=1">Anterior</button>Página {{num}} de {{Math.max(1,Math.ceil(total/25))}}<button @click="load(num+1)" :disabled="num*25>=total">Próxima</button></div>
 <template v-if="!quality&&(!pairs||!assisted)&&result.selected"><p>Limite de {{limit}} por transação. Confira todas as páginas.</p><label><span><input type="checkbox" v-model="ready"> Conferi a prévia e autorizo os {{result.selected}} selecionados.</span></label>
 <button :disabled="!ready||result.selected>limit" @click="load(num,true)">{{pairs?'Resolver pares selecionados':criteria.approved?'Criar rascunhos':'Confirmar aprovação cadastral'}}</button></template>
 </fieldset></template></section>`,
};
