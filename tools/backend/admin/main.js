import { Guide } from './guide.js';
import { Support, health } from './support.js';
import { Intelligence, clearQueues } from './intelligence.js';
import { Login, watchAuth } from './auth.js';
import { Panel, clearFilters } from './panel.js';
import { routes, current } from './routes.js';
const state = Vue.reactive({
  role: '',
  owner: '',
  email: '',
  loading: true,
  recovery: false,
  expired: false,
  notice: '',
});
const logout = watchAuth(state);
const Workspace = {
  components: { Guide, Panel, Support, Intelligence },
  props: ['state', 'routes', 'page', 'health', 'hash', 'dark'],
  emits: ['theme', 'out'],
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
 <main><header><span class="eyebrow">Local · 6.3 · {{health.build}}</span><span>{{state.email}} · {{state.role==='admin'?'Administrador':'Revisor'}}</span>
 <button class="light" @click="$emit('theme')">{{dark?'Modo claro':'Modo escuro'}}</button><button class="light" @click="$emit('out')" >Sair</button></header>
 <Guide :page="page" :key="hash" :owner="state.owner"/>
 <Support v-if="page==='suporte'" full="sim"/><Intelligence v-else-if="['triagem','pares','qualidade','acoes'].includes(page)" :key="page" :page="page"/><Panel v-else :key="hash+state.email+state.role" :page="page" :admin="state.role==='admin'"/></main></div>`,
};
Vue.createApp({
  components: { Guide, Workspace, Support, Login },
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
 <template v-else-if="!state.role"><Guide page="login"/><Login :expired="state.expired" :notice="state.notice" :recovery="state.recovery"/></template>
 <KeepAlive :key="state.owner" :max="1"><Workspace v-if="state.role" :state="{owner:state.owner,email:state.email,role:state.role}" :routes="routes" :page="page" :health="health" :hash="hash" :dark="dark" @theme="dark=!dark" @out="logout()"/></KeepAlive></div>`,
}).mount('#app');
