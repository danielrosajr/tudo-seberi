import { Suggestions } from './suggestions.js';
import { Hint } from './hints.js';
import { BusinessCard } from '/src/components/business-card.js';
import { check, failure } from './support.js';
import { client, rpc, list } from './api.js';
import { Field } from './field.js';
import { problem, canonical } from '../validation.js';
const fields = {
  bairro: 'Bairro, comunidade ou linha',
  numero: 'Número ou S/N',
  complemento: 'Complemento',
  email: 'E-mail comercial',
  instagram: 'Instagram',
  facebook: 'Facebook',
  link: 'Outro link comercial',
  pagamentos: 'Formas de pagamento confirmadas',
};
export const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const options = [
  'Presencial',
  'Online',
  'Entrega',
  'Retirada',
  'Atendimento em domicílio',
  'Acessibilidade',
  'Estacionamento',
];
const slots = {
  logo: 'Logotipo',
  capa: 'Capa',
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['foto' + (i + 1), 'Foto ' + (i + 1)])),
};
export function validate(k, v) {
  if (!v) return '';
  if (v.length > 500) return 'Limite de 500 caracteres.';
  if (['instagram', 'facebook', 'link'].includes(k)) {
    const site = problem('site', v);
    if (site) return site;
    if (k !== 'link' && new URL(canonical('site', v)).hostname.replace(/^www\./, '') !== k + '.com')
      return 'Confira o domínio da rede social.';
  }
  if (days.includes(k) && !['Fechado', 'Agendamento'].includes(v)) {
    let last = '';
    for (const part of v.split(',')) {
      const [a, b] = part.trim().split('-');
      if (!/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(part.trim()) || a >= b || a < last)
        return 'Use períodos em ordem, como 08:00-12:00, 14:00-18:00.';
      last = b;
    }
  }
  return problem(k, v);
}
export const Profile = {
  props: ['id', 'row'],
  components: { Suggestions, Hint, Field, BusinessCard },
  emits: ['busy', 'dirty', 'changed'],
  data: () => ({
    importing:false,card: null,
    fields,
    days,
    options,
    slots,
    form: null,
    photos: {},
    revision: null,
    slot: 'logo',
    urls: {},
    busy: false,
    error: '',
    initial: '',
  }),
  computed: {
    invalid() {
      return (
        !!this.form &&
        [...Object.entries(this.form), ...Object.entries(this.form.horarios)].some(([k, v]) => validate(k, v))
      );
    },
    dirty() {
      return this.importing || this.form && this.initial !== JSON.stringify(this.form);
    },
  },
  watch: {
    dirty(v) {
      this.$emit('dirty', v);
    },
  },
  mounted() {
    this.run(async () => {
      await this.load();
      if (new URLSearchParams(location.hash.split('?')[1]).get('secao') === 'imagens')
        this.$nextTick(() => this.$refs.images?.scrollIntoView({ block: 'center' }));
    });
  },
  beforeUnmount() {
    this.clear();
  },
  methods: {
    validate,
    clear() {
      Object.values(this.urls).forEach(URL.revokeObjectURL);
      this.urls = {};
    },
    async run(fn) {
      if (this.busy) return;
      this.error = '';
      this.busy = true;
      this.$emit('busy', true);
      try {
        await fn();
      } catch (e) {
        this.error = e.issue ? e.message : failure(e, 0, 'media', true).message;
      } finally {
        this.busy = false;
        this.$emit('busy', false);
      }
    },
    showCard() {
      this.run(async () => {
        const offers = [];
        for (let n = 1; ; n++) {
          const part = await list('ofertas', { listing_id: this.id, size: 100 }, n);
          offers.push(...part.rows);
          if (!part.rows.length || offers.length >= part.total) break;
        }
        for (const k of Object.keys(this.photos))
          if (!this.urls[k]) this.urls[k] = URL.createObjectURL(await (await this.request('GET', k)).blob());
        const r = this.row;
        this.card = {
          id: this.id,
          name: r.nome,
          address: r.endereco,
          description: r.descricao,
          city: r.municipio,
          uf: r.uf,
          phone: r.telefone,
          whatsapp: r.whatsapp,
          website: r.site,
          categories: [r.categoria],
          details: this.form,
          photos: this.urls,
          verified: r.situacao === 'publicado',
          products: offers.filter((x) => x.kind === 'produto').map((x) => x.nome),
          services: offers.filter((x) => x.kind === 'servico').map((x) => x.nome),
        };
      });
    },
    async load() {
      this.card = null;
      const r = await rpc('profile_edit', { ficha: this.id });
      this.form = {
        ...Object.fromEntries(Object.keys(fields).map((k) => [k, ''])),
        horarios: {},
        opcoes: {},
        ...r.details,
      };
      this.initial = JSON.stringify(this.form);
      this.photos = r.photos;
      this.revision = r.revision;
      this.clear();
    },
    async request(method, slot, file) {
      const asset = this.photos[slot] || '';
      const token = (await client.auth.getSession()).data.session.access_token;
      await check(true);
      const response = await fetch(
        '/media?' + new URLSearchParams({ ficha: this.id, asset, previous: asset, slot }),
        { method, body: file, headers: { Authorization: 'Bearer ' + token } },
      );
      if (!response.ok)
        throw failure(
          { code: response.headers.get('X-Seberi-Error') },
          response.status,
          'media',
          method !== 'GET',
        );
      return response;
    },
    async preview(key) {
      this.run(async () => {
        this.urls[key] = URL.createObjectURL(await (await this.request('GET', key)).blob());
      });
    },
    upload(file) {
      if (
        this.dirty ||
        !confirm(
          (file ? 'Enviar ou substituir a imagem autorizada?' : 'Remover a imagem?') +
            ' A ficha voltará a rascunho.',
        )
      )
        return;
      this.run(async () => {
        await this.request(file ? 'POST' : 'DELETE', this.slot, file);
        this.$emit('changed');
        await this.load();
      });
    },
    apply(values){
      for(const [key,value] of Object.entries(values)){
        if(days.includes(key))this.form.horarios[key]=value;
        else this.form[key]=value;
      }
    },
    save() {
      if (this.invalid || !confirm('Salvar informações públicas e retornar a rascunho?')) return;
      this.run(async () => {
        const changes = { ...this.form };
        for (const k of ['instagram', 'facebook', 'link']) changes[k] = canonical('site', changes[k]);
        await rpc('profile_edit', { ficha: this.id, changes, revision: this.revision });
        this.$emit('changed');
        await this.load();
      });
    },
  },
  template: `<details class="box"><summary>Endereço, links, horários, características e imagens</summary>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/></p><p v-if="busy" role="status">Processando…</p>
 <template v-if="form"><button :disabled="busy" @click="showCard">Visualizar perfil completo</button><BusinessCard v-if="card" :business="card" mode="preview" :detail="true"/>
 <Suggestions :form="form" @apply="apply" @dirty="importing=$event"/><form @submit.prevent="save"><div class="grid"><Field v-for="(label,k) in fields" :label="label" :name="k" v-model="form[k]" :error="validate(k,form[k])"/></div>
 <h3>Horários confirmados</h3><Hint topic="horarios"/><p>Deixe em branco se não confirmado. Use Fechado, Agendamento ou períodos como 08:00-12:00, 14:00-18:00.</p>
 <div class="grid"><Field v-for="day in days" :name="day" :label="day" v-model="form.horarios[day]" :choices="['Fechado','Agendamento']" :error="validate(day,form.horarios[day])"/></div>
 <h3>Características</h3><small>Opcional. Escolha Sim ou Não apenas após conferir, por exemplo se há entrega. Em caso de dúvida, deixe Não informado para evitar uma promessa incorreta.</small><div class="grid"><label v-for="k in options">{{k}}<select v-model="form.opcoes[k]"><option :value="undefined">Não informado</option><option>Sim</option><option>Não</option></select></label></div>
 <button :disabled="busy||importing||invalid||!dirty">Salvar complementos</button></form>
 <h3 ref="images">Imagens autorizadas</h3><Hint topic="fotos"/><p>Salve os complementos antes de enviar imagens. PNG, JPEG ou WebP, até 6 MB e 16 megapixels por arquivo.</p>
 <label>Posição<select v-model="slot"><option v-for="(v,k) in slots" :value="k">{{v}}</option></select></label>
 <input type="file" aria-label="Imagem autorizada" :disabled="busy||dirty" accept="image/png,image/jpeg,image/webp" @change="if($event.target.files.length)upload($event.target.files[0]);$event.target.value=''">
 <button type="button" v-if="photos[slot]" :disabled="busy||dirty" @click="upload()">Remover imagem</button>
 <div v-for="(v,k) in photos"><button type="button" class="light" v-if="!urls[k]" :disabled="busy" @click="preview(k)">Ver {{slots[k]}}</button><img v-else :src="urls[k]" :alt="slots[k]" width="200"></div>
 </template></details>`,
};
