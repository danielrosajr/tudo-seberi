import { Work } from './work.js';
import { Conflicts } from './conflicts.js';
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
  components: { Work, Conflicts, Batch, Details, Importer },
  props: ['page', 'admin'],
  data: () => ({
    kanban: false,
    columns: [],
    linked: null,
    counts: {},
    more: {},
    phases: [
      'Aguardando contato',
      'Aguardando retorno',
      'Em verificação',
      'Pronta para publicar',
      'Publicada',
    ],
    routes,
    flags,
    steps,
    stats: {},
    recent: {},
    rows: [],
    total: 0,
    num: 1,
    filters: {
      base: '',
      unidade: '',
      fantasia: '',
      cnpj: '',
      vinculo: '',
      conflito: '',
      etapa: '',
      fase: '',
      size: 15,
      situacao: '',
      ordem: '',
      ...Object.fromEntries(
        [...new URLSearchParams(location.hash.split('?')[1])].filter(([key]) =>
          [
            'situacao',
            'prioridade',
            'base',
            'categoria',
            'fantasia',
            'cnpj',
            'vinculo',
            'ticket',
            'id',
            'fase',
            'etapa',
            'contato',
            'duplicado',
          ].includes(key),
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
    this.direct = !!(this.filters.id || this.filters.ticket);
    this.load();
  },
  methods: {
    workLink(k) {
      return (
        '#/admin/' +
        {
          'Duplicidades resolvidas': 'conflitos?base=real&situacao=resolvido',
          'Rejeitados por duplicidade': 'fila?base=real&duplicado=sim',
          'Empresas contatadas': 'comercial?contato=sim',
          'Aguardando retorno': 'comercial?fase=Aguardando%20retorno',
          Verificadas: 'comercial?etapa=Verificado',
          Incompletas: 'comercial?etapa=Informa%C3%A7%C3%B5es%20incompletas',
          'Prontas para publicar': 'comercial?fase=Pronta%20para%20publicar',
          Publicadas: 'comercial?fase=Publicada',
          'Visitas agendadas':
            'agenda?assunto=Visitar%20estabelecimento&periodo=Futuros&estado=ativo&ativas=sim',
          'Retornos atrasados': 'agenda?assunto=Retornar%20contato&periodo=Atrasados&estado=ativo&ativas=sim',
          'Solicitações pendentes': 'pedido?estado=ativo',
        }[k]
      );
    },
    async openLinked(id) {
      try {
        this.linked = (await list('fichas', { id })).rows[0];
      } catch (e) {
        this.error = e.message;
      }
    },
    async finish(advance) {
      const current = this.selected.id,
        index = this.rows.indexOf(this.selected);
      await this.load('Decisão registrada.');
      if (!advance || !this.rows.length) return;
      const pos = this.rows.findIndex((r) => r.id === current);
      if (pos >= 0 && pos + 1 === this.rows.length && this.num * this.filters.size < this.total) {
        this.num++;
        await this.load();
        this.selected = this.rows[0];
      } else this.selected = this.rows[pos < 0 ? Math.min(index, this.rows.length - 1) : pos + 1] || null;
    },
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
        Duplicidades: ['conflitos', 'aberto'],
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
    returnToGuide(result){
      location.hash='#/admin/assistente?id='+result.main+'&passo=3';
    },
    title(item) {
      const names = {
        'review.merges': 'Mesclagem privada',
        'review.field_checks': 'Avaliação privada',
        'review.receipts': 'Operação em lote',
        'review.work': 'Atividade administrativa',
        'directory.presentation': 'Perfil comercial',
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
      this.linked = null;
      try {
        if (this.page === 'inicio') {
          this.stats = await rpc('registry_stats');
          this.more = await rpc('work_stats');
          for (const key of ['lotes', 'historico']) this.recent[key] = (await list(key)).rows.slice(0, 4);
        } else {
          if (['usuarios', 'agenda', 'pedido', 'metricas'].includes(this.page)) return;
          const filters = { ...this.filters };
          if (this.page === 'comercial') {
            filters.comercial = 'sim';
            filters.base = 'real';
            if (this.kanban) {
              this.columns = await Promise.all(
                this.phases
                  .filter((f) => !filters.fase || f === filters.fase)
                  .map(async (fase) => ({ fase, ...(await list('fila', { ...filters, fase }, this.num)) })),
              );
              this.rows = this.columns.flatMap((c) => c.rows);
              this.total = Math.max(0, ...this.columns.map((c) => c.total));
              return;
            }
          }
          if (!filters.col && ['historico', 'lotes'].includes(this.page)) filters.ordem = 'desc';
          const result = await list(this.page === 'comercial' ? 'fila' : this.page, filters, this.num);
          if (!result.rows.length && this.num > 1) {
            this.num = 1;
            this.busy = false;
            return this.load(message);
          }
          if (!location.hash.includes('?') && ['fila', 'comercial', 'conflitos'].includes(this.page))
            saved.set(this.cacheKey, { filters: { ...this.filters }, num: this.num });
          this.counts = { done: result.resolvidos, total: result.pares };
          this.rows = result.rows;
          this.total = result.total;
          if (this.direct && this.admin && this.rows.length) this.selected = this.rows[0];
          this.direct = false;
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
 <p v-if="message"  role="status">{{message}}</p><p v-if="error" role="alert">{{error}} <Correction :message="error"/></p>
 <p v-if="busy" role="status">Carregando…</p>
 <template v-if="page==='inicio'"><p>Base real · cadastros em triagem. Revisão concluída em {{stats.Candidatos?Math.round(1000*(stats.Aprovados+stats.Rejeitados)/stats.Candidatos)/10:0}}%. Registros de teste e desconhecidos são contados separadamente.</p><div class="cards"><template v-for="(n,k) in stats"><a class="box" :href="link(k)" v-if="!['prioridades','areas'].includes(k)"><small>{{k}}</small><b>{{n}}</b></a></template></div>
 <h2>Trabalho comercial</h2><div class="cards"><template v-for="(v,k) in more"><a class="box" v-if="k!=='progresso'" :href="workLink(k)"><small>{{k}}</small><b>{{v}}</b></a></template></div>
 <section class="box"><h2>Candidatos por prioridade</h2><p v-if="!stats.prioridades">Sem candidatos.</p>
 <div class="bar" v-for="(n,k) in stats.prioridades"><a :href="'#/admin/fila?base=real&prioridade='+encodeURIComponent(k)">{{k}}</a><progress :value="n" :max="stats.Candidatos"></progress>{{n}}</div></section>
 <details class="box"><summary>Revisados por categoria</summary><div class="bar" v-for="(n,k) in stats.areas"><a :href="'#/admin/fila?base=real&categoria='+encodeURIComponent(k)">{{k}}</a><progress :value="more.progresso?.[k]||0" :max="n"></progress>{{more.progresso?.[k]||0}} / {{n}}</div></details>
 <div class="grid"><section class="box" v-for="(items,k) in recent"><h2>{{k==='lotes'?'Importações recentes':'Alterações recentes'}}</h2>
 <p v-if="!items.length">Nenhum registro.</p><p v-for="item in items">{{title(item)}} {{status(item)}}<br><small>{{date(item.data)}}</small></p><a :href="'#/admin/'+k">Ver {{routes[k].toLowerCase()}} →</a></section></div></template>
 <Work v-else-if="['agenda','pedido','usuarios','metricas'].includes(page)" :section="page"/>
 <template v-else>
 <div v-if="page==='comercial'" class="line"><button @click="kanban=!kanban;num=1;load()" :disabled="busy">{{kanban?'Ver tabela':'Ver Kanban'}}</button><small>Empresas reais não rejeitadas · abra uma para registrar contatos e visitas.</small></div>
 <p v-if="page==='conflitos'&&counts.total">Resolvidos · {{counts.done}} de {{counts.total}} <progress :max="counts.total" :value="counts.done"></progress></p>
 <Importer v-if="page==='lotes'" @refresh="num=1;load($event)"/>
 <form class="box filters" v-if="!['historico','lotes'].includes(page)" @submit.prevent="num=1;load()">
 <label v-if="admin">{{page==='fila'?'Nome, razão social, CNPJ, CNAE, categoria ou cidade':admin&&page!=='categorias'?'Nome ou CNPJ':'Nome'}}<input type="search" v-model.trim="filters.q" placeholder="Ex.: Aurora"></label>
 <template v-if="['fila','fichas','comercial'].includes(page)"><label>Cidade<input v-model.trim="filters.municipio" placeholder="Ex.: Vila Exemplo"></label><label>Categoria<input placeholder="Todas as categorias" v-model.trim="filters.categoria"></label><label>Prioridade<input placeholder="Todas as prioridades" list="priorityOptions" v-model.trim="filters.prioridade"><datalist id="priorityOptions"><option v-for="p in ['Alta','Média','Baixa','Revisar']" :value="p"></option></datalist></label></template>
 <template v-if="admin&&page==='fila'">
 <label>Base<select v-model="filters.base"><option value="">Todas</option><option value="real">Real</option><option value="sintetico">Sintética</option><option value="provavel">Provável teste</option><option value="desconhecido">Desconhecida</option></select></label>
 <label>Subcategoria<input v-model.trim="filters.subcategoria" placeholder="Ex.: Padaria"></label><label>Origem<input v-model.trim="filters.origem" placeholder="Ex.: Receita Federal"></label>
 <label>Unidade<select v-model="filters.unidade"><option value="">Todas</option><option>Matriz</option><option>Filial</option></select></label>
 <label v-for="(label,k) in flags">{{label}}<select v-model="filters[k]"><option value="">Todos</option><option value="sim">Sim</option><option value="nao">Não</option></select></label>
 <label>Pendência<input v-model.trim="filters.pendencia" placeholder="Ex.: Confirmar nome"></label>
 <label>Acompanhamento<select v-model="filters.etapa"><option value="">Todos</option><option v-for="s in steps">{{s}}</option></select></label></template>
 <label v-if="page==='conflitos'">Evidência<input v-model.trim="filters.evidencia" placeholder="Ex.: Nome igual"></label>
 <label v-if="page==='comercial'">Fase<select v-model="filters.fase"><option value="">Todas</option><option v-for="s in phases">{{s}}</option></select></label>
 <label v-else-if="page!=='categorias'">Situação<select v-model="filters.situacao"><option value="">Todas</option><option v-for="s in page==='fila'?['pendente','aprovado','rejeitado']:page==='fichas'?['rascunho','publicado','arquivado','oculto']:['aberto','pendente','investigar','resolvido','mesmo','distintos']">{{s}}</option></select></label>
 <label>Ordem<select v-model="filters.ordem" @change="filters.col='nome'"><option value="">A–Z</option><option value="desc">Z–A</option></select></label>
 <button :disabled="busy">Pesquisar</button><button type="button" class="light" :disabled="busy" @click="filters={base:'',unidade:'',fantasia:'',cnpj:'',vinculo:'',conflito:'',etapa:'',fase:'',size:filters.size,ordem:'',situacao:''};num=1;load()">Limpar filtros</button></form>
 <section class="box"><div class="line"><b>{{total}} resultados</b><label>Por página<select :disabled="busy" v-model.number="filters.size" @change="num=1;load()"><option v-for="n in [15,25,50,100]" :value="n">{{n}}</option></select></label></div>
 <Batch v-if="tickets.length" :tickets="tickets" @refresh="load($event)"/> <div v-if="kanban" class="board"><section v-for="c in columns"><h3>{{c.fase}} ({{c.total}})</h3><button v-for="r in c.rows" class="box" @click="selected=r">{{r.nome}} · {{r.prioridade}}</button></section></div>
 <table v-else><thead><tr><th v-for="(label,col) in {nome:'Registro',[['historico','lotes'].includes(page)?'data':'municipio']:'Detalhes',situacao:'Situação'}"><button class="light" :disabled="busy" @click="sort(col)">{{label}} {{filters.col===col?(filters.ordem==='desc'?'↓':'↑'):'↕'}}</button></th><th>Ações</th></tr></thead>
 <tbody><tr v-for="r in rows" :key="r.id"><td><label v-if="admin&&page==='fila'&&r.situacao==='pendente'"><input type="checkbox" v-model="tickets" :value="r.id"> Selecionar</label>{{title(r)}} {{r.anterior?' × '+r.anterior:''}}<small v-if="r.base"> · {{r.base==='real'?'Base real':r.base}} {{r.fantasia?'':' · sem fantasia'}}</small></td><td>
 <span v-if="r.data">Data · {{date(r.data)}}</span>
 <div v-if="r.municipio||page==='fila'">Município · {{r.municipio||'Não informado'}}</div>
 <div v-if="r.categoria||page==='fila'">Categoria · {{r.categoria||'Sem categoria'}}</div>
 <div v-if="r.subcategoria">Subcategoria · {{r.subcategoria}}</div>
 <div v-if="r.superior">Grupo · {{r.superior}}</div>
 <div v-if="r.prioridade||page==='fila'">Prioridade · {{r.prioridade||'Não informada'}}</div></td>
 <td><div>Situação · <span>{{status(r)}}</span></div>
 <div v-if="r.cadastro">Situação cadastral na fonte · {{r.cadastro}}</div>
 <div v-if="page==='comercial'">Fase · {{r.fase}}</div>
 <template v-if="['fila','comercial'].includes(page)">
 <div v-if="admin">Verificação manual · {{r.acompanhamento?.etapa||'Aguardando revisão'}}</div>
 <div>Conflito aberto · {{r.conflito?'Sim':'Não'}}</div></template>
 <div v-if="r.publicada">Envolve publicação</div><div v-if="r.ficha">Ficha vinculada</div></td>
 <td><button class="light" @click="selected=r">Abrir</button>
 <div v-if="admin&&['fila','comercial'].includes(page)"><a :href="'#/admin/assistente?id='+r.id+'&passo=1'">Cadastro guiado</a></div></td></tr></tbody></table>
 <p v-if="!busy&&!rows.length">Nenhum registro encontrado.</p>
 <div class="line"><button class="light" :disabled="busy||num===1" @click="num--;load()">Anterior</button><small>{{total}} registros · pág. {{num}} de {{Math.max(1,Math.ceil(total/filters.size))}}</small>
 <button class="light" :disabled="busy||num*filters.size>=total" @click="num++;load()">Próxima</button></div></section>
 <Details v-if="linked" :row="linked" :admin="true" section="fichas" @close="linked=null" @refresh="load($event)"/>
 <Conflicts v-else-if="selected&&page==='conflitos'" :row="selected" :key="selected.id" :position="(num-1)*filters.size+rows.indexOf(selected)+1" :total="total" :previous="num>1||rows.indexOf(selected)>0" :next="(num-1)*filters.size+rows.indexOf(selected)+1<total" @step="step" @merged="returnToGuide" @done="finish"  @close="selected=null"/>
 <Details v-else-if="selected" @linked="openLinked"  :key="selected.id" :previous="num>1||rows.indexOf(selected)>0" :next="(num-1)*filters.size+rows.indexOf(selected)+1<total" @step="step" :row="selected" :section="page==='comercial'?'fila':page" :admin="admin" @close="selected=null" @refresh="load($event)"/></template></section>`,
};
