import { Hint } from './hints.js';
import { mask, problem, canonical, limits, states } from '../validation.js';
export const Field = {
  components: { Hint },
  props: ['name', 'label', 'required', 'modelValue', 'options', 'choices', 'error', 'helpTopic'],
  emits: ['update:modelValue'],
  data: () => ({ seen: false, limits, states }),
  computed: {
    issue() {
      return this.error || problem(this.name, this.modelValue, this.required);
    },
    inputMode() {
      return ['telefone', 'whatsapp'].includes(this.name)
        ? 'tel'
        : this.name === 'cep'
          ? 'numeric'
          : this.name === 'site'
            ? 'url'
            : this.name === 'email'
              ? 'email'
              : 'text';
    },
    attrs() {
      return {
        name: this.name,
        autocomplete: {
          email: 'username',
          municipio: 'address-level2',
          cep: 'postal-code',
          telefone: 'tel',
          site: 'url',
        }[this.name],
        required: this.required,
        'aria-invalid': !!(this.seen && this.issue),
        'aria-describedby': 'hint-' + this.name,
      };
    },
  },
  methods: {
    example(name){
      return ({nome:'Aurora',municipio:'Vila Exemplo',cep:'00000-000',endereco:'Rua Exemplo, 25',
        telefone:'(00) 3000-0000',whatsapp:'(00) 90000-0000',site:'https://loja.example',
        descricao:'Padaria com retirada no balcão',nota:'Confirmar horário na visita',palavras_chave:'pães, bolos',
        bairro:'Linha Aurora',numero:'S/N',complemento:'Sala 2',link:'https://loja.example/cardapio',
        pagamentos:'Pix e dinheiro',email:'loja@example.com',instagram:'https://instagram.com/loja_exemplo',facebook:'https://facebook.com/loja_exemplo'
      })[name] || (this.choices?'08:00-12:00':'Exemplo fictício');
    },
    change(e) {
      this.seen = true;
      const v = mask(this.name, e.target.value);
      e.target.value = v;
      this.$emit('update:modelValue', v);
    },
    blur(e) {
      this.seen = true;
      if (!this.issue && this.name === 'site')
        this.$emit('update:modelValue', canonical(this.name, e.target.value));
    },
  },
  template: `<div><label><span>{{label}}<span v-if="required" aria-hidden="true"> *</span></span>
 <select v-if="options||name==='uf'" v-bind="attrs" :value="modelValue" @change="change" @blur="blur"><option value="">Selecione</option><option v-for="o in options||states" :value="o.id||o">{{o.nome||o}}</option></select>
 <textarea :placeholder="example(name)" v-else-if="['descricao','nota','palavras_chave'].includes(name)" v-bind="attrs" :value="modelValue" @input="change" @change="change" @blur="blur"></textarea>
 <input v-else :placeholder="example(name)" v-bind="attrs" :list="choices?'list-'+name:null" :inputmode="inputMode" :value="modelValue" @input="change" @change="change" @blur="blur">
 </label><Hint :topic="helpTopic || name" field="yes" :required="required"/>
 <datalist v-if="choices" :id="'list-'+name"><option v-for="item in choices" :value="item"></option></datalist>
 <small :id="'hint-'+name" aria-live="polite"><span v-if="seen&&issue" class="issue">{{label}} · {{issue}}</span>
 <span v-else-if="name==='site'">Adicionamos HTTPS. A validação não confirma que o site existe.</span>
 <span v-if="['descricao','nota','palavras_chave'].includes(name)"> {{[...modelValue].length}} / {{limits[name]}}</span></small></div>`,
};
