import { Hint } from './hints.js';
import { rpc } from './api.js';
import { canonical, mask, problem } from '../validation.js';
const zone = 'America/Sao_Paulo';
const local = (date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' })
    .format(new Date(date))
    .replace(' ', 'T');
const stamp = (v) => (v ? new Date(v + ':00-03:00').toISOString() : null);
const labels = {
  interacao: 'Interação',
  agenda: 'Compromisso',
  contato: 'Contato comercial',
  pedido: 'Solicitação',
};
const titles = {
  resumo: 'Resumo',
  canal: 'Canal',
  resultado: 'Resultado',
  observacoes: 'Observações privadas',
  proxima: 'Próxima ação',
  retorno: 'Retorno',
  assunto: 'Tipo',
  prioridade: 'Prioridade',
  fonte: 'Origem',
  finalidade: 'Finalidade',
  motivo: 'Justificativa',
};
const choices = {
  interacao: {
    canal: [
      'Ligação',
      'WhatsApp',
      'Visita presencial',
      'E-mail',
      'Pesquisa online',
      'Contato espontâneo',
      'Outro',
    ],
    resultado: [
      'Não contatado',
      'Contato realizado',
      'Sem resposta',
      'Interessado',
      'Não interessado',
      'Solicitou retorno',
      'Informações confirmadas',
      'Cadastro concluído',
    ],
  },
  agenda: {
    assunto: [
      'Retornar contato',
      'Visitar estabelecimento',
      'Confirmar informações',
      'Revisar cadastro',
      'Resolver pendências',
      'Acompanhar solicitação',
      'Outro',
    ],
    prioridade: ['Alta', 'Média', 'Baixa'],
  },
  contato: { canal: ['Telefone', 'WhatsApp', 'E-mail'] },
  pedido: { assunto: ['Correção', 'Reivindicação'] },
};
export const Work = {
  components: { Hint },
  props: ['section', 'row'],
  inject: ['agendaViews'],
  emits: ['dirty', 'busy', 'select', 'saved'],
  data: () => ({
    states: {
      ativo: 'Ativo',
      concluido: 'Concluído',
      cancelado: 'Cancelado',
      aprovado: 'Aprovado',
      rejeitado: 'Rejeitado',
    },
    labels,
    titles,
    choices,
    filters: {
      assunto: '',
      estado: '',
      periodo: '',
      ...Object.fromEntries(new URLSearchParams(location.hash.split('?')[1])),
    },
    rows: [],
    total: 0,
    num: 1,
    error: '',
    message: '',
    busy: false,
    form: null,
    users: [],
    targets: [],
    justification: '',
    preview: null,
  }),
  computed: {
    contact() {
      return this.form?.tipo === 'contato'
        ? { 'E-mail': 'email', WhatsApp: 'whatsapp', Telefone: 'telefone' }[this.form.data.canal]
        : '';
    },
    issue() {
      const f = this.form;
      if (!f) return '';
      if (f.data.resumo.trim().length < 3) return this.contact?'Contato incompleto. Confira o canal e o valor.':'Resumo privado · informe pelo menos três caracteres.';
      if (this.contact)
        return (
          problem(this.contact, f.data.resumo, true) ||
          ((f.data.fonte?.trim().length||0)<3 ? 'Fonte · informe pelo menos três caracteres.' :
          (f.data.finalidade?.trim().length||0)<3 ? 'Finalidade · informe pelo menos três caracteres.' :
          f.data.confirmado !== 'sim' ? 'Confirme o uso comercial somente se houver autorização.' : '')
        );
      if (f.tipo === 'pedido' && f.id && !(f.data.motivo?.trim().length >= 3)) return 'Justifique a decisão.';
      return '';
    },
  },
  beforeUnmount() {
    if (this.section === 'agenda')
      this.agendaViews.set(this.originHash, {
        filters: { ...this.filters },
        num: this.num,
        top: window.scrollY,
      });
    window.removeEventListener('beforeunload', this.leave);
    window.removeEventListener('hashchange', this.leave, true);
  },
  async mounted() {
    if (!this.row) {
      this.originHash = location.hash;
      window.addEventListener('beforeunload', this.leave);
      window.addEventListener('hashchange', this.leave, true);
    }
    const saved = this.section === 'agenda' && this.agendaViews.get(this.originHash);
    if (saved) {
      this.filters = saved.filters;
      this.num = saved.num;
    }
    if (this.section !== 'nova') await this.load();
    if (saved && this.$el.isConnected) window.scrollTo(0, saved.top);
    if (this.section !== 'usuarios') {
      try {
        let page = 1;
        while (true) {
          const part = await rpc('manage_accounts', { page_no: page++ });
          this.users.push(...part.rows.filter((r) => r.papel === 'admin' && !r.bloqueado));
          if (!part.rows.length || (page - 1) * 25 >= part.total) break;
        }
      } catch (e) {
        this.error = e.message;
      }
    }
  },
  methods: {
    phone(r){
      return r.tipo==='contato' && ['Telefone','WhatsApp'].includes(r.dados.canal);
    },
    mask,
    whatsapp(r){
      if(r.tipo!=='contato'||r.estado!=='ativo'||r.dados.canal!=='WhatsApp'||r.dados.confirmado!=='sim'||problem('whatsapp',r.dados.resumo,true)) return '';
      return 'https://wa.me/'+canonical('whatsapp',r.dados.resumo);
    },
    leave(event) {
      if (!this.form) return;
      if (event.type === 'beforeunload') {
        event.preventDefault();
        event.returnValue = true;
      } else if (this.busy || !confirm('Descartar alterações privadas?')) {
        event.stopImmediatePropagation();
        history.replaceState(null, '', this.originHash);
      }
    },

    date: (v) => new Date(v).toLocaleString('pt-BR', { timeZone: zone }),
    async load() {
      this.busy = true;
      this.error = '';
      try {
        const r =
          this.section === 'metricas'
            ? await rpc('metric_list', { page_no: this.num })
            : this.section === 'usuarios'
              ? await rpc('manage_accounts', { page_no: this.num })
              : await rpc('work_list', {
                  section: this.section,
                  filters: { ...this.filters, id: this.row?.id },
                  page_no: this.num,
                });
        this.rows = r.rows;
        this.total = r.total;
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
    async disable(apply = false) {
      if (this.busy || (apply && !confirm('Desativar as contas revisadas e encerrar suas sessões?'))) return;
      this.busy = true;
      this.error = '';
      try {
        const out = await rpc('disable_selected', {
          targets: this.targets,
          justification: this.justification,
          confirmation: apply ? this.preview.token : null,
        });
        if (!apply) {
          this.preview = out;
          return;
        }
        this.message = out.done + ' contas desativadas.';
        this.targets = [];
        this.preview = null;
        this.justification = '';
      } catch (e) {
        this.error = e.message;
        this.preview = null;
        return;
      } finally {
        this.busy = false;
      }
      await this.load();
    },
    async change(account, action_name) {
      const reason = prompt(action_name + ' · ' + account.email + ' — informe a justificativa');
      if (!reason || !confirm('Confirmar ' + action_name + ' para ' + account.email + '?')) return;
      this.busy = true;
      try {
        await rpc('manage_accounts', { action_name, target: account.id, reason });
        this.message = 'Acesso atualizado.';
        await this.load();
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
    start(tipo, r) {
      this.message = '';
      this.error = '';
      const data = r
        ? { ...r.dados }
        : { resumo: '', ...Object.fromEntries(Object.entries(choices[tipo]).map(([k, v]) => [k, v[0]])) };
      if (data.retorno) data.retorno = local(data.retorno);
      this.form = {
        tipo,
        id: r?.id,
        versao: r?.versao,
        ficha: tipo === 'pedido' ? this.row?.id : undefined,
        candidato: tipo !== 'pedido' ? this.row?.id : undefined,
        responsavel: r?.responsavel || this.users.find((u) => u.propria)?.id,
        quando: local(r?.data || Date.now()),
        data,
      };
      this.$emit('dirty', true);
    },
    cancel() {
      this.form = null;
      this.$emit('dirty', false);
    },
    async save(estado) {
      if (this.busy || this.issue || !confirm('Confirmar registro privado · ' + estado + '?')) return;
      this.busy = true;
      this.$emit('busy', true);
      try {
        const { quando, ...f } = this.form;
        const data = { ...f.data };
        if (data.retorno) data.retorno = stamp(data.retorno);
        if (this.contact) data.resumo = canonical(this.contact, data.resumo);
        await rpc('save_work', { entry: { ...f, estado, data: data, quando: stamp(quando) } });
        this.cancel();
        this.$emit('saved');
        this.message = 'Registro salvo.';
        this.num = 1;
        const saved = this.section === 'agenda' && this.agendaViews.get(this.originHash);
        if (saved) {
          this.filters = saved.filters;
          this.num = saved.num;
        }
        if (this.section !== 'nova') await this.load();
        if (saved && this.$el.isConnected) window.scrollTo(0, saved.top);
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
        this.$emit('busy', false);
      }
    },
  },
  template: `<section class="box"><p v-if="error" role="alert">{{error}} <Correction :message="error"/></p><p v-if="message" role="status">{{message}}</p>
 <p v-if="busy" role="status">Aguarde…</p>
 <template v-if="section==='metricas'"><p>Coleta pública desativada. Somente totais agregados por ficha.</p><article class="box" v-for="r in rows"><b>{{r.nome}}</b><p v-for="k in ['Visualização','WhatsApp','Telefone','Site','Compartilhamento']">{{k}} · {{r.eventos?.[k]||0}}</p></article></template>
 <template v-else-if="section==='usuarios'"><p>Revogar o papel retira o acesso administrativo. Desativar bloqueia o acesso. Encerrar sessões impede renovação, mas o painel também consulta a sessão no banco.</p>
 <section v-if="targets.length" class="box"><label>Justificativa para {{targets.length}} contas<input v-model.trim="justification" maxlength="500" @input="preview=null" placeholder="Ex.: Acesso encerrado após desligamento"></label>
 <button :disabled="busy||targets.length>25||justification.length<3" @click="disable()">Conferir desativação</button>
 <template v-if="preview"><p v-for="x in preview.rows">{{x.email}} · {{x.role}} · {{x.sessions}} sessões serão encerradas</p><button :disabled="busy" @click="disable(true)">Confirmar desativação</button></template></section>
 <section class="box" v-for="u in rows"><b>{{u.email}}</b> · {{u.papel==='admin'?'Administrador':u.papel==='reviewer'?'Revisor':'Sem papel administrativo'}} · {{u.bloqueado?'Desativada':'Ativa'}}
 <label v-if="!u.propria&&!u.bloqueado"><span><input type="checkbox" :value="u.id" v-model="targets" :disabled="busy" @change="preview=null"> Selecionar para desativação</span></label>
 <p v-if="u.indicio">Indício de teste · endereço no domínio de exemplo com prefixo de fixture e identificador gerado. Confira papel, sessões e último acesso. Isso não comprova que a conta pode ser desativada.</p><p v-else>Sem padrão de teste reconhecido. Preserve até confirmar a origem.</p><p>Último acesso · {{u.acesso?date(u.acesso):'Sem registro'}} · {{u.sessoes}} sessões</p>
 <div class="actions" v-if="!u.propria"><button class="light" v-for="a in [u.bloqueado?'Reativar':'Desativar','Encerrar sessões','Revogar papel']" :disabled="busy||(a==='Revogar papel'&&u.papel==='member')" @click="change(u,a)">{{a}}</button></div><small v-else>Sua conta · protegida</small></section></template>
 <template v-else-if="form"><form @submit.prevent="save('ativo')"><h3>{{labels[form.tipo]}}</h3><Hint :topic="form.tipo"/>
 <label v-if="form.tipo!=='pedido'">Data e hora · São Paulo<input type="datetime-local" required v-model="form.quando"></label>
 <label>Responsável<select v-model="form.responsavel"><option v-for="u in users" :value="u.id">{{u.email}}</option></select></label>
 <label v-for="(values,k) in choices[form.tipo]">{{titles[k]}}<select :disabled="form.tipo==='pedido'&&!!form.id" v-model="form.data[k]"><option v-for="v in values">{{v}}</option></select></label>
 <label>{{contact?'Contato confirmado manualmente':'Resumo privado'}}<textarea :name="contact||'resumo'" :readonly="form.tipo==='pedido'&&!!form.id" maxlength="1000" v-model.trim="form.data.resumo" :placeholder="contact?(contact==='email'?'loja@example.com':'(00) 90000-0000'):'Responsável solicitou retorno amanhã'"></textarea></label>
 <template v-if="contact"><label>Fonte<input name="fonte" v-model="form.data.fonte" placeholder="Ex.: Informado pelo proprietário via WhatsApp"></label><label>Finalidade<input name="finalidade" v-model="form.data.finalidade" placeholder="Ex.: Agendar visita comercial"></label><label><input type="checkbox" true-value="sim" false-value="nao" v-model="form.data.confirmado"> Confirmei o uso comercial e a autorização</label></template>
 <template v-if="form.tipo==='interacao'"><label>Observações privadas<textarea maxlength="1000" v-model="form.data.observacoes" placeholder="Ex.: Responsável solicitou retorno amanhã"></textarea></label><label>Próxima ação<input v-model="form.data.proxima" placeholder="Ex.: Confirmar visita"></label><label>Retorno previsto (crie um compromisso para agendar)<input type="datetime-local" v-model="form.data.retorno"></label></template>
 <p v-if="issue">{{issue}}</p><div class="actions">
 <template v-if="form.tipo==='pedido'&&form.id"><label>Justificativa<textarea v-model="form.data.motivo" placeholder="Ex.: Correção confirmada pela loja"></textarea></label><button type="button" v-for="s in ['aprovado','rejeitado']" :disabled="!!issue||busy" @click="save(s)">{{s==='aprovado'?'Aprovar solicitação':'Rejeitar solicitação'}}</button></template>
 <button v-else :disabled="!!issue||busy">Salvar registro</button>
 <template v-if="form.id&&form.tipo!=='pedido'"><button v-if="form.tipo==='agenda'" type="button" :disabled="busy" @click="save('concluido')">Concluir</button><button type="button" :disabled="busy" @click="save('cancelado')">Cancelar registro</button></template>
 <button type="button" class="light" :disabled="busy" @click="cancel">Voltar</button></div></form></template>
 <template v-else>
 <div v-if="section==='empresa'" class="actions"><button v-for="k in ['interacao','agenda','contato']" @click="start(k)">+ {{labels[k]}}</button></div>
 <button v-else-if="section==='nova'" @click="start('pedido')">Registrar correção ou reivindicação</button>
 <form v-else class="filters" @submit.prevent="num=1;load()"><label v-if="filters.ativas">Empresas do painel<select v-model="filters.ativas"><option value="sim">Somente as não rejeitadas</option><option value="">Todas</option></select></label><label>Empresa<input v-model="filters.q" placeholder="Ex.: Aurora"></label>
 <label v-if="section==='agenda'">Tipo de compromisso<select v-model="filters.assunto"><option value="">Todos os tipos</option><option v-for="tipo in choices.agenda.assunto">{{tipo}}</option></select></label>
 <label v-if="section==='agenda'">Período · São Paulo<select v-model="filters.periodo"><option value="">Todos</option><option>Hoje</option><option>Futuros</option><option>Atrasados</option></select></label>
 <label>Situação<select v-model="filters.estado"><option value="">Todas as situações</option><option :value="s" v-for="s in section==='agenda'?['ativo','concluido','cancelado']:['ativo','aprovado','rejeitado']">{{states[s]||s}}</option></select></label>
 <button :disabled="busy">Pesquisar</button><button type="button" class="light" @click="filters={estado:'',periodo:'',assunto:''};num=1;load()">Limpar</button></form>
 <article class="box" v-for="r in rows"><b><a v-if="r.ficha||r.candidato" :href="r.ficha?'#/admin/fichas?id='+encodeURIComponent(r.ficha):'#/admin/fila?id='+r.candidato">{{r.nome}}</a><span v-else>{{r.nome}}</span> · {{r.dados.assunto||r.dados.canal}}</b><p>{{date(r.data)}} · {{states[r.estado]||r.estado}} <strong v-if="r.tipo==='agenda'&&r.estado==='ativo'&&r.aviso"> · {{r.aviso}}</strong> · {{r.autor}}</p>
 <p v-for="(v,k) in r.dados" v-show="titles[k]&&v">{{k==='resumo'&&phone(r)?r.dados.canal:titles[k]}} · {{k==='resumo'&&phone(r)?mask('telefone',v):k==='retorno'&&v?date(v):v}}</p>
 <a v-if="whatsapp(r)" :href="whatsapp(r)" target="_blank" rel="noopener noreferrer">Abrir WhatsApp ↗</a>
 <button class="light" v-if="r.estado==='ativo'" @click="start(r.tipo,r)">{{r.tipo==='pedido'?'Analisar':'Editar'}}</button></article>
 <p v-if="!busy&&!rows.length&&section!=='nova'">Nenhum registro.</p></template>
 <div v-if="!form&&section!=='nova'" class="line"><button class="light" :disabled="busy||num===1" @click="num--;load()">Anterior</button>{{total}} registros<button class="light" :disabled="busy||num*(section==='usuarios'?25:15)>=total" @click="num++;load()">Próxima</button></div></section>`,
};
