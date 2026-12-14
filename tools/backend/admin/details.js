import { list, rpc } from './api.js';
const fields = {
  nome: 'Nome comercial',
  municipio: 'Cidade',
  uf: 'UF',
  endereco: 'Endereço comercial',
  telefone: 'Telefone comercial',
  whatsapp: 'WhatsApp comercial (somente números)',
  site: 'Site (https://)',
  descricao: 'Descrição',
  palavras_chave: 'Palavras-chave',
};
export const Details = {
  props: ['row', 'section', 'admin'],
  emits: ['close', 'refresh'],
  data: () => ({
    edit: false,
    form: {},
    fields,
    categories: [],
    reason: '',
    task: '',
    error: '',
    busy: false,
    authorized: false,
  }),
  async mounted() {
    this.$refs.dialog.showModal();
    if (!this.row.id) this.start(this.row.origem);
  },
  methods: {
    label(k) {
      return (
        fields[k] ||
        {
          id: 'Identificador',
          cnpj: 'CNPJ',
          situacao: 'Situação',
          ficha: 'Ficha vinculada',
          origem: 'ID da origem',
          lote: 'Lote',
          category_id: 'Código da categoria',
          cnpj_anterior: 'CNPJ anterior',
          cidade_anterior: 'Cidade anterior',
          referencia: 'Referência',
          depois: 'Depois',
        }[k] ||
        k.charAt(0).toUpperCase() + k.slice(1)
      );
    },
    async start(source) {
      this.error = '';
      this.edit = true;
      this.form = Object.fromEntries(
        Object.keys(fields).map((k) => [k, this.row.id && !source ? this.row[k] || '' : '']),
      );
      if (this.row.id && !source) this.form.id = this.row.id;
      if (source) this.form.origem = source;
      this.form.categoria = this.row.category_id || '';
      if (this.section === 'categorias') return;
      try {
        let page = 1;
        this.categories = [];
        while (true) {
          const { rows, total } = await list('categorias', {}, page++);
          this.categories.push(...rows);
          if (!rows.length || this.categories.length >= total) break;
        }
      } catch (e) {
        this.error = e.message;
      }
    },
    async submit() {
      this.busy = true;
      this.error = '';
      try {
        const op = this.task;
        if (['aprovado', 'rejeitado'].includes(op)) {
          await rpc('decide_candidate', {
            candidate_id: this.row.origem,
            decision: op,
            justification: this.reason,
          });
        } else {
          const entry =
            op === 'salvar'
              ? this.form
              : op === 'categoria'
                ? { id: this.row.id, nome: this.form.nome }
                : { id: this.row.id, motivo: this.reason, resultado: op, autorizado: this.authorized };
          await rpc('panel_write', {
            operation: ['mesmo', 'distintos'].includes(op) ? 'resolver' : op,
            entry,
          });
        }
        this.$emit('refresh', op === 'salvar' ? 'Ficha salva como rascunho.' : 'Alteração registrada.');
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
  template: `<dialog ref="dialog" @cancel.prevent="!busy&&$emit('close')" aria-label="Detalhes">
 <div class="line"><h2>{{task?'Confirmar ação':edit?'Dados comerciais':'Detalhes'}}</h2><button class="light" :disabled="busy" @click="$emit('close')">Fechar</button></div>
 <p v-if="error" role="alert">{{error}}</p>
 <form v-if="task" @submit.prevent="submit">
 <p>{{task}} · {{form.nome||row.nome}}</p>
 <p v-if="task==='salvar'">A edição retira a ficha do catálogo até nova publicação.</p>
 <p v-if="task==='mesmo'">A correspondência fica registrada sem juntar fichas. Rejeite o candidato redundante.</p>
 <label v-if="['mesmo','distintos','rejeitado'].includes(task)">Justificativa<textarea required minlength="3" v-model.trim="reason"></textarea></label>
 <label v-if="task==='publicar'"><input type="checkbox" required v-model="authorized"> Revisei os campos e confirmo a autorização para divulgação comercial.</label>
 <div class="actions"><button :disabled="busy">Confirmar</button><button class="light" type="button" @click="task='';error=''" :disabled="busy">Voltar</button></div>
 </form>
 <form v-else-if="edit" @submit.prevent="task=section==='categorias'?'categoria':'salvar'">
 <label v-if="section==='categorias'">Nome da categoria<input v-model.trim="form.nome" required></label>
 <template v-else><p>Preencha somente dados comerciais autorizados. Não inclua dados pessoais do cadastro.</p>
 <label>Categoria<select required v-model="form.categoria"><option value="">Selecione</option><option v-for="c in categories" :value="c.id">{{c.nome}}</option></select></label>
 <p v-if="!categories.length">Cadastre uma categoria antes de salvar.</p>
 <div class="grid"><label v-for="(title,k) in fields">{{title}}<input v-model.trim="form[k]" :required="['nome','municipio','uf'].includes(k)" :maxlength="k==='uf'?2:500"></label></div>
 <h3>Prévia pública</h3><p>{{form.nome}} · {{form.municipio}} {{form.uf}}</p><p>{{form.descricao}}</p></template>
 <button>Salvar</button></form>
 <template v-else>
 <div v-if="section==='conflitos'" class="compare"><section><h3>Entrada</h3>{{row.nome}} · {{row.municipio}}<p>{{row.cnpj}} · {{row.entrada}}</p></section>
 <section><h3>Existente</h3>{{row.anterior}} · {{row.cidade_anterior}}<p>{{row.cnpj_anterior}} · {{row.existente}}</p></section></div>
 <section v-if="section==='fichas'" class="box"><small>Prévia do perfil público</small><h2>{{row.nome}}</h2>{{row.categoria}} · {{row.municipio}} / {{row.uf}}<p>{{row.descricao}}</p><p v-for="k in ['endereco','telefone','whatsapp','site']">{{row[k]}}</p></section>
 <h3>Informações internas</h3>
 <dl><template v-for="(value,k) in row"><template v-if="value!==null&&value!==''"><dt>{{label(k)}}</dt><dd>{{typeof value==='boolean'?(value?'Sim':'Não'):value}}</dd></template></template></dl>
 <div class="actions" v-if="admin">
 <template v-if="section==='fila'&&row.situacao==='pendente'"><button :disabled="row.conflito" @click="task='aprovado'">Aprovar</button><button class="light" @click="task='rejeitado'">Rejeitar</button></template>
 <button v-if="section==='fila'&&row.situacao==='aprovado'&&!row.ficha" @click="start(row.origem)">Criar ficha em branco</button>
 <template v-if="section==='conflitos'&&row.situacao==='pendente'"><button @click="task='mesmo'">Confirmar correspondência</button><button class="light" @click="task='distintos'">São distintos</button></template>
 <button v-if="['categorias','fichas'].includes(section)&&row.situacao!=='arquivado'" @click="start()">Editar</button>
 <template v-if="section==='fichas'"><button v-if="row.situacao==='arquivado'" @click="task='restaurar'">Restaurar</button>
 <template v-else><button v-if="row.situacao==='publicado'" @click="task='despublicar'">Despublicar</button><button v-else @click="task='publicar'">Publicar</button>
 <button class="light" @click="task='arquivar'">Arquivar</button></template></template></div></template></dialog>`,
};
