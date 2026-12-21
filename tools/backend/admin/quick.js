import { Hint } from './hints.js';
import { Field } from './field.js';
import { days, validate } from './profile.js';
import { canonical, mask, problem } from '../validation.js';
const fields = {
  'Nome comercial': 'nome',
  Descrição: 'descricao',
  Telefone: 'telefone',
  WhatsApp: 'whatsapp',
  'E-mail': 'email',
  Site: 'site',
  Instagram: 'instagram',
  Facebook: 'facebook',
  Endereço: 'endereco',
  CEP: 'cep',
  Horários: 'horarios',
};
export function destination(r, k) {
  const section = ['Produtos', 'Serviços'].includes(k)
    ? 'ofertas'
    : ['Logotipo', 'Fotografias'].includes(k)
      ? 'imagens'
      : k === 'Atendimento'
        ? 'perfil'
        : '';
  return (
    '#/admin/' +
    (r.listing_id ? 'fichas?id=' + encodeURIComponent(r.listing_id) : 'fila?id=' + r.ticket) +
    (section ? '&secao=' + section : '')
  );
}
export const Quick = {
  components: { Hint, Field },
  props: ['review', 'busy'],
  emits: ['save', 'cancel'],
  data() {
    const { r, k } = this.review,
      key = fields[k],
      current = k === 'Nome fantasia' ? r.fantasia : r.values?.[key];
    return {
      key,
      days,
      current,
      value: key === 'horarios' ? { ...current } : mask(key, current || ''),
      editing: false,
      status: 'Não verificada',
      source: '',
    };
  },
  watch: {
    value: {
      deep: true,
      handler() {
        this.status = 'Não verificada';
      },
    },
  },
  computed: {
    editable() {
      const r = this.review.r;
      return this.key && r.listing_id && !r.publicar && !r.archived && r.state === 'aprovado';
    },
    absent() {
      return this.review.r.missing.includes(this.review.k);
    },
    invalid() {
      if (!this.editing) return false;
      if (this.key === 'horarios')
        return !Object.values(this.value).some(Boolean) || days.some((d) => validate(d, this.value[d]));
      return !!(problem(this.key, this.value, true) || this.issue);
    },
    issue() {
      return ['facebook', 'instagram', 'email'].includes(this.key) ? validate(this.key, this.value) : '';
    },
    display() {
      return this.key === 'horarios'
        ? Object.entries(this.current || {})
            .filter(([, v]) => v)
            .map(([d, v]) => d + ' · ' + v)
            .join(' / ')
        : this.current;
    },
  },
  methods: {
    validate,
    destination,
    submit() {
      if (this.invalid || this.busy) return;
      const v = !this.editing
        ? undefined
        : this.key === 'horarios'
          ? this.value
          : canonical(['instagram', 'facebook'].includes(this.key) ? 'site' : this.key, this.value);
      this.$emit('save', {
        status: this.status,
        source: this.source,
        ...(this.editing ? { new_value: v } : {}),
      });
    },
  },
  template: `<form class="box" @submit.prevent="submit"><fieldset :disabled="busy"><h3>{{review.r.nome}} · {{review.k}}</h3><Hint topic="avaliacao"/>
 <p v-if="key||review.k==='Nome fantasia'">Valor atual · {{display||'Ausente'}}</p>
 <p v-if="review.r.checks?.[review.k]">Última fonte · {{review.r.checks[review.k].source}} · {{new Date(review.r.checks[review.k].date).toLocaleString('pt-BR')}}</p>
 <p v-if="!review.r.listing_id">Sem ficha comercial. {{review.r.state==='aprovado'?'Crie um rascunho pelo candidato.':'Revise a aprovação antes de criar o rascunho.'}}</p>
 <p v-else-if="review.r.publicar||review.r.archived">Ficha publicada ou arquivada. Revise as alterações diretamente na ficha.</p>
 <p v-if="review.k==='Nome fantasia'">Dado de origem. Use Nome comercial para editar o rascunho.</p>
 <button v-if="!editable" type="button" @click="$emit('cancel',destination(review.r,review.k))">{{review.r.listing_id?'Abrir ficha · '+review.k:'Abrir candidato'}}</button>
 <label v-if="editable"><input type="checkbox" v-model="editing" @change="status='Não verificada'">{{absent?'Adicionar informação encontrada':'Editar informação'}}</label>
 <template v-if="editing"><p>Use somente dados comerciais autorizados. Preencher mantém a ficha em rascunho. Confirme a veracidade separadamente.</p>
 <template v-if="key==='horarios'"><p>Exemplo · 08:00-12:00, 14:00-18:00</p><Field v-for="d in days" :name="d" :label="d" v-model="value[d]" :choices="['Fechado','Agendamento']" :error="validate(d,value[d])"/></template>
 <Field v-else :required="true" :name="key" :label="review.k" v-model="value" :error="issue"/></template>
 <label>Situação da verificação<select v-model="status"><option>Não verificada</option><option value="Nova pesquisa">Solicitar nova pesquisa</option><template v-if="absent&&!editing"><option>Não existe</option><option>Não se aplica</option></template><option v-else>Confirmada</option></select></label>
 <label>Fonte consultada e evidência privada<input v-model.trim="source" maxlength="300" required placeholder="Ex.: Informado pelo proprietário via WhatsApp"></label>
 <button :disabled="invalid||source.length<3">{{editing?'Salvar valor e avaliação':'Registrar avaliação'}}</button><button type="button" @click="$emit('cancel')">Cancelar</button></fieldset></form>`,
};
