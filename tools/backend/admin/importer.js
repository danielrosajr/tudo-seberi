import {failure} from './support.js';
import { parseFile, syntheticOnly } from '/parse.js';
import { mask } from '../validation.js';
import { list, rpc } from './api.js';
export const Importer = {
  emits: ['refresh'],
  data: () => ({ page: 1, preview: null, error: '', busy: false, confirmed: false }),
  methods: {
    mask,
    async select(event) {
      this.page = 1;
      this.preview = null;
      this.error = '';
      this.confirmed = false;
      const file = event.target.files[0];
      if (!file) return;
      this.busy = true;
      try {
        if (file.size > 5242880) throw Error('Limite de 5 MB.');
        const preview = parseFile(file.name, await file.text(), {}, true);
        const allowed = new Set();
        for (let page = 1; ; page++) {
          const { rows, total } = await list('categorias', { size: 100 }, page);
          for (const row of rows) allowed.add(row.nome);
          if (!rows.length || page * 100 >= total) break;
        }
        preview.unknown = [
          ...new Set(preview.records.map((r) => r.categoria).filter((c) => c && !allowed.has(c))),
        ];
        preview.private = !syntheticOnly(preview.records);
        this.preview = preview;
      } catch (e) {
        this.error = failure({code:'TS605'},400,'import').message;
      } finally {
        this.busy = false;
      }
    },
    async apply() {
      if (
        this.preview.private ||
        this.preview.unknown.length ||
        !this.confirmed ||
        this.busy ||
        this.preview.report.errors.length
      )
        return;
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
 <p role="alert" v-if="error">{{error}} <Correction :message="error"/></p>
 <div v-if="preview"><p>{{preview.report.valid}} válidos de {{preview.report.total}} · {{preview.report.errors.length}} erros · {{preview.report.warnings.length}} alertas</p>
 <p v-if="preview.private" role="alert">Campos fora do contrato sintético. Carga cadastral somente pela ferramenta local protegida.</p>
 <p v-if="preview.unknown.length" role="alert">Mapeie as categorias antes de importar · {{preview.unknown.join(', ')}}</p>
 <p v-for="r in preview.records.slice((page-1)*25,page*25)">{{r.nome}} · {{r.municipio}} / {{r.uf}} · {{r.categoria||'Sem categoria'}} · {{r.prioridade||'Sem prioridade'}} · {{r.origem||'Sem fonte'}} · {{r.cnpj?mask('cnpj',r.cnpj):'Sem CNPJ'}}</p>
 <div class="line" v-if="preview.records.length>25"><button :disabled="page===1" @click="page--">Voltar na prévia</button> Página {{page}} <button :disabled="page*25>=preview.records.length" @click="page++">Avançar na prévia</button></div>
 <details v-if="preview.report.errors.length+preview.report.warnings.length"><summary>Erros e possíveis conflitos no arquivo</summary>
 <p v-for="a in [...preview.report.errors,...preview.report.warnings]">Registro {{a.line}} · {{a.code}}</p></details>
 <p>Conflitos com a base serão separados na gravação.</p>
 <label><input type="checkbox" v-model="confirmed"> Confirmo que o arquivo contém apenas dados sintéticos.</label>
 <button :disabled="busy||preview.private||!!preview.unknown.length||!confirmed||!!preview.report.errors.length" @click="apply">Confirmar importação</button></div></section>`,
};
