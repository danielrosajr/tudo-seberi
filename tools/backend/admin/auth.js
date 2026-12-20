import { draftWindow } from './retention.js';
import { failure } from './support.js';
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
      } catch (e) {
        this.message = failure(e, e.status, 'login').message;
      } finally {
        this.password = '';
        this.busy = false;
      }
    },
  },
  template: `<main class="login"><form class="box" @submit.prevent="submit"><img src="/logo.svg" width="60" alt=""><p class="eyebrow">Tudo Seberi · Administração</p>
 <h1>{{recovery?'Nova senha':reset?'Recuperar senha':'Entrar no painel'}}</h1>
 <p role="alert" v-if="message||notice||expired">{{message||notice||'Sessão expirada. Entre com a mesma conta em até 15 minutos nesta aba para retomar a edição.'}}</p>
 <Field v-if="!recovery" name="email" label="E-mail" help-topic="account" v-model="email" :required="true"/>
 <label v-if="!reset||recovery">Senha<input type="password" v-model="password" :minlength="recovery?10:1" :autocomplete="recovery?'new-password':'current-password'" required></label>
 <small v-if="recovery">Use pelo menos dez caracteres.</small><button :disabled="busy||!!invalid">{{busy?'Aguarde…':recovery?'Salvar senha':reset?'Enviar link':'Entrar'}}</button>
 <button v-if="!recovery" class="light" type="button" @click="reset=!reset;message='';password=''">{{reset?'Voltar':'Esqueci minha senha'}}</button>
 <small>Ambiente local · Acesso restrito</small></form></main>`,
};
export function watchAuth(state) {
  const drafts = draftWindow(state);
  document.addEventListener('visibilitychange', drafts.check);
  let version = 0,
    closing = false;
  const logout = async (expired = false) => {
    closing = true;
    version++;
    state.role = '';
    state.mfa = '';
    state.expired = expired;
    if (expired) drafts.suspend();
    else drafts.discard();
    state.recovery = false;
    const { error } = await client.auth.signOut({ scope: 'local' });
    closing = false;
    state.loading = false;
    if (error) state.notice = failure(error, error.status, 'login', true).message;
  };
  window.addEventListener('unauthorized', () => logout(true));
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'USER_UPDATED') return;
    const current = ++version;
    if (!session) {
      state.mfa = '';
      if (state.role && !closing) { state.expired = true; drafts.suspend(); }
      state.role = '';
      state.email = '';
      state.loading = false;
      state.recovery = false;
      return;
    }
    if (state.owner && !state.owner.startsWith(session.user.id + '-')) {
      state.role = '';
      drafts.discard();
    }
    if (event === 'PASSWORD_RECOVERY') {
      drafts.discard();
      state.recovery = true;
      state.role = '';
      state.loading = true;
    } else if (state.recovery) return;
    if (session.user.email !== state.email) {
      state.role = '';
      state.loading = true;
    }
    setTimeout(async () => {
      try {
        const role = await rpc('my_role');
        if (current !== version) return;
        state.mfa = ['challenge', 'enroll'].includes(role) ? role : '';
        if (state.mfa || state.recovery) {
          drafts.suspend();
          state.role = '';
          return;
        }
        state.notice = '';
        state.expired = false;
        if (!['admin', 'reviewer'].includes(role)) {
          state.notice = 'Esta conta não tem acesso ao painel.';
          await logout();
          return;
        }
        drafts.resume(session.user.id + '-' + role);
        state.email = session.user.email;
        state.role = role;
      } catch (e) {
        if (current === version) state.notice = e.message;
      } finally {
        if (current === version) state.loading = false;
      }
    }, 0);
  });
  return logout;
}
