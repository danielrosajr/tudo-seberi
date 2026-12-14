import { parseFile } from '/parse.js';
import { rpc } from './api.js';
export const Importer = {
  emits: ['refresh'],
  data: () => ({ preview: null, error: '', busy: false, confirmed: false }),
  methods: {
    async select(event) {
      this.preview = null;
      this.error = '';
      this.confirmed = false;
      const file = event.target.files[0];
      if (!file) return;
      this.busy = true;
      try {
        if (file.size > 5242880) throw Error('Limite de 5 MB.');
        this.preview = parseFile(file.name, await file.text());
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
    async apply() {
      if (!this.confirmed || this.busy || this.preview.report.errors.length) return;
      this.busy = true;
      try {
        const result = await rpc('stage_candidates', { records: this.preview.records });
        this.preview = null;
        this.$emit(
          'refresh',
          result.repeated
            ? 'Lote já importado.'
            : result.added +
                ' adicionados · ' +
                result.conflicts +
                ' conflitos · ' +
                result.skipped +
                ' repetidos',
        );
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<section class="box"><h2>Importar dados sintéticos</h2><label>CSV ou JSON · 5 MB · até 5.000 registros<input type="file" accept=".csv,.json" @change="select" :disabled="busy"></label>
 <p role="alert" v-if="error">{{error}}</p>
 <div v-if="preview"><p>{{preview.report.valid}} válidos de {{preview.report.total}} · {{preview.report.errors.length}} erros · {{preview.report.warnings.length}} alertas</p>
 <p v-for="r in preview.records.slice(0,5)">{{r.nome}} · {{r.municipio}} / {{r.uf}}</p>
 <details v-if="preview.report.errors.length+preview.report.warnings.length"><summary>Erros e possíveis conflitos no arquivo</summary>
 <p v-for="a in [...preview.report.errors,...preview.report.warnings]">Registro {{a.line}} · {{a.code}}</p></details>
 <p>Conflitos com a base serão separados na gravação.</p>
 <label><input type="checkbox" v-model="confirmed"> Confirmo que o arquivo contém apenas dados sintéticos.</label>
 <button :disabled="busy||!confirmed||!!preview.report.errors.length" @click="apply">Confirmar importação</button></div></section>`,
};
