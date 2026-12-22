import { Hint } from './hints.js';
import { BusinessCard } from '/src/components/business-card.js';
import { normalize, normalizeRow } from '/src/data/model.js';
import { health } from './support.js';
import { rpc } from './api.js';
import { labels, fields, filters, status, formFor, distribution, cover } from './editorial.js';

export const Publication = {
  props:['target','phase'], emits:['return'],
  components:{ Hint, BusinessCard },
  data: () => ({
    health, labels, fields, filters, cards:[], history:[], versions:[], today:'',
    busy:false, error:'', message:'', q:'', filter:'', limit:25,
    card:null, form:null, initial:'', picture:null, reason:'', proposal:null, confirmed:false,
  }),
  computed: {
    dirty() { return this.form && (this.initial !== JSON.stringify(this.form) || this.reason.trim()); },
    filtered() {
      return this.cards.filter(r => (!this.filter || r.tags.includes(this.filter)) &&
        normalize([r.nome,r.municipio,r.categoria].join(' ')).includes(normalize(this.q)));
    },
    missing() {
      const f = this.form, r = this.card;
      if (!f) return '';
      if (r.conflict || r.redundant || r.archived || r.state !== 'aprovado') return 'Resolva a situação cadastral primeiro.';
      if (!r.descricao?.trim()) return 'Complete a descrição comercial na ficha.';
      if (f.checks.length !== Object.keys(labels).length) return 'Conclua todas as conferências.';
      if (f.owner.trim().length < 3) return 'Responsável pela autorização · informe de 3 a 100 caracteres.';
      if (!f.method) return 'Método de obtenção · escolha como recebeu a autorização.';
      if (!f.date || f.date > this.today) return 'Data de obtenção · use uma data já ocorrida, até hoje.';
      if (f.evidence.trim().length < 4) return 'Referência privada · informe onde está a prova em 4 a 240 caracteres.';
      if (f.expires && f.expires < this.today) return 'Autorização vencida. Registre uma nova autorização.';
      if (f.fields.some(k => ['telefone','whatsapp'].includes(k)) && !f.contacts)
        return 'Confirme a autorização dos contatos comerciais ou desmarque esses campos.';
      if (f.rights && (!this.picture || (f.imageHash && f.imageHash !== this.picture.digest)))
        return 'Confira novamente a imagem e os direitos de uso.';
      return '';
    },
    preview() {
      if (!this.form) return null;
      const values = Object.fromEntries(this.form.fields.map(k => [k, this.card[k]]));
      if (health.canGenerate) for (const key of ['telefone','whatsapp']) if (values[key]) values[key] = '(00) 0000-0000';
      const result = normalizeRow(values);
      result.details = { horarios:values.horarios };
      if (this.form.rights && this.picture) result.photos = { capa:this.picture.url };
      return result;
    },
    indicators() {
      return health.canGenerate ? this.filters : this.filters.filter(k =>
        !['Na distribuição','Retirada pendente','Retirada'].includes(k));
    },
    approved() { return !this.card?.stale && this.card?.event?.action === 'aprovar'; },
  },
  mounted() { window.addEventListener('beforeunload', this.guard);
    if(this.target) this.run(()=>this.reload(this.target)); },
  activated() {
    if(this.target) return;
    const id = new URLSearchParams(location.hash.split('?')[1]).get('id');
    if (health.editorial && !this.dirty && !this.busy) this.run(async () => {
      await this.reload(id || this.card?.id);
      if (id) this.$refs.title?.focus();
    });
  },
  beforeUnmount() {
    window.removeEventListener('beforeunload', this.guard);
    this.clearPicture();
  },
  methods: {
    guard(e) { if (this.dirty || this.busy) { e.preventDefault(); e.returnValue = true; } },
    clearPicture() { if (this.picture) URL.revokeObjectURL(this.picture.url); this.picture = null; },
    allowed() { return !this.dirty || confirm('Descartar as alterações ainda não salvas?'); },
    async run(fn) {
      if (this.busy) return;
      this.busy = true;
      this.error = this.message = '';
      try { await fn(); }
      catch (e) {
        this.error = e.issue ? e.message : e.status === 403 ?
          'TS-AUTH-002 · Confira sua sessão e permissão de administrador.' :
          e.status === 423 ? 'TS-PUB-001 · Outra geração em andamento. Aguarde e atualize.' :
          'TS-PUB-001 · Não foi possível confirmar o resultado. Consulte o histórico, atualize e confira os campos e a capa antes de repetir.';
        await this.$nextTick();
        this.$refs.alert?.focus();
      } finally { this.busy = false; }
    },
    async reload(id) {
      const { state, history } = health.canGenerate ? await distribution('status') :
        { state:await rpc('editorial_read'), history:[] };
      if (state.contract !== 'editorial-1') throw Error();
      this.today = state.today;
      this.versions = history;
      this.proposal = null;
      this.confirmed = false;
      this.cards = [...state.cards,...state.queue].map(r => status(r,history[0],history.slice(1),state.today));
      await this.select(id ? this.cards.find(r => r.id === id) : null);
    },
    async select(row) {
      this.clearPicture();
      this.reason = '';
      this.card = row;
      this.form = row ? formFor(row) : null;
      this.initial = JSON.stringify(this.form);
      this.history = [];
      if (!row) return;
      this.history = await rpc('editorial_history',{target:row.id});
      if (row.cover) this.picture = await cover(row);
    },
    open(r) {
      if (!this.allowed()) return;
      this.run(async () => {
        await this.select(r);
        await this.$nextTick();
        this.$refs.title?.focus();
      });
    },
    next() {
      const rows = this.filtered.filter(r => r.id);
      this.open(rows[rows.indexOf(this.card)+1] || null);
    },
    save(operation) {
      if (operation==='rascunho' && this.approved && !confirm('Salvar este progresso suspende a aprovação anterior. Continuar?')) return;
      if (operation !== 'rascunho' && !confirm({
        autorizar:'Registrar a autorização privada dos campos selecionados? A aprovação será separada.',
        aprovar:'Aprovar esta revisão para uma próxima distribuição local?',
        revogar:health.canGenerate ? 'Revogar a autorização? Gere a retirada para atualizar a distribuição local.' :
          'Revogar esta autorização e impedir o uso da aprovação anterior?',
      }[operation])) return;
      this.run(async () => {
        const r = this.card;
        const payload = operation === 'revogar' ? {} :
          { ...this.form, imageHash:this.form.rights ? this.picture?.digest || '' : '' };
        await rpc('editorial_decide', {
          target:r.id, operation, seen:r.revision, prior:r.event?.seq || 0,
          request_id:crypto.randomUUID(), payload,
          reason:operation === 'revogar' ? this.reason.trim() : '', version_name:'editorial-1',
        });
        await this.reload(r.id);
        if(this.target) this.$emit('return',operation==='aprovar'?'Aprovação editorial registrada. Nenhuma publicação externa.':operation==='autorizar'?'Autorização registrada. Avance para conferir a prévia.':'Decisão registrada no histórico.');
        this.message = operation === 'revogar' ? (health.canGenerate ? 'Autorização revogada. Confira a retirada na prévia coletiva.' :
          'Autorização revogada. A decisão foi registrada no histórico privado.') :
          'Etapa salva no histórico privado. Nenhuma publicação externa.';
      });
    },
    plan(rollback = null) {
      this.run(async () => {
        this.proposal = null;
        this.confirmed = false;
        this.proposal = await distribution('preview',{rollback});
      });
    },
    generate() {
      if (!this.confirmed || this.dirty) return;
      this.run(async () => {
        const { version, rollback } = this.proposal;
        const result = await distribution('generate',{ version, rollback, confirm:true });
        await this.reload(this.card?.id);
        this.message = 'Distribuição local gerada e verificada · ' + result.count + ' fichas. Sem envio externo.';
      });
    },
    verify() {
      this.run(async () => {
        const result = await distribution('verify');
        this.message = 'Integridade confirmada · ' + result.files + ' arquivos · ' + result.version.slice(0,12);
      });
    },
  },
  template: `<section class="content editorial smart">
 <h1>Central de publicação</h1>
 <p v-if="!health.editorial" class="box">Distribuição desativada neste ambiente. Use o laboratório fictício para revisar e gerar arquivos. <a href="#/admin/qualidade">Conferir cadastros</a> · <a href="#/admin/fichas">Abrir fichas</a></p>
 <template v-else>
 <p v-if="health.canGenerate">Ensaio fictício · A aprovação editorial prepara a distribuição estática. O botão Publicar da ficha altera somente o guia dinâmico local.</p>
 <p v-else class="box">Preparação privada · Registre a autorização comprovada e aprove cada ficha separadamente. Pronta indica preparação concluída. Exportação e geração estão bloqueadas. Não use Publicar na ficha para preparar o catálogo estático.</p>
 <p v-if="error" ref="alert" tabindex="-1" role="alert">{{error}} <Correction :message="error"/></p><p role="status">{{busy?'Conferindo dados…':message}}</p>
 <fieldset :disabled="busy" class="editor-controls">
 <button v-if="target" @click="allowed() && $emit('return','')">Voltar ao assistente</button>
 <template v-else><div class="cards"><button v-for="key in indicators"  class="box" :aria-pressed="filter===key" @click="filter=filter===key?'':key;limit=25">
 <b>{{cards.filter(r=>r.tags.includes(key)).length}}</b>{{key}}</button></div>
 <div class="line"><label>Pesquisar na central<input type="search" v-model="q" @input="limit=25" placeholder="Nome, cidade ou categoria"></label>
 <button class="light" @click="filter=q='';limit=25">Limpar filtros</button>
 <button class="light" @click="allowed() && run(()=>reload(card?.id))">Atualizar central</button>
 <a v-if="health.canGenerate" href="#editorial-release" @click.prevent="$refs.release.focus()">Ir à distribuição</a></div>
 <div class="editor-list" tabindex="0" aria-label="Estabelecimentos e próximas ações">
 <p role="status">{{filtered.length}} registros · {{filter||'Todas as situações'}}</p>
 <div class="line" v-for="r in filtered.slice(0,limit)" :key="r.id||r.ticket">
 <div><b>{{r.nome}}</b><br>{{r.tags.join(' · ')}}<br>Próxima ação · {{!health.canGenerate && r.stage==='Pronta'?'Conferir aprovação':r.next}}</div>
 <div class="actions"><a v-if="r.ticket" :href="'#/admin/fila?id='+r.ticket">Candidato</a>
 <a v-if="r.conflict" href="#/admin/conflitos">Resolver duplicidade</a>
 <button v-if="r.id" @click="open(r)" :aria-label="'Revisar '+r.nome">Revisar</button></div></div>
 <button v-if="filtered.length>limit" @click="limit+=25">Mostrar mais</button></div>
 </template><section class="steps box">
 <h2 ref="title" tabindex="-1">{{card?card.nome:'Revisão guiada'}}</h2>
 <p v-if="!card">Escolha uma ficha na lista. Para começar com um candidato, confira a fila e crie o rascunho comercial.</p>
 <template v-else>
 <p>{{card.tags.join(' · ')}} · {{form.checks.length}} de 6 etapas · {{dirty?'Alterações não salvas':'Sem alterações locais'}}</p>
 <p v-if="card.stale">A ficha mudou. A autorização anterior não vale para a nova revisão.</p>
 <div v-if="!target" class="actions"><a :href="'#/admin/fichas?id='+card.id">Editar ficha</a>
 <a :href="'#/admin/fichas?id='+card.id+'&secao=ofertas'">Produtos e serviços</a>
 <a :href="'#/admin/fichas?id='+card.id+'&secao=perfil'">Horários, contatos e redes</a>
 <a :href="'#/admin/fichas?id='+card.id+'&secao=imagens'">Imagens</a></div>
 <p>Salve o progresso antes de editar. Uma nova revisão exige nova autorização.</p>
 <label v-for="(label,key) in labels"><input type="checkbox" v-model="form.checks" :value="key"> {{label}}</label>
 <h3>Campos da ficha pública</h3>
 <p v-if="card.palavras_chave?.length">Nomes alternativos · {{card.palavras_chave.join(' · ')}}. Marque o grupo apenas se todos forem autorizados para pesquisa.</p>
 <p v-if="approved">Informação pública autorizada para esta revisão · a aprovação não confirma distribuição.</p>
 <p>Obrigatórios · nome, categoria, município e UF. Selecione apenas o que foi autorizado.</p>
 <div class="grid"><label v-for="(label,key) in fields"><input type="checkbox" v-model="form.fields" :value="key" :disabled="!card[key] || (Array.isArray(card[key]) && !card[key].length)"> {{label}}</label></div>
 <label><input type="checkbox" v-model="form.contacts"> Autorização explícita dos contatos comerciais</label>
 <label><input type="checkbox" :disabled="!picture" v-model="form.rights"> Direitos de publicação da capa</label>
 <label><input type="checkbox" v-model="form.index"> Autorização para indexação futura</label>
 <p v-if="card.cover && !picture">Confira a capa antes de aprovar imagens.</p>
 <section class="consent"><h3>Autorização privada</h3><Hint topic="direitos"/><Hint topic="validade"/>
 <div class="grid"><label>Responsável pela autorização<input v-model.trim="form.owner" maxlength="100" placeholder="Ex.: Equipe Aurora"></label>
 <label>Método de obtenção<select v-model="form.method"><option value="">Escolha</option><option v-for="v in ['Presencial','WhatsApp','E-mail','Documento']">{{v}}</option></select></label>
 <label>Data de obtenção<input type="date" :max="today" v-model="form.date"></label>
 <label>Válida até (opcional)<input type="date" :min="today" v-model="form.expires"></label></div>
 <label>Referência privada da evidência<input maxlength="240" v-model.trim="form.evidence" placeholder="Ex.: Termo de ensaio 03"></label>
 <p>CNPJ ou presença na internet não comprovam autorização. {{health.canGenerate?'Use apenas referências fictícias neste ensaio.':'Indique onde está a prova. Não copie a conversa privada.'}}</p></section>
 <h3>Prévia dos campos selecionados</h3>
 <BusinessCard :business="preview" :detail="true" mode="preview"/>
 <p v-for="network in ['instagram','facebook'].filter(k=>form.fields.includes(k))">{{fields[network]}} · {{card[network]}}</p>
 <p v-if="missing"  role="status">{{missing}}</p>
 <div class="actions approval"><button class="light" @click="save('rascunho')" :disabled="!dirty || !!reason">Salvar progresso</button>
 <button :disabled="!!missing || !!reason || (!dirty && (approved||card.event?.action==='autorizar'))" @click="save('autorizar')">Registrar autorização</button>
 <button v-if="phase!==9" :disabled="!!missing || dirty || card.stale || card.event?.action!=='autorizar'" @click="save('aprovar')">Aprovar ficha</button>
 <button v-if="!target" class="light" @click="next">Próxima ficha</button><button v-if="!target" class="light" @click="open(null)">Fechar revisão</button></div>
 <p v-if="card.event">Último registro · {{card.event.action}}. Salvar novo rascunho suspende a aprovação anterior.</p>
 <div v-if="card.event && card.event.action!=='revogar'"><p>Revogar impede novas inclusões com esta autorização. <span v-if="health.canGenerate">Gere a retirada em seguida.</span> Uma futura inclusão exige nova autorização e aprovação.</p><label>Motivo da revogação<input v-model="reason" maxlength="240" placeholder="Ex.: Solicitação registrada pela loja"></label>
 <button :disabled="reason.trim().length<5" @click="save('revogar')">Revogar autorização</button></div>
 <details><summary>Histórico privado de autorizações ({{history.length}})</summary>
 <article v-for="e in history" :key="e.seq"><b>{{e.action}} · {{new Date(e.at_time).toLocaleString('pt-BR')}}</b>
 <p>{{e.form.owner}} {{e.form.method}} {{e.form.date}} {{e.form.evidence}} {{e.reason}}</p>
 <p>{{e.form.fields?.join(', ')}} · Capa {{e.form.rights?'sim':'não'}} · Indexação {{e.form.index?'sim':'não'}} · Validade {{e.form.expires||'não indicada'}}</p></article></details>
 </template></section>
 <section v-if="!target&&health.canGenerate" class="release box"><h2 ref="release" tabindex="-1">Distribuição local</h2>
 <p>O laboratório gera arquivos privados sem deploy. Revogar exige gerar a retirada. O retorno considera somente aprovações anteriores ainda válidas.</p>
 <div class="actions"><button :disabled="!!dirty" @click="plan()">Prévia coletiva</button>
 <button :disabled="!!dirty || !versions[0]?.parent" @click="plan(versions[0].parent)">Preparar retorno</button>
 <button :disabled="!versions.length" @click="verify">Verificar integridade</button></div>
 <section v-if="proposal"><h3>{{proposal.rollback?'Retorno seguro':'Comparação'}} · {{proposal.count}} fichas</h3>
 <p v-for="c in proposal.changes">{{c.action}} · {{cards.find(r=>'lab-'+r.id===c.id)?.nome || c.id}}</p>
 <p v-if="!proposal.changes.length">Sem mudanças nas fichas.</p>
 <details><summary>Campos públicos de cada ficha</summary><pre v-for="r in proposal.preview">{{r}}</pre></details>
 <details><summary>Fichas fora da distribuição ({{proposal.blocked.length}})</summary>
 <p v-for="r in proposal.blocked">{{r.name}} · {{cards.find(c=>c.id===r.id)?.stage}} {{r.included?'· será retirada':''}}</p></details>
 <label><input type="checkbox" v-model="confirmed"> Conferi todas as alterações e retiradas</label>
 <button :disabled="!confirmed || !!dirty" @click="generate">Gerar distribuição local</button></section>
 <h3>Histórico das últimas distribuições</h3>
 <details v-for="v in versions" :key="v.version"><summary>{{new Date(v.at).toLocaleString('pt-BR')}} · {{v.count}} fichas · {{v.version.slice(0,12)}}</summary>
 <p>{{v.files}} arquivos · {{v.rollback?'Retorno':'Geração'}} · {{v.version}}</p><p v-for="c in v.changes">{{c.action}} · {{c.id}}</p></details>
 </section></fieldset></template></section>`,
};
