import { Support, health } from './support.js';
import { Intelligence, clearQueues } from './intelligence.js';
import { Login, watchAuth } from './auth.js';
import { Panel, clearFilters } from './panel.js';
import { routes, current } from './routes.js';
const state = Vue.reactive({
  role: '',
  email: '',
  loading: true,
  recovery: false,
  expired: false,
  notice: '',
});
const logout = watchAuth(state);
Vue.createApp({
  components: { Support, Intelligence, Login, Panel },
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
    'state.role': clearFilters,
  },
  mounted() {
    window.addEventListener('hashchange', () => (this.hash = location.hash));
  },
  methods: { logout },
  template: `<div :class="{dark}"><Support/><p v-if="state.loading" role="status">Verificando sessão…</p>
 <Login v-else-if="!state.role" :expired="state.expired" :notice="state.notice" :recovery="state.recovery"/>
 <div v-else class="shell"><aside><strong><img src="/logo.svg" width="40" alt=""> Tudo Seberi</strong>
 <nav aria-label="Administração"><template v-for="(label,key) in routes"><a v-if="state.role==='admin'||key==='fila'" :href="'#/admin/'+key" :aria-current="key===page?'page':null">{{label}}</a></template></nav></aside>
 <main><header><span class="eyebrow">Local · 6.1 · {{health.build}}</span><span>{{state.email}} · {{state.role==='admin'?'Administrador':'Revisor'}}</span>
 <button class="light" @click="dark=!dark">{{dark?'Modo claro':'Modo escuro'}}</button><button class="light" @click="logout()">Sair</button></header>
 <Support v-if="page==='suporte'" full="sim"/><Intelligence v-else-if="['triagem','pares','qualidade','acoes'].includes(page)" :key="page" :page="page"/><Panel v-else :key="hash+state.email+state.role" :page="page" :admin="state.role==='admin'"/></main></div></div>`,
}).mount('#app');
