import { rpc } from './api.js';
import { validCnpj } from '../validation.js';
const reasons = [
  'Mesmo estabelecimento confirmado com o responsável',
  'Identidade confirmada por documentação comercial',
  'Cadastro redundante confirmado em fontes diferentes',
];
export const Assisted = {
  props: ['rows'],
  emits: ['dirty', 'done'],
  data: () => ({ reasons, prepared: [], draft: null, preview: null, busy: false, error: '', report: null }),
  watch: {
    draft() {
      this.signal();
    },
    prepared: {
      deep: true,
      handler() {
        this.signal();
      },
    },
  },
  methods: {
    signal() {
      this.$emit('dirty', !!this.draft || this.prepared.length > 0);
    },
    factors(s) {
      return (
        [
          s.verificacao === 'Verificado' && 'verificação +8',
          s.ficha && 'ficha +6',
          validCnpj(s.cnpj || '') && 'CNPJ válido +5',
          s.dependencias.length && 'vínculos +3',
          s.cadastro === '02' && s.razao && 'razão ativa +2',
          s.fantasia && 'fantasia +2',
          s.cnae && 'CNAE +1',
        ]
          .filter(Boolean)
          .join(' · ') || 'Sem evidência pontuada'
      );
    },
    edit(r) {
      this.error = '';
      this.preview = null;
      this.report = null;
      this.draft = { pair: r.ticket, keep: '', reason: '', confirmed: false };
    },
    async run(mode, r) {
      if (this.busy) return;
      this.error = '';
      this.busy = true;
      try {
        if (mode === 'add') {
          const d = this.draft;
          const p = await rpc('resolve_pair', {
            pair: d.pair,
            choice: 'mesmo',
            keep_id: d.keep,
            fields: ['nome', 'fantasia', 'categoria', 'subcategoria', 'cnae'],
            reason: d.reason,
          });
          if (p.a.versao !== r.a.versao || p.b.versao !== r.b.versao) {
            this.error = 'O cadastro mudou. Consulte novamente antes de decidir. TS-DUP-002';
            return;
          }
          const kept = d.keep === p.a.ticket ? p.a : p.b,
            secondary = kept === p.a ? p.b : p.a;
          this.prepared.push({
            item: { ...d, token: p.token },
            label: kept.nome + ' · ' + kept.fonte + ' → rejeitar ' + secondary.nome + ' · ' + secondary.fonte,
          });
          this.draft = null;
          return;
        }
        const apply = mode === 'apply';
        if (apply && !confirm('Aplicar as decisões preparadas? Pares bloqueados não serão alterados.'))
          return;
        const out = await rpc('assisted_review', {
          items: this.prepared.map((x) => x.item),
          confirmation: apply ? this.preview.token : null,
        });
        if (!apply) this.preview = out;
        else {
          this.report = { ...out, labels: this.prepared.map((x) => x.label) };
          this.preview = null;
          this.prepared = [];
          this.$emit('done');
        }
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<section><h2>Revisão assistida</h2><p>Confirme cada identidade com evidências independentes. Nomes parecidos e raiz de CNPJ não bastam. Os pontos sugerem o principal, sem comprovar correspondência.</p>
 <p v-if="error" role="alert">{{error}}</p><p v-if="busy" role="status"><progress></progress> Conferindo decisões…</p>
 <div class="box" v-if="report"><h3>Resultado · {{report.batch}}</h3><p v-for="(x,i) in report.rows">{{report.labels[i]}} · {{x.status}} {{x.issue}}</p></div>
 <fieldset :disabled="busy"><section v-if="prepared.length" class="box"><h3>{{preview?'Prévia coletiva':'Decisões preparadas'}} · {{prepared.length}} de 50</h3>
 <p v-for="(x,i) in prepared">Manter {{x.label}} · {{x.item.reason}} <span v-if="preview"> · {{preview.rows[i].status}} {{preview.rows[i].issue}} · demais conflitos preservados {{preview.rows[i].related}} · referências privadas {{Object.values(preview.rows[i].refs||{}).join(' · ')}}</span>
 <button class="light" @click="prepared.splice(i,1);preview=null">Retirar</button></p>
 <button v-if="!preview" :disabled="!!draft" @click="run('preview')">Conferir decisões</button>
 <button v-else :disabled="!!draft||!preview.rows.some(x=>x.status==='Preparado')" @click="run('apply')">Confirmar decisões preparadas</button></section>
 <details class="box" v-for="r in rows" :key="r.ticket"><summary>{{r.a.nome}} × {{r.b.nome}} · {{r.label}} · {{r.related}} relacionados</summary>
 <p>{{r.evidence}} · {{r.keep?'Sugestão de principal · '+r.keep:'Pontuações iguais'}} </p>
 <div class="pair"><div v-for="(s,i) in [r.a,r.b]"><b>{{i?'B':'A'}} · {{s.nome}} · {{i?r.scoreB:r.scoreA}} pontos</b><p>{{factors(s)}}</p>
 <p>{{s.fonte}} · {{s.razao}} · {{s.fantasia}} · {{s.cnpj||'Sem CNPJ'}} · {{s.unidade}} · {{s.cidade}} · {{s.categoria}} · {{s.cnae}}</p><p>{{s.dependencias.join(' · ')||'Sem vínculos identificados'}}</p></div></div>
 <template v-if="draft?.pair===r.ticket"><label v-for="(s,i) in [r.a,r.b]"><span><input type="radio" v-model="draft.keep" :value="s.ticket" @change="draft.confirmed=false"> Manter {{i?'B':'A'}} · {{s.nome}}</span></label>
 <label>Justificativa rápida<select @change="draft.reason=$event.target.value;draft.confirmed=false"><option value="">Escrever</option><option v-for="x in reasons">{{x}}</option></select></label>
 <label>Justificativa<textarea maxlength="1000" v-model.trim="draft.reason" @input="draft.confirmed=false"></textarea></label>
 <label><span><input type="checkbox" v-model="draft.confirmed"> Confirmei a identidade e a escolha do principal. Rejeitar o secundário como duplicado sem excluir os originais.</span></label>
 <button :disabled="!draft.confirmed||!draft.keep||draft.reason.length<3" @click="run('add',r)">Preparar decisão</button><button @click="draft=null">Cancelar</button></template>
 <button v-else :disabled="!!draft||!r.a.ticket||prepared.length>=50||prepared.some(x=>x.item.pair===r.ticket)" @click="edit(r)">Revisar correspondência</button>
 </details></fieldset></section>`,
};
export const Reports = {
  data: () => ({ batches: [], batch: null, rows: [], total: 0, num: 1, page: 1, error: '', busy: false }),
  methods: {
    async show(batch = null, page = 1) {
      if (this.busy) return;
      this.busy = true;
      this.error = '';
      try {
        const data = await rpc('batch_reports', { batch: batch?.id || null, page_no: page });
        this.batch = batch;
        if (batch) {
          this.rows = data.rows;
          this.total = data.total;
          this.num = page;
        } else {
          this.page = page;
          this.batches = data;
        }
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
    async undo(r) {
      const reason = prompt('Motivo para devolver o candidato à fila de pendentes');
      if (!reason?.trim() || this.busy) return;
      this.busy = true;
      try {
        const args = { batch: this.batch.id, person: r.ticket, reason };
        const v = await rpc('undo_approval', args);
        if (!confirm('Devolver ' + r.name + ' à fila de pendentes sem apagar o histórico?')) return;
        await rpc('undo_approval', { ...args, confirmation: v.token });
        this.error = 'Aprovação revertida. Consulte o novo recibo.';
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<details class="box" @toggle="$event.target.open&&show()"><summary>Relatórios e recuperação de aprovações</summary>
 <p role="status">{{error}}</p><progress v-if="busy"></progress>
 <template v-if="!batch"><button class="box" v-for="b in batches" @click="show(b)">{{b.operation}} · {{new Date(b.at_time).toLocaleString('pt-BR')}} · lote {{b.id}} · responsável {{b.actor}}</button>
 <p v-if="!busy&&!batches.length">Nenhum lote registrado.</p>
 <button :disabled="page===1" @click="show(null,page-1)">Lotes anteriores</button><button :disabled="batches.length<25" @click="show(null,page+1)">Mais lotes</button></template>
 <template v-else><button @click="show(null,page)">Voltar aos lotes</button>
 <p>{{batch.operation}} · {{batch.id}} · {{new Date(batch.at_time).toLocaleString('pt-BR')}} · {{batch.actor}}</p>
 <p v-for="r in rows">{{r.name}} {{r.other}} · {{r.status||'Correspondência'}} · {{r.reason}} {{r.issue}} <button v-if="r.approved" :disabled="busy" @click="undo(r)">Revisar reversão</button></p>
 <button :disabled="num===1" @click="show(batch,num-1)">Voltar página</button><button :disabled="num*25>=total" @click="show(batch,num+1)">Mais registros</button></template></details>`,
};
