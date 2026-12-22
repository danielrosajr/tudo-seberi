import { diagnose, catalog } from '/errors.js';
export const health = Vue.reactive({
  build: '',
  current: '',
  contract: '',
  migration: '20261216000100',
  online: false,
  stale: false,
  logs: [],
  latest: null,
  limit: 50,
});
let store;
export function persist(fn) {
  store = fn;
}
export function failure(error, status, operation, write = false) {
  const issue = diagnose(error, status, operation, write, health.build);
  health.latest = issue;
  const r = issue.report;
  if (store && health.admin)
    store({ code: r.codigo, operation: r.operacao, http: r.http, uncertain: r.gravidade === 'alta' }).catch(
      () => {
        health.unsaved = true;
      },
    );
  health.logs.unshift(issue.report);
  health.logs.splice(health.limit);
  return Object.assign(Error(issue.message), { issue });
}
export async function check(write = false) {
  try {
    const response = await fetch('/version', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error();
    const v = await response.json();
    health.build ||= v.build;
    health.current = v.build;
    health.editorial = v.editorial === true;
    health.canGenerate = health.editorial && v.canGenerate === true;
    health.contract = v.contract;
    health.online = true;
    health.stale = v.build !== health.build || v.contract !== health.migration || v.front !== 77;
  } catch {
    health.online = false;
    if (write) throw failure({}, 0, 'version');
    return;
  }
  if (write && health.stale) throw failure({ code: 'TS602' }, 409, 'version');
}
export const Support = {
  props: ['full'],
  data: () => ({ h: health, query: '', day: '', level: '', copied: '', checks: {} }),
  computed: {
    filtered() {
      return [...this.h.logs, ...(this.h.history || [])].filter(
        (x) =>
          [x.codigo, x.modulo, x.operacao].join(' ').toLowerCase().includes(this.query.toLowerCase()) &&
          x.data.startsWith(this.day) &&
          (!this.level || x.gravidade === this.level),
      );
    },
  },
  mounted() {
    if (this.full) this.test();
  },
  methods: {
    async test() {
      await check();
      try {
        const stored = await store(null);
        this.h.history = stored.map((x) => ({
          codigo: x.code,
          id: x.id,
          data: new Date(x.happened).toISOString(),
          operacao: x.operation,
          http: x.http,
          gravidade: x.uncertain ? 'alta' : 'aviso',
          modulo: x.code.split('-')[1],
          mensagem: catalog[x.code.slice(3)]?.[1],
        }));
      } catch {
        this.h.unsaved = true;
      }
      try {
        this.checks = await (await fetch('/health')).json();
      } catch {
        this.checks = { serviços: false };
      }
    },
    async copy(value) {
      try {
        await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
        this.copied = 'Relatório copiado.';
      } catch {
        this.copied = 'Selecione e copie os detalhes manualmente.';
      }
    },
    reload() {
      if (confirm('Atualizar agora? Alterações não salvas serão descartadas.')) location.reload();
    },
  },
  template: `<section v-if="full" class="box"><h2>Diagnóstico e suporte</h2>
 <p>Painel 0.3.0 · etapa 7.7 · {{h.build}} · servidor {{h.current}}</p><p>Banco {{h.online?'acessível':'sem resposta'}} · contrato {{h.contract||'indisponível'}} · migration necessária {{h.migration}} · {{!h.online?'sem confirmação':h.stale?'incompatível':'compatível'}}</p>
 <p v-for="(ok,name) in checks">{{name}} · {{ok?'disponível':'sem resposta'}}</p>
 <button @click="test">Verificar serviços</button><h3>Erros desta página e histórico protegido</h3><p>Memória da aba e cópias administrativas locais · até 100 eventos por 7 dias, com limpeza em consultas, registros e no monitor local quando agendado. Horários em UTC. A auditoria é independente.</p>
 <p v-if="h.unsaved">Não foi possível sincronizar todos os diagnósticos locais.</p><div class="grid"><label>Módulo, operação ou código<input placeholder="Ex.: TS-SYS-001" v-model="query"></label><label>Data<input type="date" v-model="day"></label><label>Gravidade<select v-model="level"><option value="">Todas</option><option>alta</option><option>aviso</option></select></label>
 <label>Máximo de erros<select v-model.number="h.limit" @change="h.logs.splice(h.limit)"><option>10</option><option>50</option><option>100</option></select></label></div>
 <button @click="copy({versao:h.build,contrato:h.contract,servicos:checks,erros:filtered})">Copiar relatório</button>{{copied}}
 <details v-for="r in filtered"><summary>{{r.data}} · {{r.codigo}} · {{r.operacao}}</summary><code>{{r}}</code><button @click="copy(r)">Copiar diagnóstico</button></details></section>
 <div v-else><section v-if="h.stale" role="alert" class="box"><strong>Nova versão ou contrato incompatível</strong><p>Gravações bloqueadas. Guarde suas alterações antes de atualizar. Se persistir, confira as migrations.</p><button @click="reload">Atualizar página</button></section>
 <section v-if="h.latest" class="box" role="alert"><b>{{h.latest.title}}</b><p>{{h.latest.reason}} {{h.latest.action}} {{h.latest.report.resultado}}</p>{{h.latest.report.codigo}}
 <details><summary>Detalhes técnicos</summary><code>{{h.latest.report}}</code></details>
 <button @click="copy(h.latest.report)">Copiar para suporte</button> {{copied}} <button v-if="h.latest.report.operacao==='version'" @click="test">Tentar novamente</button><button @click="h.latest=null">Dispensar</button></section></div>`,
};

// Mantém o foco dentro do formulário ou diálogo que originou a recusa.
export const Correction = {
  props:['message'],
  data:()=>({target:null}),
  mounted(){this.find();},
  beforeUnmount(){this.clear();},
  watch:{message(){this.find();}},
  methods:{
    clear(){
      this.target?.classList.remove('field-error');
      this.target?.removeEventListener('input',this.clear);
      this.target=null;
    },
    async find(){
      this.clear();
      const issue=health.latest;
      if(!issue?.field || issue.message!==this.message) return;
      await this.$nextTick();
      const scope=this.$el.closest('dialog,section,main');
      if(!scope) return;
      const control=scope.querySelector('[name="'+issue.field+'"]') || scope.querySelector('[aria-invalid=true]');
      if(!control || control.type==='hidden') return;
      this.target=control;
      control.classList.add('field-error');
      control.addEventListener('input',this.clear,{once:true});
    },
    focus(){
      if(!this.target) return;
      for(let node=this.target.parentElement;node;node=node.parentElement) if(node.tagName==='DETAILS') node.open=true;
      this.target.scrollIntoView({block:'center'});this.target.focus();
    },
  },
  template:`<span><button v-if="target" class="light" type="button" @click="focus">Corrigir campo</button></span>`,
};
