import { Hint } from './hints.js';
import { list, rpc } from './api.js';
export const Batch = {
  components: { Hint },
  props: ['tickets'],
  emits: ['refresh'],
  data: () => ({ action: 'classificar', detail: '', preview: null, busy: false, error: '', categories: [] }),
  watch: {
    tickets() {
      this.preview = null;
    },
  },
  async mounted() {
    try {
      for (let page = 1; ; page++) {
        const { rows, total } = await list('categorias', { size: 100 }, page);
        this.categories.push(...rows);
        if (!rows.length || this.categories.length >= total) break;
      }
    } catch (e) {
      this.error = e.message;
    }
  },
  methods: {
    async run() {
      if (this.busy) return;
      const apply = !!this.preview;
      if (apply && !confirm('Confirmar ' + this.action + ' para todos os candidatos da prévia?')) return;
      this.busy = true;
      this.error = '';
      try {
        const result = await rpc('review_batch', {
          tickets: this.tickets,
          action_name: this.action,
          detail: this.detail,
          confirmation: this.preview?.token ?? null,
        });
        if (apply) this.$emit('refresh', result.total + ' candidatos atualizados.');
        else this.preview = result;
      } catch (e) {
        this.error = e.message;
        this.preview = null;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<section class="box"><h2>{{tickets.length}} selecionados nesta página</h2><Hint topic="lote"/>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/></p>
 <div v-if="!preview" class="filters">
 <label>Operação<select :disabled="busy" v-model="action" @change="detail=''"><option value="classificar">Classificar</option><option value="rejeitar">Rejeitar</option></select></label>
 <label v-if="action==='classificar'">Categoria<select v-model="detail" :disabled="busy"><option value="">Selecione</option><option v-for="c in categories" :value="c.id">{{c.nome}}</option></select></label>
 <label v-else>Justificativa (3 a 500 caracteres)<textarea maxlength="500" v-model.trim="detail" :disabled="busy" placeholder="Ex.: Cadastro fora da região"></textarea></label></div>
 <template v-else><h3>Prévia · {{action}} · {{preview.destino}}</h3><p v-for="r in preview.rows">{{r.nome}} · {{r.cidade}} · {{r.categoria||'Sem categoria'}}</p>
 <button :disabled="busy" class="light" @click="preview=null">Voltar</button></template>
 <button :disabled="busy||!detail||(action==='rejeitar'&&detail.length<3)" @click="run">{{busy?'Aguarde…':preview?'Confirmar lote':'Ver prévia'}}</button></section>`,
};
