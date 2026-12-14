import { routes } from './routes.js';
import { rpc, list } from './api.js';
import { Details } from './details.js';
import { Importer } from './importer.js';
export const Panel = {
  components: { Details, Importer },
  props: ['page', 'admin'],
  data: () => ({
    routes,
    stats: {},
    recent: {},
    rows: [],
    total: 0,
    num: 1,
    filters: { ordem: '', situacao: '' },
    selected: null,
    busy: false,
    message: '',
    error: '',
  }),
  mounted() {
    this.load();
  },
  methods: {
    title(item) {
      const names = {
        'review.roles': 'Permissão',
        'review.candidates': 'Candidato',
        'review.duplicates': 'Duplicidade',
        'review.batches': 'Lote',
        'directory.listings': 'Ficha',
        'directory.cities': 'Cidade',
        'directory.categories': 'Categoria',
        'directory.offers': 'Oferta',
      };
      if (item.data && Object.hasOwn(names, item.nome)) return names[item.nome];
      return item.data && item.nome === '1 registros' ? '1 registro' : item.nome;
    },
    status(item) {
      return { INSERT: 'Inclusão', UPDATE: 'Alteração', DELETE: 'Remoção' }[item.situacao] || item.situacao;
    },
    date: (d) => new Date(d).toLocaleString('pt-BR'),
    async load(message = '') {
      this.busy = true;
      this.rows = [];
      this.message = message;
      this.error = '';
      this.selected = null;
      try {
        if (this.page === 'inicio') {
          const data = await rpc('panel_stats');
          this.stats = Object.fromEntries(
            [
              'Candidatos',
              'Pendentes',
              'Aprovados',
              'Rejeitados',
              'Publicados',
              'Não publicados',
              'Duplicidades',
              'Categorias',
              'prioridades',
            ].map((k) => [k, data[k]]),
          );
          for (const key of ['lotes', 'historico']) this.recent[key] = (await list(key)).rows.slice(0, 4);
        } else {
          const result = await list(this.page, this.filters, this.num);
          this.rows = result.rows;
          this.total = result.total;
        }
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<section class="content"><div class="line"><h1>{{routes[page]}}</h1>
 <button v-if="['categorias','fichas'].includes(page)" @click="selected={}">{{page==='fichas'?'+ Nova ficha':'+ Nova categoria'}}</button></div>
 <p v-if="message" role="status">{{message}}</p><p v-if="error" role="alert">{{error}}</p>
 <p v-if="busy" role="status">Carregando…</p>
 <template v-if="page==='inicio'"><div class="cards"><template v-for="(n,k) in stats"><article class="box" v-if="k!=='prioridades'"><small>{{k}}</small><b>{{n}}</b></article></template></div>
 <section class="box"><h2>Candidatos por prioridade</h2><p v-if="!stats.prioridades">Sem candidatos.</p>
 <div class="bar" v-for="(n,k) in stats.prioridades"><span>{{k}}</span><progress :value="n" :max="stats.Candidatos"></progress>{{n}}</div></section>
 <div class="grid"><section class="box" v-for="(items,k) in recent"><h2>{{k==='lotes'?'Importações recentes':'Alterações recentes'}}</h2>
 <p v-if="!items.length">Nenhum registro.</p><p v-for="item in items">{{title(item)}} {{status(item)}}<br><small>{{date(item.data)}}</small></p><a :href="'#/admin/'+k">Ver {{routes[k].toLowerCase()}} →</a></section></div></template>
 <template v-else>
 <Importer v-if="page==='lotes'" @refresh="num=1;load($event)"/>
 <form class="box filters" v-if="!['historico','lotes'].includes(page)" @submit.prevent="num=1;load()">
 <label>{{admin&&page!=='categorias'?'Nome ou CNPJ':'Nome'}}<input type="search" v-model.trim="filters.q"></label>
 <template v-if="['fila','fichas'].includes(page)"><label>Cidade<input v-model.trim="filters.municipio"></label><label>Categoria<input v-model.trim="filters.categoria"></label><label>Prioridade<input v-model.trim="filters.prioridade"></label></template>
 <label v-if="page!=='categorias'">Situação<select v-model="filters.situacao"><option value="">Todas</option><option v-for="s in page==='fila'?['pendente','aprovado','rejeitado']:page==='fichas'?['rascunho','publicado','arquivado']:['pendente','mesmo','distintos']">{{s}}</option></select></label>
 <label>Ordem<select v-model="filters.ordem"><option value="">A–Z</option><option value="desc">Z–A</option></select></label>
 <button :disabled="busy">Pesquisar</button></form>
 <section class="box"><table><thead><tr><th>Registro</th><th>Detalhes</th><th>Situação</th><th>Ações</th></tr></thead>
 <tbody><tr v-for="r in rows" :key="r.id"><td>{{title(r)}}</td><td>{{r.data?date(r.data):r.municipio}} {{r.categoria}} {{r.prioridade}}</td>
 <td>{{status(r)}} {{r.conflito?'· Conflito':''}}</td><td><button class="light" @click="selected=r">Abrir</button></td></tr></tbody></table>
 <p v-if="!busy&&!rows.length">Nenhum registro encontrado.</p>
 <div class="line"><button class="light" :disabled="busy||num===1" @click="num--;load()">Anterior</button><small>{{total}} registros · pág. {{num}}</small>
 <button class="light" :disabled="busy||num*15>=total" @click="num++;load()">Próxima</button></div></section>
 <Details v-if="selected" :row="selected" :section="page" :admin="admin" @close="selected=null" @refresh="load($event)"/></template></section>`,
};
