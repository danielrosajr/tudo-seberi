import { client } from './api.js';
import { check } from './support.js';

const auth = client.auth;
async function result(operation) {
  const { data, error } = await operation;
  if (error) throw error;
  return data;
}
export const Authenticator = {
  props: ['mode'],
  emits: ['leave', 'verified'],
  data: () => ({
    busy: false,
    code: '',
    secret: '',
    factors: [],
    id: '',
    message: '',
    error: '',
    loaded: false,
  }),
  mounted() {
    this.load();
  },
  beforeUnmount() {
    this.secret = this.code = '';
  },
  methods: {
    async run(action) {
      if (this.busy) return;
      this.busy = true;
      this.error = this.message = '';
      try {
        await check(true);
        await action();
      } catch (e) {
        this.error =
          e.issue?.message ||
          (e.status === 429
            ? 'Aguarde antes de tentar novamente.'
            : 'Não foi possível concluir. Confira o horário automático, o código mais recente e a conexão. TS-AUTH-003');
      } finally {
        this.code = '';
        this.busy = false;
      }
    },
    load() {
      return this.run(async () => {
        this.factors = (await result(auth.mfa.listFactors())).totp;
        this.id = this.factors[0]?.id || '';
        this.loaded = true;
      });
    },
    enroll() {
      return this.run(async () => {
        const factor = await result(
          auth.mfa.enroll({
            factorType: 'totp',
            issuer: 'Tudo Seberi ' + location.port,
            friendlyName: 'Autenticador ' + new Date().toISOString(),
          }),
        );
        this.id = factor.id;
        this.secret = factor.totp.secret;
      });
    },
    verify() {
      return this.run(async () => {
        if (!/^\d{6}$/.test(this.code)) return;
        await result(auth.mfa.challengeAndVerify({ factorId: this.id, code: this.code }));
        this.secret = '';
        this.message = 'Autenticador confirmado. Na próxima entrada, use o código além da senha.';
        this.$emit('verified');
        this.factors = (await result(auth.mfa.listFactors())).totp;
        this.id = this.factors[0]?.id || '';
      });
    },
    cancel() {
      return this.run(async () => {
        await result(auth.mfa.unenroll({ factorId: this.id }));
        this.secret = '';
        this.id = this.factors[0]?.id || '';
      });
    },
    revoke() {
      if (confirm('Encerrar todas as outras sessões desta conta?'))
        return this.run(async () => {
          await result(auth.signOut({ scope: 'others' }));
          this.message = 'Outras sessões encerradas.';
        });
    },
  },
  template: `<section class="box security"><h2>Autenticador em duas etapas</h2>
 <ol><li>Abra um aplicativo autenticador e escolha adicionar uma chave manual.</li><li>Use uma chave baseada em tempo. Mantenha a chave privada, sem enviá-la ao suporte.</li><li>Digite o código de seis dígitos para confirmar. Cadastre um segundo dispositivo de reserva antes de trocar o primeiro.</li></ol>
 <p v-if="error" role="alert">{{error}} <Correction :message="error"/></p><p role="status">{{busy?'Aguarde…':message}}</p>
 <fieldset :disabled="busy">
 <button v-if="!loaded" @click="load">Consultar autenticadores</button>
 <template v-else>
 <p v-if="factors.length">{{factors.length}} autenticador(es) confirmado(s)</p>
 <button v-if="!secret&&mode!=='challenge'" @click="enroll">{{factors.length?'Cadastrar autenticador reserva':'Configurar autenticador'}}</button>
 <template v-if="secret"><p>Chave para cadastro manual</p><code>{{secret}}</code><button class="light" @click="cancel">Cancelar configuração</button></template>
 <form v-if="secret||mode==='challenge'" @submit.prevent="verify">
 <label v-if="factors.length>1&&!secret">Dispositivo<select v-model="id"><option v-for="(f,i) in factors" :value="f.id">{{f.friendly_name||'Autenticador '+(i+1)}}</option></select></label>
 <label>Código do autenticador<input placeholder="6 dígitos" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" v-model.trim="code"></label>
 <button :disabled="!id||code.length!==6">Confirmar código</button></form>
 <p>Perdeu o dispositivo? Use o reserva ou solicite a recuperação ao responsável. Trocar a senha mantém a segunda etapa.</p>
 <button v-if="!mode" class="light" @click="revoke">Encerrar outras sessões</button></template>
 <button v-if="mode" class="light" @click="$emit('leave')">Sair</button></fieldset></section>`,
};
