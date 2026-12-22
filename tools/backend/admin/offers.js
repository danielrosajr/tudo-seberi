import { Hint } from './hints.js';
import { Field } from './field.js';
import { list, rpc } from './api.js';
import { problem, clean } from '../validation.js';
export const Offers = {
  components: { Hint, Field },
  props: ['listing'],
  emits: ['dirty', 'changed'],
  data: () => ({ q: '', page: 1, rows: [], total: 0, busy: false, error: '', form: null }),
  computed: {
    invalid() {
      return (
        !this.form ||
        problem('nome', this.form.nome, true) ||
        this.form.nome.includes('|') ||
        problem('descricao', this.form.descricao)
      );
    },
  },
  mounted() {
    this.load();
  },
  methods: {
    async load() {
      this.busy = true;
      try {
        const result = await list('ofertas', { listing_id: this.listing, q: this.q }, this.page);
        this.rows = result.rows;
        this.total = result.total;
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
    edit(row) {
      this.form = row
        ? { ...row, descricao: row.descricao || '' }
        : { nome: '', kind: 'produto', descricao: '' };
      this.$emit('dirty', true);
    },
    discard() {
      if (confirm('Descartar edição da oferta?')) this.cancel();
    },
    cancel() {
      this.form = null;
      this.$emit('dirty', false);
    },
    async save(row) {
      if (
        this.busy ||
        (!row && this.invalid) ||
        !confirm((row ? 'Remover oferta?' : 'Salvar oferta?') + ' A ficha voltará a rascunho.')
      )
        return;
      this.busy = true;
      this.error = '';
      try {
        const data = row || this.form;
        await rpc('panel_write', {
          operation: row ? 'remover' : 'oferta',
          entry: { ...data, nome: clean(data.nome), listing_id: this.listing },
        });
        this.cancel();
        this.$emit('changed');
        this.page = 1;
        await this.load();
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<section class="box"><h3>Produtos e serviços</h3><Hint topic="ofertas"/>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/></p>
 <form v-if="form" @submit.prevent="save()">
 <label>Tipo<select v-model="form.kind"><option value="produto">Produto</option><option value="servico">Serviço</option></select></label>
 <Field name="nome" label="Nome da oferta" :required="true" v-model="form.nome" :error="form.nome.includes('|')?'Remova a barra vertical.':''"/>
 <Field name="descricao" label="Descrição da oferta" v-model="form.descricao"/>
 <p v-if="invalid">Confira nome e descrição antes de salvar.</p>
 <div class="actions"><button :disabled="busy||!!invalid">Salvar oferta</button><button type="button" class="light" :disabled="busy" @click="discard">Cancelar</button></div></form>
 <template v-else>
 <form class="actions" @submit.prevent="page=1;load()"><label>Pesquisar ofertas<input type="search" v-model="q" placeholder="Ex.: Aurora"></label><button :disabled="busy">Buscar</button></form>
 <p>{{total}} ofertas</p><div v-for="o in rows"><p>{{o.nome}} · {{o.kind==='produto'?'Produto':'Serviço'}} · {{o.descricao}}</p>
 <div class="actions"><button :disabled="busy" @click="edit(o)">Editar oferta</button><button :disabled="busy" class="light" @click="save(o)">Remover</button></div></div>
 <div class="line"><button :disabled="busy" @click="edit()">Adicionar oferta</button>
 <template v-if="total>15"><button :disabled="busy||page===1" @click="page--;load()">Anterior</button><button :disabled="busy||page*15>=total" @click="page++;load()">Próxima</button></template></div></template></section>`,
};
