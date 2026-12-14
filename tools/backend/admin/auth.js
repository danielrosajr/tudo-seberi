import { Field } from './field.js';
import { problem } from '../validation.js';
import { client, rpc } from './api.js';
export const Login = {
  components: { Field },
  computed: {
    invalid() {
      return (
        (!this.recovery && problem('email', this.email, true)) ||
        ((!this.reset || this.recovery) && this.password.length < (this.recovery ? 10 : 1))
      );
    },
  },
  props: ['expired', 'recovery', 'notice'],
  data: () => ({ busy: false, email: '', password: '', reset: false, message: '' }),
  methods: {
    async submit() {
      if (this.busy || this.invalid) return;
      this.email = this.email.trim();
      this.busy = true;
      this.message = '';
      try {
        if (this.recovery) {
          const { error } = await client.auth.updateUser({ password: this.password });
          if (error) throw error;
          await client.auth.signOut({ scope: 'local' });
          this.message = 'Senha alterada. Entre novamente.';
        } else if (this.reset) {
          const { error } = await client.auth.resetPasswordForEmail(this.email, {
            redirectTo: location.origin + '/',
          });
          if (error) throw error;
          this.message = 'Se a conta existir, abra o link no Mailpit local neste navegador.';
        } else {
          const { error } = await client.auth.signInWithPassword({
            email: this.email,
            password: this.password,
          });
          if (error) throw error;
        }
      } catch {
        this.message =
          this.reset || this.recovery
            ? 'Não foi possível recuperar a senha. Confira o link ou aguarde e tente novamente.'
            : 'Confira e-mail, senha e conexão local.';
      } finally {
        this.password = '';
        this.busy = false;
      }
    },
  },
  template: `<main class="login"><form class="box" @submit.prevent="submit"><img src="/logo.svg" width="60" alt=""><p class="eyebrow">Tudo Seberi · Administração</p>
 <h1>{{recovery?'Nova senha':reset?'Recuperar senha':'Entrar no painel'}}</h1>
 <p role="alert" v-if="message||notice||expired">{{message||notice||'Sessão expirada. Entre novamente.'}}</p>
 <Field v-if="!recovery" name="email" label="E-mail" v-model="email" :required="true"/>
 <label v-if="!reset||recovery">Senha<input type="password" v-model="password" :minlength="recovery?10:1" :autocomplete="recovery?'new-password':'current-password'" required></label>
 <small v-if="recovery">Use pelo menos dez caracteres.</small><button :disabled="busy||!!invalid">{{busy?'Aguarde…':recovery?'Salvar senha':reset?'Enviar link':'Entrar'}}</button>
 <button v-if="!recovery" class="light" type="button" @click="reset=!reset;message='';password=''">{{reset?'Voltar':'Esqueci minha senha'}}</button>
 <small>Ambiente local · Acesso restrito</small></form></main>`,
};
export function watchAuth(state) {
  let version = 0,
    closing = false;
  const logout = async (expired = false) => {
    closing = true;
    version++;
    state.role = '';
    state.expired = expired;
    state.recovery = false;
    const { error } = await client.auth.signOut({ scope: 'local' });
    closing = false;
    state.loading = false;
    if (error) state.notice = 'Não foi possível encerrar a sessão. Confira a conexão.';
  };
  window.addEventListener('unauthorized', () => logout(true));
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'USER_UPDATED') return;
    const current = ++version;
    if (!session) {
      if (state.role && !closing) state.expired = true;
      state.role = '';
      state.email = '';
      state.loading = false;
      state.recovery = false;
      return;
    }
    if (event === 'PASSWORD_RECOVERY') {
      state.recovery = true;
      state.role = '';
      state.loading = false;
      return;
    }
    if (state.recovery) return;
    if (session.user.email !== state.email) {
      state.role = '';
      state.loading = true;
    }
    setTimeout(async () => {
      try {
        const role = await rpc('my_role');
        if (current !== version) return;
        state.notice = '';
        state.expired = false;
        if (!['admin', 'reviewer'].includes(role)) {
          state.notice = 'Esta conta não tem acesso ao painel.';
          await logout();
          return;
        }
        state.email = session.user.email;
        state.role = role;
      } catch {
        if (current === version) await logout(true);
      } finally {
        if (current === version) state.loading = false;
      }
    }, 0);
  });
  return logout;
}
