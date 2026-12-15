import { steps } from './registry.js';
const saved = new Map();
export function clearFilters() {
  saved.clear();
}
const flags = {
  fantasia: 'Nome fantasia',
  cnpj: 'CNPJ',
  vinculo: 'Ficha vinculada',
  conflito: 'Conflito aberto',
};
import { Batch } from './batch.js';
import { routes } from './routes.js';
import { rpc, list } from './api.js';
import { Details } from './details.js';
import { Importer } from './importer.js';
export const Panel = {
  components: { Batch, Details, Importer },
  props: ['page', 'admin'],
  data: () => ({
    routes,
    flags,
    steps,
    stats: {},
    recent: {},
    rows: [],
    total: 0,
    num: 1,
    filters: {
      size: 15,
      situacao: '',
      ordem: '',
      ...Object.fromEntries(
        [...new URLSearchParams(location.hash.split('?')[1])].filter(([key]) =>
          ['situacao', 'prioridade', 'base', 'categoria', 'fantasia', 'cnpj', 'vinculo', 'ticket'].includes(
            key,
          ),
        ),
      ),
    },
    tickets: [],
    selected: null,
    busy: false,
    message: '',
    error: '',
  }),
  mounted() {
    this.cacheKey = this.page + this.admin;
    if (!location.hash.includes('?') && saved.has(this.cacheKey))
      Object.assign(this, saved.get(this.cacheKey));
    this.load();
  },
  methods: {
    link(k) {
      const extra = {
        'Com CNPJ': 'cnpj=sim',
        'Sem CNPJ': 'cnpj=nao',
        'Com fantasia': 'fantasia=sim',
        'Sem fantasia': 'fantasia=nao',
        'Fichas vinculadas': 'vinculo=sim',
      }[k];
      if (extra) return '#/admin/fila?base=real&' + extra;
      const other = {
        Sintéticos: 'sintetico',
        'Prováveis testes': 'provavel',
        Desconhecidos: 'desconhecido',
      }[k];
      if (other) return '#/admin/fila?base=' + other;
      const [section, status] = {
        Publicados: ['fichas', 'publicado'],
        'Não publicados': ['fichas', 'oculto'],
        Categorias: ['categorias'],
        Duplicidades: ['conflitos', 'pendente'],
        Pendentes: ['fila', 'pendente'],
        Aprovados: ['fila', 'aprovado'],
        Rejeitados: ['fila', 'rejeitado'],
      }[k] || ['fila'];
      return (
        '#/admin/' +
        section +
        '?' +
        (section === 'fichas' ? '' : 'base=real&') +
        (status ? 'situacao=' + status : '')
      );
    },
    sort(col) {
      this.filters.ordem = this.filters.col === col && this.filters.ordem !== 'desc' ? 'desc' : '';
      this.filters.col = col;
      this.num = 1;
      this.load();
    },
    async step(delta) {
      const pos = this.rows.indexOf(this.selected) + delta;
      if (this.rows[pos]) this.selected = this.rows[pos];
      else {
        this.num += delta;
        await this.load();
        this.selected = this.rows.at(delta > 0 ? 0 : -1) || null;
      }
    },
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
      if (this.busy) return;
      this.busy = true;
      this.tickets = [];
      this.rows = [];
      this.message = message;
      this.error = '';
      this.selected = null;
      try {
        if (this.page === 'inicio') {
          this.stats = await rpc('registry_stats');
          for (const key of ['lotes', 'historico']) this.recent[key] = (await list(key)).rows.slice(0, 4);
        } else {
          const filters = { ...this.filters };
          if (!filters.col && ['historico', 'lotes'].includes(this.page)) filters.ordem = 'desc';
          const result = await list(this.page, filters, this.num);
          if (!result.rows.length && this.num > 1) {
            this.num = 1;
            this.busy = false;
            return this.load(message);
          }
          if (this.page === 'fila') saved.set(this.cacheKey, { filters: { ...this.filters }, num: this.num });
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
 <template v-if="page==='inicio'"><p>Base real · cadastros em triagem. Revisão concluída em {{stats.Candidatos?Math.round(1000*(stats.Aprovados+stats.Rejeitados)/stats.Candidatos)/10:0}}%. Registros de teste e desconhecidos são contados separadamente.</p><div class="cards"><template v-for="(n,k) in stats"><a class="box" :href="link(k)" v-if="!['prioridades','areas'].includes(k)"><small>{{k}}</small><b>{{n}}</b></a></template></div>
 <section class="box"><h2>Candidatos por prioridade</h2><p v-if="!stats.prioridades">Sem candidatos.</p>
 <div class="bar" v-for="(n,k) in stats.prioridades"><a :href="'#/admin/fila?base=real&prioridade='+encodeURIComponent(k)">{{k}}</a><progress :value="n" :max="stats.Candidatos"></progress>{{n}}</div></section>
 <details class="box"><summary>Distribuição por categoria</summary><div class="bar" v-for="(n,k) in stats.areas"><a :href="'#/admin/fila?base=real&categoria='+encodeURIComponent(k)">{{k}}</a><progress :value="n" :max="stats.Candidatos"></progress>{{n}}</div></details>
 <div class="grid"><section class="box" v-for="(items,k) in recent"><h2>{{k==='lotes'?'Importações recentes':'Alterações recentes'}}</h2>
 <p v-if="!items.length">Nenhum registro.</p><p v-for="item in items">{{title(item)}} {{status(item)}}<br><small>{{date(item.data)}}</small></p><a :href="'#/admin/'+k">Ver {{routes[k].toLowerCase()}} →</a></section></div></template>
 <template v-else>
 <Importer v-if="page==='lotes'" @refresh="num=1;load($event)"/>
 <form class="box filters" v-if="!['historico','lotes'].includes(page)" @submit.prevent="num=1;load()">
 <label v-if="admin">{{page==='fila'?'Nome, razão social, CNPJ, CNAE, categoria ou cidade':admin&&page!=='categorias'?'Nome ou CNPJ':'Nome'}}<input type="search" v-model.trim="filters.q"></label>
 <template v-if="['fila','fichas'].includes(page)"><label>Cidade<input v-model.trim="filters.municipio"></label><label>Categoria<input v-model.trim="filters.categoria"></label><label>Prioridade<input list="priorityOptions" v-model.trim="filters.prioridade"><datalist id="priorityOptions"><option v-for="p in ['Alta','Média','Baixa','Revisar']" :value="p"></option></datalist></label></template>
 <template v-if="admin&&page==='fila'">
 <label>Base<select v-model="filters.base"><option value="">Todas</option><option value="real">Real</option><option value="sintetico">Sintética</option><option value="provavel">Provável teste</option><option value="desconhecido">Desconhecida</option></select></label>
 <label>Subcategoria<input v-model.trim="filters.subcategoria"></label><label>Origem<input v-model.trim="filters.origem"></label>
 <label>Unidade<select v-model="filters.unidade"><option value="">Todas</option><option>Matriz</option><option>Filial</option></select></label>
 <label v-for="(label,k) in flags">{{label}}<select v-model="filters[k]"><option value="">Todos</option><option value="sim">Sim</option><option value="nao">Não</option></select></label>
 <label>Pendência<input v-model.trim="filters.pendencia"></label>
 <label>Acompanhamento<select v-model="filters.etapa"><option value="">Todos</option><option v-for="s in steps">{{s}}</option></select></label></template>
 <label v-if="page!=='categorias'">Situação<select v-model="filters.situacao"><option value="">Todas</option><option v-for="s in page==='fila'?['pendente','aprovado','rejeitado']:page==='fichas'?['rascunho','publicado','arquivado','oculto']:['pendente','investigar','mesmo','distintos']">{{s}}</option></select></label>
 <label>Ordem<select v-model="filters.ordem" @change="filters.col='nome'"><option value="">A–Z</option><option value="desc">Z–A</option></select></label>
 <button :disabled="busy">Pesquisar</button><button type="button" class="light" :disabled="busy" @click="filters={size:filters.size,ordem:'',situacao:''};num=1;load()">Limpar filtros</button></form>
 <section class="box"><div class="line"><b>{{total}} resultados</b><label>Por página<select :disabled="busy" v-model.number="filters.size" @change="num=1;load()"><option v-for="n in [15,25,50,100]" :value="n">{{n}}</option></select></label></div>
 <Batch v-if="tickets.length" :tickets="tickets" @refresh="load($event)"/> <table><thead><tr><th v-for="(label,col) in {nome:'Registro',[['historico','lotes'].includes(page)?'data':'municipio']:'Detalhes',situacao:'Situação'}"><button class="light" :disabled="busy" @click="sort(col)">{{label}} {{filters.col===col?(filters.ordem==='desc'?'↓':'↑'):'↕'}}</button></th><th>Ações</th></tr></thead>
 <tbody><tr v-for="r in rows" :key="r.id"><td><label v-if="admin&&page==='fila'&&r.situacao==='pendente'"><input type="checkbox" v-model="tickets" :value="r.id"> Selecionar</label>{{title(r)}}<small v-if="r.base"> · {{r.base}} {{r.fantasia?'':' · sem fantasia'}}</small></td><td>{{r.data?date(r.data):r.municipio}} {{r.categoria}} {{r.prioridade}} {{r.superior}} {{r.subcategoria}}<small v-if="page==='fila'&&!r.categoria">Sem categoria</small></td>
 <td>{{status(r)}} {{r.acompanhamento?.etapa}} {{r.publicada?'· Envolve publicação':''}} {{r.ficha?'· Vinculado':''}} {{r.conflito?'· Conflito':''}}</td><td><button class="light" @click="selected=r">Abrir</button></td></tr></tbody></table>
 <p v-if="!busy&&!rows.length">Nenhum registro encontrado.</p>
 <div class="line"><button class="light" :disabled="busy||num===1" @click="num--;load()">Anterior</button><small>{{total}} registros · pág. {{num}} de {{Math.max(1,Math.ceil(total/filters.size))}}</small>
 <button class="light" :disabled="busy||num*filters.size>=total" @click="num++;load()">Próxima</button></div></section>
 <Details v-if="selected" :key="selected.id" :previous="num>1||rows.indexOf(selected)>0" :next="(num-1)*filters.size+rows.indexOf(selected)+1<total" @step="step" :row="selected" :section="page" :admin="admin" @close="selected=null" @refresh="load($event)"/></template></section>`,
};
