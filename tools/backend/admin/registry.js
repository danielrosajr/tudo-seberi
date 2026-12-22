import { Hint } from './hints.js';
import { client, rpc, list } from './api.js';
export const steps = [
  'Aguardando revisão',
  'Necessita pesquisa',
  'Informações incompletas',
  'Possível duplicidade',
  'Aguardando confirmação',
  'Verificado',
  'Rejeitado',
];
export const Registry = {
  components: { Hint },
  props: ['row'],
  emits: ['refresh', 'dirty', 'busy'],
  data: () => ({
    steps,
    history: [], merges:[],
    page: 1,
    conflicts: [],
    pairs: 0,
    listing: null,
    edit: false,
    form: {},
    error: '',
    busy: false,
    loading: false,
  }),
  async mounted() {
    await this.load();
    try {
      const { rows, total } = await list('conflitos', { ticket: this.row.id, size: 100 });
      this.conflicts = rows;
      this.pairs = total;
      const result=await client.rpc('merge_history',{person:this.row.id});
      if(!result.error) this.merges=result.data;
      else if(result.error.code!=='PGRST202') this.error='Histórico de mesclagem indisponível. Reabra o cadastro antes de decidir.';
      if (this.row.ficha) this.listing = (await list('fichas', { id: this.row.ficha })).rows[0];
    } catch (e) {
      this.error = e.message;
    }
  },
  methods: {
    date: (v) => new Date(v).toLocaleString('pt-BR'),
    async load() {
      this.loading = true;
      try {
        this.history = await rpc('candidate_history', { candidate: this.row.id, page_no: this.page });
      } catch (e) {
        this.error = e.message;
      } finally {
        this.loading = false;
      }
    },
    start() {
      const old = this.row.acompanhamento || {};
      this.form = {
        etapa: old.etapa || steps[0],
        fonte: old.fonte || '',
        confirmado: old.confirmado || '',
        observacoes: old.observacoes || '',
        proxima: old.proxima || '',
      };
      this.edit = true;
      this.$emit('dirty', true);
    },
    cancel() {
      if (confirm('Descartar edição?')) {
        this.edit = false;
        this.$emit('dirty', false);
      }
    },
    search(term = '') {
      if (confirm('Enviar somente o nome fantasia exibido ao Google para pesquisa externa?'))
        window.open(
          'https://www.google.com/search?q=' + encodeURIComponent([this.row.fantasia, term].join(' ').trim()),
          '_blank',
          'noopener,noreferrer',
        );
    },
    async save() {
      if (this.busy || !confirm('Registrar acompanhamento no histórico privado?')) return;
      this.busy = true;
      this.$emit('busy', true);
      try {
        await rpc('panel_write', {
          operation: 'acompanhar',
          entry: { id: this.row.id, versao: this.row.versao, ...this.form },
        });
        this.$emit('refresh', 'Acompanhamento registrado. Aprovação e publicação permanecem separadas.');
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
        this.$emit('busy', false);
      }
    },
  },
  template: `<section>
 <h2>{{row.nome}}</h2><section class="box"><b>Antes de publicar</b>
 <p>Obrigatório · {{row.conflito?'Resolver conflitos':'Sem conflitos abertos'}} · {{row.situacao==='aprovado'?'Aprovação registrada':'Aprovar o candidato'}} · {{row.ficha?'Ficha criada':'Criar ficha'}} · {{row.acompanhamento?.etapa==='Verificado'?'Verificação registrada':'Confirmar fonte e informações'}}</p>
 <small>Recomendado · descrição e contato comercial autorizado. Opcional · horários, fotos e serviços.</small></section>
 <section class="box" v-for="ref in row.referencias"><h3>Referências privadas não verificadas</h3>{{ref.fonte}}<p v-for="(v,k) in ref.valores">{{({fantasia:'Nome fantasia',nome:'Nome de origem',categoria:'Categoria',subcategoria:'Subcategoria',cnae:'CNAE'})[k]}} · {{v}}</p></section><p>Identificação de origem · {{row.base}} · {{row.situacao}}</p>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/></p>
 <div class="compare">
 <section class="box source-data"><h3>{{row.cadastro?'Dado oficial de origem · espelho histórico da Receita Federal':'Outra fonte'}}</h3>
 <p>{{row.fonte||'Sem fonte'}} · {{row.municipio}} / {{row.uf}}</p>
 <p v-if="row.cadastro">Situação {{row.cadastro}} na fonte · {{row.unidade}} · abertura {{row.abertura}}</p>
 <p>Razão social · {{row.razao||'Sem informação'}}</p><p>Nome fantasia · {{row.fantasia||'Sem informação'}}</p>
 <button v-if="row.fantasia" class="light" @click="search()">Pesquisar nome fantasia ↗</button>
 <template v-if="row.fantasia"><button class="light" v-for="term in ['site oficial','redes sociais','contato comercial']" @click="search(term)">Pesquisar {{term}} ↗</button></template>
 <p v-if="row.cnae">CNAE principal · {{row.cnae}}</p>
 <details v-if="row.secundarios"><summary>CNAEs secundários</summary>{{row.secundarios}}</details>
 <p v-if="row.preliminar">Referência preliminar · {{row.preliminar}}</p></section>
 <section class="box"><h3>Triagem · não verificada pela fonte</h3>
 <p>{{row.pendencias||'Conferir dados'}}</p>
 <p>{{row.original}} → {{row.categoria}} {{row.subcategoria}}</p><small>{{row.criterio}}</small>
 <h3>Perfil comercial</h3><p v-if="listing">{{listing.nome}} · {{listing.situacao}} · {{listing.categoria}} · {{listing.descricao}}</p>
 <p v-else>Sem perfil vinculado. Nenhum campo cadastral é copiado automaticamente.</p></section></div>
 <section class="box manual-data"><p>CNPJ atual · {{row.cnpj||'Não informado'}}</p><h3>Verificação manual · dados privados</h3><p>Registro interno · não aparece no site. Registre fonte e fatos para consultas futuras. O painel guarda data e autor. A conferência geral não valida CNPJ, endereço ou telefone individualmente.</p><Hint topic="manual"/>
 <template v-if="row.acompanhamento"><p>{{row.acompanhamento.etapa}} · {{date(row.acompanhamento.data)}} · {{row.acompanhamento.autor}}</p>
 <p>Fonte · {{row.acompanhamento.fonte}}</p><p>Confirmações · {{row.acompanhamento.confirmado}}</p><p>{{row.acompanhamento.observacoes}}</p><p>Próxima ação · {{row.acompanhamento.proxima}}</p></template>
 <p v-else>Aguardando revisão. Cadastro ativo não confirma atendimento.</p>
 <button v-if="!edit" @click="start">Registrar verificação</button>
 <form v-else @submit.prevent="save"><label>Acompanhamento<select v-model="form.etapa"><option v-for="s in steps">{{s}}</option></select></label>
 <label v-for="(title,k) in {fonte:'Fonte consultada',confirmado:'Informações confirmadas',observacoes:'Observações privadas',proxima:'Próxima ação'}">{{title}}
 <textarea maxlength="1000" v-model.trim="form[k]" :placeholder="({fonte:'Informado pelo proprietário via WhatsApp',confirmado:'Nome da unidade e endereço',observacoes:'Responsável solicitou retorno amanhã',proxima:'Agendar visita comercial'})[k]"></textarea></label>
 <p v-if="form.etapa==='Verificado'">Informe a fonte e o que foi confirmado, com ao menos três caracteres cada.</p>
 <button :disabled="busy||(form.etapa==='Verificado'&&(form.fonte.length<3||form.confirmado.length<3))">Salvar verificação</button>
 <button class="light" type="button" :disabled="busy" @click="cancel">Cancelar</button></form></section>
 <details><summary>Correspondências · {{pairs}}</summary><p v-for="c in conflicts">{{c.nome}} × {{c.anterior}} · {{c.causa}} · {{c.situacao}}</p>
 <a v-if="pairs" :href="'#/admin/conflitos?ticket='+row.id">Comparar e decidir</a></details>
 <details v-for="m in merges"><summary>Histórico de mesclagem · {{m.name}} · {{m.undone?'Desfeita':'Ativa'}}</summary>
 <p>Registro interno · {{m.source}} · {{date(m.created)}} · {{m.actor}} · {{m.reason}}</p>
 <p v-if="m.undone">{{date(m.undone)}} · {{m.undo_reason}}</p>
 <p v-if="m.followup">Conferência original · {{m.followup.etapa}} · {{m.followup.fonte}} · {{m.followup.confirmado}} · {{m.followup.autor}} · {{m.followup.data}}</p>
 <p v-for="w in (m.work||[]).filter(w=>w.kind!=='foto')">{{w.kind}} · {{w.data.canal||w.data.assunto}} · {{w.data.resumo}} · {{date(w.at_time)}} · Autor · {{w.autor||'Sem registro'}} · Responsável · {{w.owner_id}}</p>
 <a :href="'#/admin/fila?id='+m.secondary">Histórico completo da origem secundária</a> · <a :href="'#/admin/assistente?id='+m.main+'&passo=3'">Revisar no principal</a></details>
 <details><summary>Histórico individual</summary><p v-if="loading">Carregando…</p>
 <p v-for="h in history">{{date(h.data)}} · {{h.acao}} · {{h.autor}} · {{h.decisao}} {{h.classe}} {{h.resultado}} {{h.motivo}} {{h.nota}}
 <span v-if="h.verificacao">{{h.verificacao.etapa}} · {{h.verificacao.fonte}} · {{h.verificacao.confirmado}} · {{h.verificacao.observacoes}} · {{h.verificacao.proxima}}</span></p>
 <button :disabled="loading||page===1" @click="page--;load()">Mais recentes</button>
 <button :disabled="loading||history.length<15" @click="page++;load()">Mais antigos</button></details></section>`,
};
