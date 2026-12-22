import { Assistant } from './assistant.js';
import { Publication } from './publication.js';
import { Authenticator } from './mfa.js';
import { Guide } from './guide.js';
import { Support, health, Correction } from './support.js';
import { Intelligence, clearQueues } from './intelligence.js';
import { Login, watchAuth } from './auth.js';
import { Panel, clearFilters } from './panel.js';
import { routes, current } from './routes.js';
const state = Vue.reactive({
  role: '',
  owner: '',
  generation: 0,
  email: '',
  loading: true,
  mfa: '',
  recovery: false,
  expired: false,
  notice: '',
});
const logout = watchAuth(state);
const Workspace = {
  components: { Assistant, Authenticator, Guide, Publication, Panel, Support, Intelligence },
  props: ['state', 'routes', 'page', 'health', 'hash', 'dark'],
  emits: ['theme', 'out'],
  data: () => ({ security: false }),
  provide() {
    return { agendaViews: new Map() };
  },
  activated() {
    for (const d of this.$el.querySelectorAll('dialog')) {
      if (d.open) d.close();
      d.showModal();
    }
  },
  template: ` <div class="shell"><aside><strong><img src="/logo.svg" width="40" alt=""> Tudo Seberi</strong>
 <nav aria-label="Administração"><template v-for="(label,key) in routes"><a v-if="state.role==='admin'||key==='fila'" :href="'#/admin/'+key" :aria-current="key===page?'page':null">{{label}}</a></template></nav></aside>
 <main><header><span class="eyebrow">Local · 7.8 · {{health.build}}</span><span>{{state.email}} · {{state.role==='admin'?'Administrador':'Revisor'}}</span>
 <button class="light" @click="$emit('theme')">{{dark?'Modo claro':'Modo escuro'}}</button><button class="light" @click="$emit('out')" >Sair</button></header>
 <details @toggle="security=$event.target.open"><summary>Segurança da conta · Autenticador</summary><template v-if="security"><Guide page="mfa" :owner="state.owner"/><Authenticator/></template></details>
 <Guide :page="page" :key="hash" :owner="state.owner"/>
 <KeepAlive><Publication v-if="page==='publicacao' && state.role==='admin'"/></KeepAlive>
 <Assistant v-if="page==='assistente'&&state.role==='admin'" :key="hash" :owner="state.owner"/>
 <Support v-else-if="page==='suporte'" full="sim"/><Intelligence v-else-if="['triagem','pares','qualidade','acoes'].includes(page)" :key="page" :page="page"/><Panel v-else-if="page!=='publicacao'" :key="hash+state.email+state.role" :page="page" :admin="state.role==='admin'"/></main></div>`,
};
Vue.createApp({
  components: { Authenticator, Guide, Workspace, Support, Login },
  data: () => ({
    state,
    health,
    routes,
    hash: location.hash,
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
  }),
  computed: {
    page() {
      void this.hash;
      return current(state.role);
    },
  },
  watch: {
    'state.email'() {
      clearFilters();
      clearQueues();
      health.logs = [];
      health.latest = null;
    },
    'state.role'(role) {
      health.admin = role === 'admin';
      if (!health.admin) health.history = [];
      clearFilters();
      clearQueues();
    },
  },
  mounted() {
    window.addEventListener('hashchange', () => (this.hash = location.hash));
  },
  methods: { logout },
  template: `<div :class="{dark}"><Support/><p v-if="state.loading" role="status">Verificando sessão…</p>
 <main v-else-if="state.mfa" class="login"><Guide page="mfa"/><Authenticator :mode="state.mfa" @leave="logout()" @verified="state.mfa=''"/></main>
 <template v-else-if="!state.role"><Guide page="login"/><Login :expired="state.expired" :notice="state.notice" :recovery="state.recovery"/></template>
 <KeepAlive :key="state.generation+'-'+state.owner" :max="1"><Workspace v-if="state.role" :state="{owner:state.owner,email:state.email,role:state.role}" :routes="routes" :page="page" :health="health" :hash="hash" :dark="dark" @theme="dark=!dark" @out="logout()"/></KeepAlive></div>`,
}).component('Correction',Correction).mount('#app');
