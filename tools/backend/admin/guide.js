// Cada etapa aponta para um elemento visível. Nunca aciona controles do painel.
export const guides = {
  mfa: [
    [
      '.security h2',
      'Abra o aplicativo autenticador. No primeiro uso, adicione a chave manual baseada em tempo sem compartilhar a tela.',
    ],
    [
      '.security input,.security button',
      'Digite o código atual e confirme. Sem o dispositivo, escolha um fator reserva ou solicite recuperação ao responsável.',
    ],
  ],
  login: [
    [
      '.login input',
      'Entre com o e-mail da conta deste ambiente. Confira o aviso de homologação antes de testar.',
    ],
    [
      '.login button.light',
      'Use Esqueci minha senha para receber o link. Na homologação, abra o Mailpit de testes.',
    ],
  ],
  inicio: [
    ['.cards a', 'Escolha um indicador para abrir os registros correspondentes.'],
    ['.bar', 'As barras comparam o avanço da revisão. Abra uma categoria para continuar a análise.'],
  ],
  publicacao: [
    ['.editorial h1', 'Separe revisão, autorização e distribuição. A geração local nunca envia dados para a internet.'],
    ['.editorial .cards', 'Escolha uma pendência. Use o nome ou município para chegar à ficha e resolver duplicidades antes de continuar.'],
    ['.editorial .steps', 'Abra Revisar, confira as etapas e salve o progresso. Uma edição posterior exige nova conferência.'],
    ['.editorial .consent', 'Registre somente autorização comprovada. Escolha campos e direitos, confira a prévia e aprove em uma ação separada.'],
    ['.editorial .release', 'Compare inclusões, alterações e retiradas. Confirme a geração local e verifique a integridade. O retorno mantém revogações.'],
  ],
  triagem: [
    ['.smart form select', 'Filtre por prioridade e município. Confira a competência histórica da fonte.'],
    [
      '.smart form button',
      'Gere a prévia e confira os excluídos. Aprovar permite criar rascunhos. A publicação exige outra revisão.',
    ],
  ],
  pares: [
    ['.smart h2', 'Abra um par e compare fontes, CNPJs e vínculos. A pontuação apenas sugere o principal.'],
    [
      '.match summary',
      'Escolha A ou B e documente a identidade. Prepare as decisões e confira bloqueios na prévia antes de aplicar.',
    ],
  ],
  conflitos: [
    ['.filters input,.filters select', 'Filtre as correspondências por evidência e situação.'],
    ['tbody button', 'Abra o par para comparar as diferenças. Se faltar evidência, escolha investigar.'],
  ],
  qualidade: [
    [
      '.smart .cards button',
      'Clique em uma pendência para filtrar. Combine várias ou clique novamente para retirar.',
    ],
    [
      '.smart tbody button',
      'Use Escolher colunas e abra uma célula para preencher o rascunho ou registrar uma avaliação privada.',
    ],
  ],
  acoes: [
    ['.smart form select', 'Use prioridade, situação e ordenação para organizar o trabalho.'],
    ['.smart tbody a', 'O nome abre a ficha ou candidato. A última coluna leva à pendência ou comparação.'],
  ],
  fila: [
    ['.filters input,.filters select', 'Filtre os candidatos pela situação.'],
    [
      'tbody button',
      'Abra o candidato, confira a origem e resolva conflitos antes de aprovar. Aprovação e publicação são etapas separadas.',
    ],
  ],
  fichas: [
    ['.filters input,.filters select', 'Localize a ficha pelo nome e confira a situação.'],
    [
      'tbody button',
      'Abra a ficha para editar o rascunho, ofertas ou imagens. Revise a autorização antes de publicar.',
    ],
  ],
  comercial: [
    ['.filters input,.filters select', 'Use a fase para separar os contatos que aguardam retorno.'],
    [
      '.board button,tbody button',
      'Abra uma empresa para registrar uma interação privada. Crie um compromisso para agendar o retorno.',
    ],
  ],
  agenda: [
    [
      '.filters input,.filters select',
      'Combine empresa e tipo. Os períodos comparam compromissos ativos pelo horário de São Paulo.',
    ],
    [
      'article',
      'Abra o nome para consultar a ficha ou o candidato. Use Editar para concluir ou cancelar o compromisso.',
    ],
  ],
  pedido: [
    ['.filters input,.filters select', 'Filtre solicitações por empresa e situação.'],
    ['article', 'Analise a evidência e registre o motivo. A decisão não muda automaticamente a ficha.'],
  ],
  usuarios: [
    ['.content h1', 'Confira o papel e o último acesso antes de alterar permissões.'],
    [
      '.actions',
      'Revogar o papel remove o acesso administrativo. Confira a seleção e justifique qualquer desativação.',
    ],
  ],
  metricas: [
    ['.content h1', 'A coleta pública está desativada. Consulte os totais agregados disponíveis.'],
    ['article', 'Compare os eventos por ficha. Uma visualização não comprova contato.'],
  ],
  categorias: [
    ['.content h1', 'Pesquise o nome antes de criar uma categoria.'],
    ['tbody button', 'Abra uma categoria para revisar o nome e o vínculo com a categoria superior.'],
  ],
  lotes: [
    [
      '.content input[type=file]',
      'Confira a origem do arquivo e se os dados são de teste antes de importar.',
    ],
    [
      'tbody button',
      'Consulte os lotes anteriores e revise erros e duplicidades antes de repetir uma carga.',
    ],
  ],
  historico: [
    ['.content h1', 'Consulte os eventos mais recentes para verificar uma alteração.'],
    ['tbody button', 'Compare registro e data. Use a paginação para localizar eventos anteriores.'],
  ],
  suporte: [
    [
      'main section.box h2',
      'Confira a versão e a compatibilidade com o banco. Preserve rascunhos antes de atualizar.',
    ],
    [
      'main section.box button',
      'Revise o diagnóstico antes de copiar. Compartilhe apenas o necessário pelo canal de suporte.',
    ],
  ],
};
export const Guide = {
  props: ['page', 'owner'],
  data: () => ({ index: -1, offer: false, guides }),
  computed: {
    key() {
      return ['guia-v1', location.origin, this.owner, this.page].join('/');
    },
  },
  mounted() {
    if (!this.owner) {
      this.offer = true;
      return;
    }
    try {
      this.offer = !localStorage.getItem(this.key);
    } catch {
      this.offer = true;
    }
  },
  beforeUnmount() {
    this.target?.classList.remove('guided');
  },
  methods: {
    dismiss() {
      this.offer = false;
      if (this.owner)
        try {
          localStorage.setItem(this.key, '1');
        } catch {}
    },
    async go(index) {
      this.dismiss();
      this.target?.classList.remove('guided');
      this.index = index;
      await this.$nextTick();
      if (index < 0) {
        this.$refs.start?.focus();
        return;
      }
      const root = this.$el.closest('main') || document;
      this.target =
        root.querySelector(guides[this.page][index][0]) || root.querySelector('h1,h2,.login form');
      this.target?.classList.add('guided');
      this.target?.scrollIntoView({ block: 'center', inline: 'nearest' });
      this.$refs.step?.focus({ preventScroll: true });
    },
  },
  template: `<div class="guide" @keydown.esc="go(-1)">
 <button ref="start" class="light" @click="go(0)">Como utilizar esta página?</button>
 <span v-if="offer"> Tutorial opcional <button class="light" @click="dismiss">Pular</button></span>
 <section v-if="index>=0" class="tour box" role="region" aria-label="Tutorial">
 <p ref="step" tabindex="-1" aria-live="polite">Passo {{index+1}} de {{guides[page].length}} · {{guides[page][index][1]}}</p>
 <button :disabled="!index" @click="go(index-1)">Voltar</button>
 <button v-if="index+1<guides[page].length" @click="go(index+1)">Avançar</button>
 <button @click="go(0)">Reiniciar</button><button @click="go(-1)">Pular</button><button @click="go(-1)">Encerrar</button>
 </section></div>`,
};
