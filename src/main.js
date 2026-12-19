import { businessPath } from './data/model.js';
import { diagnose } from './errors.js';
import config from '../config.js';
import { createRepository, readLocalFile } from './data/repository.js';
import { filterBusinesses } from './data/search.js';
import { storageKey } from './data/modes.js';
import { categoryIcon, future, shortcuts } from './data/navigation.js';
import { AppNav, SearchBar } from './components/layout.js';
import { Icon } from './components/icons.js';
import { BusinessCard } from './components/business-card.js';
const { createApp, ref, computed, onMounted, onUnmounted, watch, nextTick } = Vue;
function read(key, fallback) {
  try {
    return (
      JSON.parse(localStorage.getItem(storageKey(config.localCatalog ? 'local' : config.mode, key))) ??
      fallback
    );
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(storageKey(config.localCatalog ? 'local' : config.mode, key), JSON.stringify(value));
  } catch {}
}
createApp({
  components: { Icon, BusinessCard, AppNav, SearchBar },
  setup() {
    const all = ref([]),
      loading = ref(true),
      error = ref(''),
      diagnostic = ref(null),
      query = ref(''),
      category = ref(''),
      city = ref(config.city + '|' + config.uf),
      page = ref(''),
      detailId = ref(''),
      verified = ref(false),
      expanded = ref(false),
      limit = ref(12),
      source = ref(''),
      notice = ref(''),
      dark = ref(read('ts-theme', false)),
      favorites = ref(read('ts-favorites', [])),
      dataset = ref(config.mode);
    if (!Array.isArray(favorites.value)) favorites.value = [];
    const favoriteKeys = computed(() =>
      favorites.value
        .filter((x) => typeof x === 'string' && x.startsWith(dataset.value + ':'))
        .map((x) => x.slice(dataset.value.length + 1)),
    );
    function toggleFavorite(id) {
      const key = dataset.value + ':' + id;
      favorites.value = favorites.value.includes(key)
        ? favorites.value.filter((x) => x !== key)
        : [...favorites.value, key];
    }
    watch(favorites, (v) => save('ts-favorites', v));
    watch(
      dark,
      (v) => {
        document.documentElement.dataset.theme = v ? 'dark' : 'light';
        save('ts-theme', v);
      },
      { immediate: true },
    );
    const cities = computed(() =>
      [...new Set(all.value.map((r) => r.city + '|' + r.uf))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    );
    const cityLabel = computed(() => city.value.replace('|', ', ') || 'Todas as cidades');
    const cityRows = computed(() =>
      all.value.filter((r) => !city.value || r.city + '|' + r.uf === city.value),
    );
    const categories = computed(() => {
      const counts = new Map();
      for (const r of cityRows.value)
        for (const c of new Set(r.categories)) counts.set(c, (counts.get(c) || 0) + 1);
      return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    });
    const alphabetical = ref(false),
      filters = ref(null),
      previous = ref('buscar');
    const popular = computed(() => (expanded.value ? categories.value : categories.value.slice(0, 9)));
    const suggestions = computed(() => [
      ...new Set(cityRows.value.flatMap((r) => [r.name, ...r.categories, ...r.services, ...r.products])),
    ]);
    const results = computed(() => {
      const rows = filterBusinesses(all.value, {
        query: query.value,
        category: category.value,
        city: city.value,
        verified: verified.value,
        favorites: page.value === 'favoritos' ? favoriteKeys.value : null,
      });
      return alphabetical.value ? rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) : rows;
    });
    const featured = computed(() => {
      return categories.value
        .slice(0, 3)
        .map((c, i) => {
          const group = cityRows.value.filter((r) => r.categories[0] === c.name);
          return group[i % group.length];
        })
        .filter(Boolean);
    });
    const sections = computed(() =>
      page.value === '' && !query.value
        ? [
            { title: 'Em destaque', rows: featured.value },
            ...categories.value.slice(3, 5).map((c) => ({
              title: c.name,
              category: c.name,
              rows: cityRows.value.filter((r) => r.categories.includes(c.name)).slice(0, 3),
            })),
          ].filter((s) => s.rows.length)
        : [
            {
              title: page.value === 'favoritos' ? 'Meus favoritos' : 'Guia comercial',
              rows: results.value.slice(0, limit.value),
            },
          ],
    );
    const active = computed(() => all.value.find((r) => r.id === detailId.value));
    watch([query, category, city, verified, alphabetical], () => (limit.value = 12));
    watch(city, () => {
      if (!categories.value.some((c) => c.name === category.value)) category.value = '';
    });
    function clear() {
      query.value = '';
      category.value = '';
      verified.value = false;
      alphabetical.value = false;
    }
    watch([page, active], ([view, item]) => {
      document.title = view === 'detail' && item
        ? item.name + ' | Tudo Seberi'
        : 'Tudo Seberi | Sua cidade em um só lugar';
    }, { immediate: true });
    function route(event) {
      const direct = location.pathname.match(/^\/comercio-[a-z0-9-]+~([A-Za-z0-9_-]+)$/);
      const h = !location.hash && direct ? 'comercios/' + direct[1] : location.hash.slice(2);
      if (direct && location.hash) history.replaceState(null, '', '/' + location.hash);
      if (h.startsWith('comercios/')) {
        if (page.value !== 'detail' && loading.value === false) previous.value = page.value;
        try {
          detailId.value = decodeURIComponent(h.slice(10));
        } catch {
          detailId.value = '';
        }
        page.value = 'detail';
      } else {
        const next = ['buscar', 'favoritos', 'perfil', 'publicar'].includes(h) ? h : '';
        if (
          (page.value === 'detail' && previous.value !== next) ||
          (page.value !== 'detail' &&
            next !== page.value &&
            (next !== 'buscar' || page.value === 'favoritos'))
        )
          clear();
        page.value = next;
      }
      filters.value?.close();
      if (event)
        nextTick(() => {
          document.querySelector('main').focus();
          window.scrollTo(0, 0);
        });
    }
    function search(c = '', term = '') {
      clear();
      category.value = c;
      query.value = term;
      location.hash = '#/buscar';
    }
    function setRows(data) {
      all.value = data;
      if (city.value && cities.value.length && !cities.value.includes(city.value))
        city.value = cities.value[0];
    }
    let refreshing = false;
    async function refresh() {
      if (refreshing || loading.value || document.hidden) return;
      refreshing = true;
      try {
        setRows(await createRepository(config).list());
        error.value = '';
      } catch {
        setRows([]);
        diagnostic.value = diagnose({}, 0, 'catalog');
        error.value = diagnostic.value.message;
      } finally {
        refreshing = false;
      }
    }
    if (config.localCatalog || config.staticCatalog) {
      const timer = setInterval(refresh, config.staticCatalog ? 60000 : 15000);
      window.addEventListener('focus', refresh);
      window.addEventListener('pageshow', refresh);
      onUnmounted(() => {
        clearInterval(timer);
        window.removeEventListener('focus', refresh);
        window.removeEventListener('pageshow', refresh);
      });
    }
    async function load() {
      loading.value = true;
      error.value = '';
      try {
        setRows(await createRepository(config).list());
        dataset.value = config.mode;
        source.value = config.provider === 'csv' ? 'CSV local' : config.provider.toUpperCase();
        clear();
      } catch (e) {
        diagnostic.value = diagnose({}, 0, 'catalog');
        error.value = diagnostic.value.message;
      } finally {
        loading.value = false;
      }
    }
    async function importFile(e) {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const data = await readLocalFile(f);
        const serialized = JSON.stringify(data);
        let h = 2166136261;
        for (let i = 0; i < serialized.length; i++) h = Math.imul(h ^ serialized.charCodeAt(i), 16777619);
        dataset.value = 'import-' + (h >>> 0).toString(16) + '-' + serialized.length;
        setRows(data);
        error.value = '';
        source.value = f.name;
        clear();
        location.hash = '#/';
        notice.value = data.length + ' registros importados nesta sessão.';
      } catch (e) {
        diagnostic.value = diagnose({ code: 'TS605' }, 400, 'import');
        notice.value = diagnostic.value.message;
      } finally {
        e.target.value = '';
      }
    }
    async function share(r) {
      const url = new URL(location.href);
      url.search = '';
      const path = (config.localCatalog || config.staticCatalog) && businessPath(r.id, r.name);
      if (path) {
        url.pathname = path;
        url.hash = '';
      } else url.hash = '/comercios/' + encodeURIComponent(r.id);
      if (config.pilot || config.mode === 'development' || config.localCatalog || ['localhost', '127.0.0.1'].includes(url.hostname)) {
        try {
          await navigator.clipboard.writeText(url.href);
          notice.value = 'Link local copiado. Esta prévia não está na internet.';
        } catch {
          notice.value = url.href;
        }
        return;
      }
      window.open(
        'https://wa.me/?text=' + encodeURIComponent(r.name + ' — Tudo Seberi\n' + url.href),
        '_blank',
        'noopener,noreferrer',
      );
    }
    onMounted(() => {
      route();
      window.addEventListener('hashchange', route);
      load();
    });
    onUnmounted(() => window.removeEventListener('hashchange', route));
    return {
      config,
      diagnostic,
      async copyReport() {
        try {
          await navigator.clipboard.writeText(JSON.stringify(diagnostic.value.report));
          notice.value = 'Diagnóstico copiado.';
        } catch {
          notice.value = 'Selecione e copie os detalhes abaixo.';
        }
      },
      loading,
      error,
      query,
      category,
      city,
      page,
      verified,
      expanded,
      limit,
      source,
      notice,
      dark,
      favoriteKeys,
      toggleFavorite,
      cities,
      cityLabel,
      categories,
      popular,
      results,
      active,
      clear,
      load,
      refresh,
      importFile,
      share,
      categoryIcon,
      alphabetical,
      filters,
      previous,
      suggestions,
      sections,
      future,
      shortcuts,
      search,
    };
  },
  template: `
<div class="banner" v-if="config.pilot">Ensaio local · Dados fictícios <button @click="refresh">Atualizar</button></div>
<div class="banner" v-if="config.localCatalog">Catálogo local · Testes fictícios <button @click="refresh">Atualizar</button></div>
<div class="banner" v-if="config.mode!=='production'"><Icon name="info"/>{{config.mode==='demo'?'Modo demonstração — estabelecimentos fictícios.':'Prévia privada · Não divulgar · '+source}}</div>
<header><div class="row shell">
 <a class="brand" href="#/"><img src="./logo.svg" alt="" width="42" height="46">Tudo <b>Seberi</b></a>
 <label class="city"><Icon name="pin"/><select v-model="city" aria-label="Cidade">
 <option value="">Todas as cidades</option><option v-if="city&&!cities.includes(city)" :value="city">{{cityLabel}}</option>
 <option v-for="c in cities" :key="c" :value="c">{{c.replace('|',', ')}}</option></select></label>
 <AppNav :page="page"/>
 <button :aria-label="dark?'Tema claro':'Tema escuro'" @click="dark=!dark"><Icon :name="dark?'sun':'moon'"/></button>
</div></header>
<main tabindex="-1" class="shell">
 <div v-if="notice" role="status">{{notice}} <button @click="notice=''" aria-label="Dispensar">×</button></div>
 <details v-if="diagnostic&&(error||notice)"><summary>Detalhes técnicos</summary><code>{{diagnostic.report}}</code><button @click="copyReport">Copiar diagnóstico</button></details>
 <div v-if="error" role="alert" class="empty"><h1>Não foi possível abrir o guia</h1><p>{{error}}</p><button class="primary" @click="load">Tentar novamente</button></div>
 <div v-else-if="loading" class="empty" role="status">Carregando estabelecimentos…</div>
 <section v-else-if="page==='perfil'||page==='publicar'" class="empty">
  <h1>{{page==='perfil'?'Seu perfil':'Publicar'}}</h1><h2>Em desenvolvimento</h2>
  <p>{{page==='perfil'?'Login e gerenciamento de conta estarão disponíveis em uma próxima versão.':'O cadastro de comércios, serviços, vagas e briques ainda não está disponível.'}}</p>
  <a href="#/buscar">Explorar o guia</a>
 </section>
 <template v-else-if="page==='detail'">
  <a :href="'#/'+previous">← Voltar</a>
  <BusinessCard v-if="active" :detail="true" :business="active" :mode="config.mode" :favorite="favoriteKeys.includes(active.id)" @favorite="toggleFavorite" @share="share"/>
  <div v-else role="status"><h1>Estabelecimento não encontrado nesta base.</h1><a href="#/buscar">Pesquisar no guia</a></div>
 </template>
 <template v-else>
  <section v-if="!page" class="hero">
   <img src="./cidade.svg" alt="">
   <h1>Sua cidade em <br>um só lugar.</h1>
   <p>Descubra comércios e serviços perto de você.</p>
   <SearchBar v-model="query" :suggestions="suggestions" @search="search('',query)"/>
   <div class="wrap shortcuts"><button v-for="[name,term] in shortcuts" :key="name" @click="search('',term)">{{name}}</button></div>
  </section>
  <template v-else>
   <h1>{{page==='favoritos'?'Meus favoritos':'Guia comercial'}}</h1>
   <SearchBar v-model="query" :suggestions="suggestions" @search="limit=12"/>
   <div class="wrap controls">
    <button class="secondary" @click="filters.showModal()"><Icon name="filter"/>Filtros {{category}} {{verified?'· Verificados':''}}</button>
    <label><input type="checkbox" v-model="alphabetical"> Ordem A–Z</label>
    <button v-if="query||category||verified||alphabetical" @click="clear">Limpar filtros</button>
   </div>
   <dialog ref="filters" aria-labelledby="filter-title">
    <h2 id="filter-title">Filtros do guia</h2>
    <label>Categoria<select v-model="category"><option value="">Todas as categorias</option>
    <option v-for="c in categories" :key="c.name" :value="c.name">{{c.name}} ({{c.count}})</option></select></label>
    <label v-if="config.mode!=='demo'"><input type="checkbox" v-model="verified"> Somente verificados</label>
    <button @click="clear">Limpar filtros</button><button class="primary" @click="filters.close()">Ver resultados ({{results.length}})</button>
   </dialog>
  </template>
  <section v-if="!page&&!query&&categories.length">
   <div class="heading"><h2>Categorias populares</h2><button v-if="categories.length>9" @click="expanded=!expanded" :aria-expanded="expanded">{{expanded?'Ver menos':'Ver todas'}} <Icon name="arrow"/></button></div>
   <div class="categories">
    <button v-for="c in popular" :key="c.name" @click="search(c.name)">
    <span class="badge" :data-icon="categoryIcon(c.name)"><Icon :name="categoryIcon(c.name)"/></span>{{c.name}}</button>
   </div>
  </section>
  <section v-for="group in sections" :key="group.category||'directory'">
   <div class="heading" v-if="!page&&!query">
    <h2>{{group.title}}</h2><button @click="search(group.category)">{{group.category?'Ver todos':'Ver todo o guia'}} <Icon name="arrow"/></button>
   </div>
   <h2 v-else aria-live="polite">{{results.length}} {{results.length===1?'resultado':'resultados'}}</h2>
   <div class="grid">
    <BusinessCard v-for="r in group.rows" :key="r.id" :business="r" :mode="config.mode" :favorite="favoriteKeys.includes(r.id)" @favorite="toggleFavorite"/>
   </div>
   <button class="primary more" v-if="(page||query)&&results.length>limit" @click="limit+=12">Carregar mais</button>
  </section>
  <div v-if="!results.length" class="empty">
   <h2>{{page==='favoritos'?'Nenhum favorito encontrado':'Nenhum estabelecimento encontrado'}}</h2>
   <p>{{page==='favoritos'?'Use o coração para salvar um perfil neste navegador.':'Tente outra busca ou categoria.'}}</p>
   <button v-if="query||category||verified" @click="clear">Limpar filtros</button><a v-else href="#/buscar">Explorar guia</a>
  </div>
  <section v-if="!page&&!query" class="future"><h2>Em desenvolvimento</h2><p>{{future.join(' · ')}}</p></section>
 </template>
 <section v-if="config.mode==='development'"><h2>Importação local temporária</h2><input type="file" aria-label="Importar CSV ou JSON" accept=".csv,.json" @change="importFile"><button @click="load">Restaurar base padrão</button></section>
</main>
<footer class="shell wrap"><strong>Tudo Seberi</strong> Sua cidade em um só lugar. <small>v0.2.0</small></footer>`,
}).mount('#app');
