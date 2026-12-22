import { Merge } from './merge.js';
import { evidence } from './matching.js';
import { Guide } from './guide.js';
import { Hint } from './hints.js';
import { rpc } from './api.js';
import { mask, validCnpj } from '../validation.js';
const labels = {
  nome: 'Nome de origem',
  fantasia: 'Nome fantasia',
  razao: 'Razão social',
  cnpj: 'CNPJ',
  cidade: 'Município',
  categoria: 'Categoria',
  subcategoria: 'Subcategoria',
  cnae: 'CNAE principal',
  secundarios: 'Outros CNAEs',
  unidade: 'Matriz ou filial',
  fonte: 'Origem',
  prioridade: 'Prioridade',
  cadastro: 'Situação cadastral',
  abertura: 'Abertura',
  revisao: 'Revisão',
  verificacao: 'Verificação comercial',
  ficha: 'Ficha comercial',
  publicacao: 'Publicação',
  pendencias: 'Pendências',
  nota: 'Nota privada',
  dependencias: 'Vínculos a tratar',
};
const options = {
  mesmo: [
    'Confirmar correspondência',
    'É o mesmo estabelecimento. Escolha o principal e rejeite o secundário como duplicado.',
  ],
  distintos: [
    'São distintos',
    'São estabelecimentos diferentes, mesmo com nomes parecidos ou grupo em comum.',
  ],
  investigar: ['Investigar', 'Faltam evidências. O conflito continua aberto e impede a publicação.'],
  reabrir: [
    'Reabrir conflito',
    'Desfaz esta decisão sem apagar o histórico. Se houve rejeição vinculada, ela será revertida quando seguro.',
  ],
};
const presets = [
  'Mesmo estabelecimento identificado em fontes diferentes',
  'Mesmo CNPJ confirmado',
  'Nome fantasia correspondente à razão social',
  'Matriz e filial distintas',
  'Estabelecimentos diferentes com nomes semelhantes',
  'Endereços comerciais diferentes',
  'Informações insuficientes',
  'Necessita confirmação do proprietário',
  'Cadastro redundante',
];
export const Conflicts = {
  components: { Guide, Hint, Merge },
  props: ['guided','row', 'previous', 'next', 'position', 'total'],
  emits: ['close', 'step', 'done','merged'],
  data: () => ({
    merging:false, labels,
    options,
    presets,
    info: null,
    busy: false,
    error: '',
    choice: '',
    keep: null,
    fields: [],
    reason: '',
    evidence: '',
    preview: null,
    advance: true,
  }),
  computed: {
    similarity() {
      return evidence({...this.info.a,comercial:this.info.a.ficha},{...this.info.b,comercial:this.info.b.ficha});
    },
    sides() {
      return [this.info.a, this.info.b];
    },
    other() {
      return this.sides.find((x) => x.ticket !== this.keep);
    },
    picked() {
      return this.sides.find((x) => x.ticket === this.keep);
    },
    suggested() {
      if (
        this.sides.some((x) => !x.ticket) ||
        (this.sides.every((x) => x.cnpj) && this.info.a.cnpj !== this.info.b.cnpj)
      )
        return '';
      const scores = this.sides.map(
        (x) =>
          (validCnpj(x.cnpj || '') ? 5 : 0) +
          (x.cadastro === '02' && x.razao ? 2 : 0) +
          (x.verificacao === 'Verificado' ? 8 : 0) +
          (x.ficha ? 6 : 0) +
          (x.fantasia ? 2 : 0) +
          (x.cnae ? 1 : 0) +
          (x.dependencias?.length ? 3 : 0),
      );
      return scores[0] === scores[1] ? '' : scores[0] > scores[1] ? 'A' : 'B';
    },
    different() {
      return this.info?.a.cnpj && this.info.b.cnpj && this.info.a.cnpj !== this.info.b.cnpj;
    },
    ready() {
      if (this.choice === 'mesmo' && this.different && this.evidence.trim().length < 12) return false;
      return this.reason.trim().length >= 3 && (this.choice !== 'mesmo' || this.keep);
    },
  },
  mounted() {
    this.origin=location.hash;
    window.addEventListener('hashchange',this.guard,true);
    this.$refs.dialog.showModal();
    this.run('consultar');
    window.addEventListener('beforeunload', this.unload);
  },
  beforeUnmount() {
    window.removeEventListener('hashchange',this.guard,true);
    window.removeEventListener('beforeunload', this.unload);
  },
  methods: {
    guard(e){
      if(!this.merging&&!this.choice)return;
      if(this.busy||!confirm('Descartar a seleção de mesclagem sem gravar?')){
        e.stopImmediatePropagation(); history.replaceState(null,'',this.origin);
      }
    },
    unload(e) {
      if (this.merging || this.choice || this.busy) {
        e.preventDefault();
        e.returnValue = true;
      }
    },
    leave(step) {
      if (!this.busy && ((!this.choice && !this.merging) || confirm('Descartar a decisão ainda não salva?')))
        this.$emit(step ? 'step' : 'close', step);
    },
    value(side, k) {
      const v = side[k];
      return Array.isArray(v)
        ? v.join(' · ') || 'Nenhum'
        : v
          ? k === 'cnpj'
            ? mask(k, v)
            : k === 'cadastro' && v === '02'
              ? 'Ativa na fonte'
              : v
          : 'Não informado';
    },
    state(k) {
      const [a, b] = this.sides.map((s) => this.value(s, k));
      return [a, b].includes('Não informado') ? 'ausente' : a === b ? 'igual' : 'diferente';
    },
    async run(mode) {
      if (this.busy) return;
      this.busy = true;
      this.error = '';
      try {
        const result = await rpc('resolve_pair', {
          pair: this.row.id,
          choice: mode === 'consultar' ? mode : this.choice,
          keep_id: this.keep,
          fields: this.fields,
          reason:
            this.reason.trim() +
            (this.choice === 'mesmo' && this.different
              ? ' · Evidência dos CNPJs: ' + this.evidence.trim()
              : ''),
          confirmation: mode === 'apply' ? this.preview.token : null,
        });
        if (mode === 'apply' && this.choice==='mesmo' && this.guided) this.$emit('merged',{main:this.keep,done:'merge'});
        else if (mode === 'apply') this.$emit('done', this.advance);
        else if (mode === 'consultar') this.info = result;
        else {
          this.info = result;
          this.preview = result;
        }
      } catch (e) {
        this.error = e.message;
        this.preview = null;
      } finally {
        this.busy = false;
        this.$nextTick(() =>
          this.$refs.dialog
            ?.querySelector(this.error ? '[role=alert]' : '.decision')
            ?.scrollIntoView({ block: 'nearest' }),
        );
      }
    },
  },
  template: `<dialog class="conflicts" ref="dialog" @cancel.prevent="leave(0)" aria-label="Comparar candidatos">
 <div class="line"><h2>Comparação {{position}} de {{total}}</h2><button class="light" :disabled="busy" @click="leave(0)">Fechar</button></div>
 <Guide compact="yes" page="conflitos"/>
 <Merge v-if="merging" :resolved="info.resolvido" :pair="row.id" @busy="busy=$event" @return="$emit('merged',$event)" @cancel="merging=false;preview=null;choice=''"/>
 <template v-else><Hint topic="decisao"/>
 <div class="line"><button :disabled="busy||!previous" @click="leave(-1)">← Anterior</button><button :disabled="busy||!next" @click="leave(1)">Próximo conflito →</button></div>
 <p role="alert" v-if="error">{{error}} <Correction :message="error"/></p><p role="status" v-if="busy">Aguarde…</p>
 <template v-if="info">
 <button v-if="info.a.ticket&&(!info.resolvido||info.principal)" @click="merging=true">Central de mesclagem</button>
 <p><b>Por que comparar?</b> {{info.evidencia}}. Nomes e raiz de CNPJ iguais não comprovam identidade.</p>
 <p v-if="similarity">Confiança na semelhança · {{similarity.level}} · {{similarity.reasons.join(' · ')}}</p>
 <p v-if="info.principal"><b>Principal mantido · {{info.principal===info.a.ticket?'A':'B'}}</b> · {{sides.find(s=>s.ticket===info.principal)?.nome}}. O outro registro foi rejeitado como duplicado.</p>
 <p v-if="info.motivo">Última decisão · {{info.motivo}} · {{new Date(info.data).toLocaleString('pt-BR')}}</p>
 <div class="pair heads"><strong v-for="(side,i) in sides">{{i?'B':'A'}} · {{side.nome}} {{info.principal&&side.ticket===info.principal?'· Principal':''}}</strong></div>
 <div v-for="(title,k) in labels" :class="['difference',state(k)]" v-show="sides.some(s=>s[k]?.length)">
 <small>{{title}} · {{state(k)}}</small><div class="pair"><span v-for="side in sides">{{value(side,k)}}</span></div></div>
 <details><summary>Outros conflitos relacionados ({{info.outros.length}})</summary><p v-for="r in info.outros">{{r.nome}} × {{r.outro}} · {{r.resolvido?'Resolvido':'Em aberto'}}</p></details>
 <p v-if="!info.a.ticket">A entrada A não gerou candidato independente. Não é possível rejeitá-la como se fosse outra ficha.</p>
 <template v-if="!choice"><section v-for="(option,key) in options" v-show="info.resolvido===(key==='reabrir')" class="box">
 <button :disabled="busy||(key==='mesmo'&&!info.a.ticket)" @click="choice=key">{{option[0]}}</button><p>{{option[1]}}</p></section></template>
 <section v-else class="decision box">
 <h3>{{options[choice][0]}}</h3>
 <template v-if="!preview"><template v-if="choice==='mesmo'">
 <p v-if="suggested">Sugestão · {{suggested}} tem maior peso de identificação e vínculos. Verificação vale 8, ficha 6, CNPJ válido 5, vínculos 3, razão social ativa e fantasia 2 cada e CNAE 1. Confira a origem antes de decidir.</p>
 <label v-if="different" class="warning">CNPJs diferentes. Documente a fonte e por que identificam o mesmo estabelecimento (mínimo 12 caracteres).<textarea maxlength="300" v-model="evidence" placeholder="Ex.: Documento conferido com a loja"></textarea></label>
 <label class="pick" v-for="(s,i) in sides"><span><input type="radio" v-model="keep" :value="s.ticket" @change="fields=[]"> Manter {{i?'B':'A'}} · {{s.nome}} · {{s.fonte}}</span></label>
 <template v-if="keep"><h3>Referências privadas opcionais</h3>
 <label v-for="k in ['fantasia','nome','categoria','subcategoria','cnae']" v-show="other[k]"><input type="checkbox" :value="k" v-model="fields">{{labels[k]}} · {{other[k]}}</label></template></template>
 <label>Motivo rápido<select @change="reason=$event.target.value"><option value="">Escrever justificativa</option><option v-for="p in presets">{{p}}</option></select></label>
 <label>Justificativa obrigatória<textarea v-model="reason" :maxlength="different?650:1000" placeholder="Ex.: Solicitação registrada pela loja"></textarea></label>
 <button :disabled="busy||!ready" @click="run('preview')">Conferir prévia</button>
 <button class="light" :disabled="busy" @click="choice='';reason='';fields=[];keep=null">Voltar</button></template>
 <template v-else><h3>Prévia da decisão</h3>
 <p v-if="picked">Manter <b>{{picked.nome}}</b> · {{picked.fonte}}. Rejeitar como duplicado <b>{{other.nome}}</b> · {{other.fonte}}.</p>
 <p v-for="(v,k) in preview.referencias">{{labels[k]}} · {{v}} · referência privada não verificada.</p>
 <p v-if="preview.recuperar">O secundário voltará à fila de pendentes. As referências ficarão apenas no histórico.</p>
 <p>{{options[choice][1]}} Os demais dados ficam nas fontes originais. Nenhum CNPJ será substituído. Nenhuma ficha será publicada.</p>
 <p>Fichas vinculadas · {{info.a.ficha||'Nenhuma'}} / {{info.b.ficha||'Nenhuma'}}. Outros pares preservados · {{info.outros.length}}.</p>
 <p>Motivo · {{reason}} {{choice==="mesmo"?evidence:""}}</p><section role="alert" v-if="preview.bloqueio"><p>{{preview.bloqueio}} Nada foi salvo.</p>
 <template v-if="other&&choice==='mesmo'"><p>Secundário · {{other.nome}} · {{other.revisao}}. Vínculos · {{other.dependencias.join(' · ')||'Nenhum'}}.</p>
 <button @click="merging=true">Resolver com histórico preservado</button></template></section>
 <label><input type="checkbox" v-model="advance"> Continuar revisando</label>
 <button :disabled="busy||!!preview.bloqueio" @click="run('apply')">Confirmar decisão</button>
 <button class="light" :disabled="busy" @click="preview=null">Alterar prévia</button></template></section>
 </template></template></dialog>`,
};
