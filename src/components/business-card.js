import { Icon } from './icons.js';
import { categoryIcon } from '../data/navigation.js';
import { safeUrl, phoneDigits } from '../data/model.js';
export const BusinessCard = {
  components: { Icon },
  props: ['business', 'favorite', 'detail', 'mode'],
  emits: ['favorite', 'share'],
  methods: { photo(id){if(this.mode==='preview')return id;return '/media?ficha='+encodeURIComponent(this.business.id)+'&asset='+encodeURIComponent(id)},categoryIcon, safeUrl, phoneDigits, encodeURIComponent },
  computed: {
    example() {
      return this.business.demo || this.business.id.startsWith('demo-');
    },
    publicProfile() {
      return !this.example && this.mode === 'production' && this.business.verified && this.business.published;
    },
    mapLink() {
      const r = this.business;
      return (
        'https://www.google.com/maps/search/?api=1&query=' +
        encodeURIComponent([r.name, r.address, r.city, r.uf, 'Brasil'].join(', '))
      );
    },
  },
  template: `
<article :class="{detail}">
 <img v-if="business.staticCover" class="static-cover" :src="business.staticCover" alt="" width="720" height="240" loading="lazy">
 <img v-if="detail&&business.photos?.capa" class="local-cover" :src="photo(business.photos.capa)" :alt="'Capa de '+business.name">
 <div class="row">
  <img v-if="business.photos?.logo" width="60" height="60" loading="lazy" alt="" :src="photo(business.photos.logo)"><span v-else class="badge" :data-icon="categoryIcon(business.categories[0])"><Icon :name="categoryIcon(business.categories[0])"/></span>
  <div><small>{{business.categories.join(' · ')}}</small>
   <h1 v-if="detail">{{business.name}}</h1>
   <h3 v-else><a :href="'#/comercios/'+encodeURIComponent(business.id)">{{business.name}}</a></h3>
  </div>
  <button v-if="mode!=='preview'" class="heart" :aria-pressed="favorite" :aria-label="'Favorito: '+business.name" @click="$emit('favorite',business.id)"><Icon name="heart"/></button>
 </div>
 <p>{{detail?business.description:[...business.products,...business.services].join(' · ')||business.address||business.city}}</p>
 <div class="row meta"><Icon name="pin"/>{{business.city}}, {{business.uf}} <small>{{example?'Exemplo fictício':business.verified?'Verificado':'A confirmar'}}</small></div>
 <template v-if="detail">
  <h2>Produtos e serviços</h2><p>{{[...business.products,...business.services].join(' · ')||'Ainda não cadastrados.'}}</p>
  <h2>Localização</h2><p>{{business.address||'Endereço não informado.'}}</p>
  <template v-if="business.details">
   <p>{{[business.details.numero,business.details.complemento,business.details.bairro].filter(Boolean).join(' · ')}}</p>
   <div class="wrap"><template v-for="(v,k) in business.photos"><img v-if="k!=='logo'&&k!=='capa'" class="local-photo" loading="lazy" :src="photo(v)" :alt="'Foto de '+business.name"></template></div>
   <section v-if="Object.values(business.details.horarios||{}).some(Boolean)"><h2>Horários informados</h2><template v-for="d in ['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo']"><p v-if="business.details.horarios[d]">{{d}} · {{business.details.horarios[d]}}</p></template></section>
   <p v-if="business.details.pagamentos">Pagamento · {{business.details.pagamentos}}</p>
   <template v-for="(v,k) in business.details.opcoes"><p v-if="v">{{k}} · {{v}}</p></template>
   <div class="wrap"><template v-for="(label,k) in {instagram:'Instagram',facebook:'Facebook',link:'Mais informações'}"><a v-if="business.details[k]&&safeUrl(business.details[k])" rel="noreferrer" :href="safeUrl(business.details[k])">{{label}}</a></template></div>
   <p v-if="business.details.email">{{business.details.email}}</p>
  </template><template v-else><h2>Horários</h2><p>Horários não informados.</p></template>
  <h2>Contato</h2>
  <template v-if="business.simulated">
   <p>{{business.phone}} · WhatsApp simulado</p>
   <button class="primary" @click="$emit('share',business)"><Icon name="share"/>Copiar link local</button>
  </template>
  <p v-else-if="example">Contatos indisponíveis na demonstração.</p>
  <template v-else>
   <p>{{business.phone||'Telefone não informado.'}} · {{business.whatsapp?'WhatsApp: '+business.whatsapp:'WhatsApp não confirmado.'}}</p>
   <div v-if="publicProfile" class="wrap">
    <a v-if="business.address" :href="mapLink" rel="noreferrer" target="_blank">Ver no mapa</a>
    <a v-if="phoneDigits(business.phone)" :href="'tel:+'+phoneDigits(business.phone)">Ligar</a>
    <a v-if="phoneDigits(business.whatsapp)" :href="'https://wa.me/'+phoneDigits(business.whatsapp)">WhatsApp</a>
    <a v-if="safeUrl(business.website)" :href="safeUrl(business.website)" rel="noreferrer" target="_blank">Site</a>
   </div>
   <section v-if="mode==='development'"><h2>Origem · uso interno</h2>
    <p>{{business.source||'Origem não informada.'}} {{business.notes}}</p>
    <a v-if="safeUrl(business.reference)" :href="safeUrl(business.reference)" rel="noreferrer" target="_blank">Consultar fonte original</a>
   </section>
   <button v-if="mode!=='preview'" class="primary" @click="$emit('share',business)"><Icon name="share"/>{{publicProfile?'Compartilhar no WhatsApp':'Copiar link local'}}</button>
  </template>
 </template>
</article>`,
};
