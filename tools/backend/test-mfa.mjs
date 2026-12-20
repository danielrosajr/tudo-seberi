import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
// RFC 6238. Somente para o segredo temporário da conta sintética.
export function totp(secret) {
  const bits = [...secret]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', key).update(counter).digest();
  return String((hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
export async function exerciseMfa({ sql, client, key, ok, provision, denied }) {
  assert.match(process.env.TEST_PROJECT, /^seberi-test-[a-z0-9]+$/);
  const credentials = { email: 'totp-' + randomUUID() + '@example.com', password: randomUUID() + 'Aa1!' };
  const { user } = ok(await provision.auth.admin.createUser({ ...credentials, email_confirm: true }));
  assert.match(user.id, /^[a-f0-9-]{36}$/);
  sql("insert into review.roles(user_id,role_name) values('" + user.id + "','admin')");
  const api = client(key),
    other = client(key);
  ok(await api.auth.signInWithPassword(credentials));
  ok(await other.auth.signInWithPassword(credentials));
  sql('update review.security_settings set require_mfa=true');
  assert.equal(ok(await api.rpc('my_role')), 'enroll');
  await denied(api.rpc('panel_stats'));
  await denied(api.rpc('editorial_read'));
  const mfa = api.auth.mfa;
  const factor = ok(await mfa.enroll({ factorType: 'totp' }));
  const verify = (code) => mfa.challengeAndVerify({ factorId: factor.id, code });
  const code = totp(factor.totp.secret);
  assert.ok((await verify(code === '000000' ? '111111' : '000000')).error);
  ok(await verify(totp(factor.totp.secret)));
  console.log('OK cadastro TOTP com rejeição de código inválido');
  assert.equal(ok(await api.rpc('my_role')), 'admin');
  ok(await api.rpc('panel_stats'));
  assert.equal(ok(await api.rpc('editorial_read')).contract, 'editorial-1');
  sql('update review.security_settings set require_mfa=false');
  await denied(other.rpc('panel_stats'));
  ok(await other.auth.signInWithPassword(credentials));
  assert.equal(ok(await other.rpc('my_role')), 'challenge');
  await denied(other.rpc('panel_stats'));
  await denied(other.rpc('photo_access', { ficha: 'x' }));
  await denied(other.rpc('panel_write', { operation: 'categoria', entry: { nome: 'Ensaio' } }));
  sql("delete from auth.sessions where user_id='" + user.id + "'");
  await denied(api.rpc('panel_stats'));
  await denied(api.rpc('editorial_read'));
  if (process.env.TEST_BROWSER) {
    const fresh = { ...credentials, email: 'browser-' + randomUUID() + '@example.com' };
    const { user: tester } = ok(await provision.auth.admin.createUser({ ...fresh, email_confirm: true }));
    assert.match(tester.id, /^[a-f0-9-]{36}$/);
    sql("insert into review.roles(user_id,role_name) values('" + tester.id + "','admin')");
    await browserMfa(fresh);
    sql("select review.enforce_mfa('EXIGIR MFA NESTA INSTANCIA')");
    assert.equal(sql('select require_mfa from review.security_settings'), 't');
    sql('update review.security_settings set require_mfa=false');
  }
  console.log('OK MFA obrigatório, AAL1 bloqueado e sessão AAL2 revogada');
  return { credentials, secret: factor.totp.secret, factorId: factor.id };
}

async function browserMfa(credentials) {
  const { createRequire } = await import('node:module');
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(10000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const login = async () => {
      await page.getByLabel('E-mail').fill(credentials.email);
      await page.locator('[type=password]').fill(credentials.password);
      await button('Entrar').click();
    };
    await page.goto('http://127.0.0.1:5274/#/admin/inicio');
    await login();
    await page.locator('nav').waitFor();
    await page.locator('summary').filter({ hasText: 'Segurança da conta' }).click();
    await button('Configurar autenticador').click();
    const secret = await page.locator('.security code').innerText();
    const confirm = async () => {
      await page.getByLabel('Código do autenticador').fill(totp(secret));
      await button('Confirmar código').click();
    };
    await confirm();
    await page.getByText(/Autenticador confirmado/).waitFor();
    await button('Sair').click();
    await login();
    await page.getByLabel('Código do autenticador').waitFor();
    assert.equal(await page.locator('nav').count(), 0);
    await new Promise((resolve) => setTimeout(resolve, 31000 - (Date.now() % 30000)));
    await confirm();
    await page.locator('nav').waitFor();
    await button('Sair').click();
    console.log('OK configuração e novo login TOTP no celular');
  } finally {
    await browser.close();
  }
}
