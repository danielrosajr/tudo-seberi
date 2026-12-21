import { lessons } from './lessons.js';
import { terms } from './terms.js';
import { routes } from './routes.js';
import { hints } from './hints.js';

const modules = { ...routes, login:'Entrada e recuperação de senha', mfa:'Segurança da conta' };
const belongs = (pages, page) => pages.split(' ').includes(page);
const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function searchHelp(query, page = '') {
  const words = fold(query).split(/[^a-z0-9]+/).filter(word =>
    word && !['como','para','uma','um','a','o','de','do','da','e','que','posso','no','na'].includes(word));
  const matches = text => {
    const normalized = fold(text);
    return words.every(word => normalized.includes(word));
  };
  const tasks = Object.keys(modules).filter(key => (!page || key === page) &&
    matches([modules[key], ...lessons[key].slice(0,2), ...lessons[key][2].flatMap(step=>step.slice(1))].join(' ')));
  const glossary = [...terms, ...Object.values(hints)].filter(([pages,title,description]) =>
    (!page || belongs(pages,page) || pages==='geral') &&
    matches([title,description,...pages.split(' ').map(key=>modules[key])].join(' ')));
  return { tasks, glossary };
}

export const Guide = {
  props: ['page','owner','compact'],
  data: () => ({ fast:false, index:-1, offer:false, modules, lessons, help:false, query:'', module:'', missing:false }),
  computed: {
    key() { return ['guia-v2', location.origin, this.owner, this.page].join('/'); },
    task() { return lessons[this.page]; },
    step() { return this.task[2][this.index]; },
    results() { return searchHelp(this.query,this.module); },
    localTerms() { return terms.filter(([pages])=>belongs(pages,this.page) || pages==='geral'); },
  },
  mounted() {
    try { this.offer = !this.owner || !localStorage.getItem(this.key); }
    catch { this.offer = true; }
  },
  beforeUnmount() { this.clear(); },
  deactivated() { this.clear(); this.index=-1; this.help=false; },
  methods: {
    dismiss() {
      this.offer = false;
      if (this.owner) try { localStorage.setItem(this.key,'1'); } catch {}
    },
    clear() { this.target?.classList.remove('guided'); this.target=null; },
    async library() {
      this.clear();
      if (this.compact) this.module=this.page;
      this.index=-1;
      this.help=true;
      await this.$nextTick();
      this.$refs.library.showModal();
      this.$refs.search.focus();
    },
    async go(index) {
      this.dismiss();
      this.clear();
      this.index = index;
      this.missing = false;
      await this.$nextTick();
      if (index < 0) return this.$refs.start?.focus();
      const root = this.$el.closest('main') || document;
      for (const selector of this.step[0].split(',')) {
        this.target = [...root.querySelectorAll(selector.trim())].find(el=>!el.closest('.guide') && el.getClientRects().length);
        if (this.target) break;
      }
      if (!this.target) {
        this.missing=true;
        await this.$nextTick();
        this.target=root.querySelector('.editorial h1,.smart h1,.content h1') || this.$refs.start;
      }
      this.target?.classList.add('guided');
      this.target?.scrollIntoView({block:'center',inline:'nearest'});
      this.$refs.step?.focus({preventScroll:true});
      this.$refs.tour.scrollTop=0;
    },
  },
  template: `<div class="guide" @keydown.esc="index>=0 && go(-1)">
 <button type="button" class="light" aria-haspopup="dialog" @click="library" v-if="compact">Consultar ajuda sem sair</button>
 <template v-else>
 <p>{{task[1]}}</p>
 <button type="button" class="light" :aria-expanded="fast" @click="fast=!fast">{{fast?'Fechar guia rápido':'Guia rápido'}}</button>
 <section class="box" v-if="fast"><strong>O que faço agora?</strong><p>{{task[2][0][1]}}</p>
 <b>Onde clico e o que preencho?</b><p>{{task[2][0][2]}}</p>
 <b>Próxima etapa</b><p>{{task[2][1][1]}}</p></section>
 <button type="button" ref="start" class="light" @click="go(0)">Como utilizar esta página?</button>
 <button type="button" class="light" aria-haspopup="dialog" @click="library">Central de ajuda</button>
 <small v-if="offer && owner"> O tutorial não altera dados. <button type="button" class="light" @click="dismiss">Ocultar dica</button></small>
 <details class="context-help"><summary>Entender os indicadores e termos desta tela</summary>
 <details v-for="[,title,text] in localTerms" :key="title"><summary>{{title}}</summary><p>{{text}}</p></details></details>
 <section v-if="step" ref="tour" class="tour box" role="region" aria-label="Tutorial">
 <div ref="step" tabindex="-1" aria-live="polite"><strong>Passo {{index+1}} de {{task[2].length}} · {{step[1]}}</strong>
 <p>{{step[2]}}</p><p>{{step[3]}}</p>
 <small v-if="missing">O controle não está visível agora. Confira os filtros, a etapa e sua permissão. O tutorial não abre registros.</small></div>
 <div class="tour-controls"><button type="button" :disabled="!index" @click="go(index-1)">Voltar</button>
 <button type="button" v-if="index+1<task[2].length" @click="go(index+1)">Avançar</button>
 <button type="button" @click="go(0)">Reiniciar</button><button type="button" @click="go(-1)">Encerrar</button></div>
 </section>
 </template>
 <dialog v-if="help" ref="library" aria-label="Central de ajuda" class="library" @close="help=false">
 <div class="line"><h2>Central de ajuda</h2><button type="button" @click="$refs.library.close()">Fechar ajuda</button></div>
 <label>Pesquisar na ajuda<input type="search" ref="search" v-model="query" placeholder="Ex.: confirmar duplicidade, telefone"></label>
 <label>Módulo<select v-model="module"><option value="">Todos os módulos</option><option v-for="(name,key) in modules" :value="key">{{name}}</option></select></label>
 <p role="status">{{results.tasks.length}} procedimentos · {{results.glossary.length}} explicações</p>
 <button type="button" class="light" @click="query=module='';$refs.search.focus()">Limpar pesquisa</button>
 <p v-if="!results.tasks.length && !results.glossary.length">Tente uma palavra, como aprovação, ou escolha Todos os módulos.</p>
 <h3>Procedimentos</h3>
 <details v-for="key in results.tasks" :key="key"><summary>{{modules[key]}} · {{lessons[key][0]}}</summary>
 <p>{{lessons[key][1]}}</p>
 <ol><li v-for="step in lessons[key][2]"><strong>{{step[1]}}</strong> {{step[2]}} {{step[3]}}</li></ol>
 <button type="button" v-if="!compact && page===key" @click="$refs.library.close();go(0)">Iniciar nesta tela</button></details>
 <h3>Glossário e campos</h3>
 <details v-for="[pages,title,text] in results.glossary" :key="title"><summary>{{title}}</summary>
 <small>{{pages.split(' ').map(key=>modules[key]||'Todas as telas').join(' · ')}}</small><p>{{text}}</p></details>
 </dialog></div>`,
};
