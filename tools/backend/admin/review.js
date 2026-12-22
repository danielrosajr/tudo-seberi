import { Hint } from './hints.js';
import { rpc } from './api.js';
import { validCnpj } from '../validation.js';
const reasons = [
  'Mesmo estabelecimento confirmado com o responsável',
  'Identidade confirmada por documentação comercial',
  'Cadastro redundante confirmado em fontes diferentes',
];
const labels = {
  fantasia: 'Nome fantasia',
  razao: 'Razão social',
  cnpj: 'CNPJ',
  categoria: 'Categoria',
  subcategoria: 'Subcategoria',
  cidade: 'Município',
  unidade: 'Matriz ou filial',
  fonte: 'Fonte',
  cnae: 'CNAE',
  verificacao: 'Verificação',
  nome: 'Nome',
};
const different = (r) => !!(r.a.cnpj && r.b.cnpj && r.a.cnpj !== r.b.cnpj);
const Decisions = {
  props: ['entries', 'result', 'finished', 'editing'],
  emits: ['edit', 'remove', 'apply', 'preview'],
  computed: {
    valid() {
      return (
        this.result?.rows.filter((x) => ['Preparado', 'Correspondência registrada'].includes(x.status))
          .length || 0
      );
    },
  },
  data: () => ({ labels }),
  template: `<section class="box"><h3>{{finished?'Resultado do lote':result?'Prévia coletiva':'Decisões preparadas'}} · {{entries.length}} de 50</h3>
 <p v-if="finished">Recibo · {{result.batch}}</p>
 <div v-if="result" class="cards"><b class="box">Preparadas · {{entries.length}}</b><b class="box">{{finished?'Aplicadas':'Válidas'}} · {{valid}}</b><b class="box">Bloqueadas ou com falha · {{entries.length-valid}}</b><b class="box">{{finished?'Mantidos':'A manter'}} · {{valid}}</b><b class="box">{{finished?'Rejeitados':'A rejeitar'}} · {{valid}}</b></div>
 <p>Nenhum registro é excluído fisicamente e nenhuma empresa é publicada. Somente decisões válidas alteram os cadastros.</p>
 <article class="box" v-for="(x,i) in entries" :key="x.item.pair"><h4>Decisão {{i+1}} · {{result?.rows[i].status||'A conferir'}}</h4>
 <p class="warning" v-if="result?.rows[i].issue">⚠ {{result.rows[i].issue}}</p>
 <div class="pair"><div class="record" v-for="(s,j) in [x.kept,x.secondary]"><b>{{j?'− Rejeitar redundante':'+ Manter principal'}} · {{s.ticket===x.r.a.ticket?'A':'B'}}</b><p>{{s.nome}}</p><p>CNPJ · {{s.cnpj||'Ausente'}}</p><p>Fonte · {{s.fonte||'Ausente'}}</p><p>Dependências · {{s.dependencias.join(', ')||'Nenhuma identificada'}}</p></div></div>
 <p>Justificativa · {{x.item.reason}}</p>
 <details><summary>Referências privadas e conflitos relacionados ({{result?.rows[i].related??x.r.related}})</summary>
 <p v-for="(v,k) in result?.rows[i].refs||x.refs">{{labels[k]||k}} · {{v||'Ausente'}}</p><p v-for="pair in x.related">{{pair.nome}} × {{pair.outro}} · {{pair.resolvido?'Resolvido':'Em análise'}}</p>
 <p>As demais decisões são preservadas.</p></details>
 <template v-if="!finished"><button :disabled="editing" @click="$emit('edit',x)">Editar decisão</button><button class="light" :disabled="editing" @click="$emit('remove',i)">Retirar</button></template></article>
 <template v-if="!finished"><button v-if="!result" :disabled="editing" @click="$emit('preview')">Conferir decisões</button>
 <button v-else :disabled="editing||!valid" @click="$emit('apply')">Aplicar {{valid}} {{valid===1?'decisão válida':'decisões válidas'}}</button></template></section>`,
};
export const Assisted = {
  components: { Hint, Decisions },
  props: ['rows'],
  computed: {
    visibleRows() {
      return this.draft ? [this.draft.r] : this.rows;
    },
  },
  emits: ['dirty', 'done'],
  data: () => ({
    labels,
    reasons,
    prepared: [],
    draft: null,
    preview: null,
    busy: false,
    error: '',
    report: null,
  }),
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
    different,
    suggested(r, i) {
      return !different(r) && (i ? r.scoreB > r.scoreA : r.scoreA > r.scoreB);
    },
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
    edit(r, previous) {
      this.error = '';
      this.preview = null;
      this.report = null;
      this.draft = {
        r,
        pair: r.ticket,
        keep: previous?.item.keep || '',
        reason: previous?.reason || '',
        evidence: previous?.evidence || '',
        confirmed: false,
      };
      this.$nextTick(() => {
        const el = this.$el.querySelector('details.match');
        if (el) {
          el.open = true;
          el.scrollIntoView({ block: 'center' });
        }
      });
    },
    async run(mode, r) {
      if (this.busy) return;
      this.error = '';
      this.busy = true;
      try {
        if (mode === 'add') {
          const d = this.draft;
          const reason = d.reason + (different(r) ? ' · Evidência dos CNPJs: ' + d.evidence : '');
          const p = await rpc('resolve_pair', {
            pair: d.pair,
            choice: 'mesmo',
            keep_id: d.keep,
            fields: ['nome', 'fantasia', 'categoria', 'subcategoria', 'cnae'],
            reason,
          });
          if (
            p.a.versao !== r.a.versao ||
            p.b.versao !== r.b.versao ||
            p.a.versao_ficha !== r.a.versao_ficha ||
            p.b.versao_ficha !== r.b.versao_ficha
          ) {
            this.error = 'O cadastro mudou. Consulte novamente antes de decidir. TS-DUP-002';
            return;
          }
          const kept = d.keep === p.a.ticket ? p.a : p.b,
            secondary = kept === p.a ? p.b : p.a;
          const entry = {
            r,
            kept,
            secondary,
            refs: p.referencias,
            related: p.outros,
            evidence: d.evidence,
            reason: d.reason,
            item: { pair: d.pair, keep: d.keep, confirmed: d.confirmed, reason, token: p.token },
          };
          const index = this.prepared.findIndex((x) => x.item.pair === d.pair);
          if (index < 0) this.prepared.push(entry);
          else this.prepared.splice(index, 1, entry);
          this.draft = null;
          this.$nextTick(() =>
            this.$el.querySelector('fieldset > section')?.scrollIntoView({ block: 'start' }),
          );
          return;
        }
        const apply = mode === 'apply';
        if (apply && !confirm('Aplicar as decisões preparadas? Pares bloqueados não serão alterados.'))
          return;
        const out = await rpc('assisted_review', {
          items: this.prepared.map((x) => x.item),
          confirmation: apply ? this.preview.token : null,
        });
        if (!apply) {
          this.preview = out;
          this.$nextTick(() =>
            this.$el.querySelector('fieldset > section')?.scrollIntoView({ block: 'start' }),
          );
        } else {
          this.report = { ...out, entries: this.prepared };
          this.preview = null;
          this.prepared = [];
          this.$emit('done');
          this.$nextTick(() => this.$el.querySelector('[role=status]')?.scrollIntoView());
        }
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<section><h2>Revisão assistida</h2><Hint topic="decisao"/><p>Confirme cada identidade com evidências independentes. Nomes parecidos e raiz de CNPJ não bastam. Os pontos sugerem o principal, sem comprovar correspondência.</p>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/></p><p v-if="busy" role="status"><progress></progress> Conferindo decisões…</p>
 <Decisions role="status" v-if="report" :entries="report.entries" :result="report" finished="sim"/>
 <fieldset :disabled="busy">
 <Decisions v-if="prepared.length" :entries="prepared" :result="preview" :editing="!!draft" @edit="edit($event.r,$event)" @remove="prepared.splice($event,1);preview=null" @preview="run('preview')" @apply="run('apply')"/>
 <details class="box match" v-for="r in visibleRows" :key="r.ticket"><summary>A · {{r.a.nome}} × B · {{r.b.nome}} · {{r.label}} · {{r.related}} relacionados</summary>
 <p v-if="different(r)" class="warning">⚠ CNPJs diferentes. Registre uma evidência específica antes de confirmar a identidade.</p>
 <p>Maior pontuação sugere qual cadastro preservar. Não comprova identidade. Os campos com faixa lateral diferem.</p>
 <div class="pair"><section class="record" v-for="(s,i) in [r.a,r.b]"><h3>{{i?'B':'A'}} · {{s.nome}}</h3>
 <b v-if="suggested(r,i)" class="suggested">Principal sugerido</b>
 <dl><dt>Pontuação</dt><dd>{{i?r.scoreB:r.scoreA}} pontos</dd><dt>Motivos</dt><dd>{{factors(s)}}</dd>
 <div v-for="(title,k) in labels" :class="{diff:r.a[k]!==r.b[k]}"><dt>{{title}}</dt><dd>{{s[k]||'— Ausente'}}</dd></div>
 <dt>Vínculos</dt><dd>{{s.dependencias.join(', ')||'Nenhum identificado'}}</dd><dt>Evidências do par</dt><dd>{{r.evidence||'Ausente'}}</dd></dl></section></div>
 <template v-if="draft"><div class="pair"><label class="pick" v-for="(s,i) in [r.a,r.b]"><span><input name="principal" type="radio" v-model="draft.keep" :value="s.ticket" @change="draft.confirmed=false"> Manter {{i?'B':'A'}} · {{s.nome}} · {{s.fonte}} {{suggested(r,i)?'· Sugerido':''}}</span></label></div>
 <label v-if="different(r)">Fonte e evidência que explicam os CNPJs diferentes (mínimo 12 caracteres)<textarea maxlength="300" v-model.trim="draft.evidence" @input="draft.confirmed=false" placeholder="Ex.: Documentos das duas unidades conferidos"></textarea></label>
 <label>Justificativa rápida<select @change="draft.reason=$event.target.value;draft.confirmed=false"><option value="">Escrever</option><option v-for="x in reasons">{{x}}</option></select></label>
 <label>Justificativa<textarea :maxlength="different(r)?650:1000" v-model.trim="draft.reason" @input="draft.confirmed=false" placeholder="Ex.: Mesma unidade confirmada em visita"></textarea></label>
 <label><span><input type="checkbox" v-model="draft.confirmed"> Confirmei a identidade e a escolha do principal. Rejeitar o secundário como duplicado sem excluir os originais.</span></label>
 <button :disabled="!draft.confirmed||!draft.keep||draft.reason.length<3||(different(r)&&draft.evidence.length<12)" @click="run('add',r)">Preparar decisão</button><button @click="draft=null">Cancelar</button></template>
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
