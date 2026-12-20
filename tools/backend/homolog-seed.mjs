import {assertLocal, editorial, apiPort, panelPort} from './environment.mjs';
assertLocal();
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { validCnpj } from './validation.js';
import { sample } from './test-registry.mjs';

const project = editorial ? 'seberi-editorial' : 'seberi-homolog';
const folder = process.cwd() + (editorial ? '/private/editorial' : '/private/homolog');
const run = (cmd, args, input) => execFileSync(cmd, args, { encoding: 'utf8', input, stdio: 'pipe' }).trim();
const docker = (...args) => run('docker', ['--host', 'unix:///var/run/docker.sock', ...args]);
const sql = (input) =>
  run(
    'docker',
    [
      '--host',
      'unix:///var/run/docker.sock',
      'exec',
      '-i',
      'supabase_db_' + project,
      'psql',
      '-XqAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'postgres',
    ],
    input,
  );
let step = 'validar isolamento';
const credential = folder + '/acesso.txt';
const ok = ({ data, error }) => {
  if (error) throw Error();
  return data;
};

function fixtures() {
  const areas = ['Alimentação', 'Tecnologia', 'Serviços', 'Artesanato'];
  const records = Array.from({ length: 40 }, (_, i) => {
    const registered = i % 4 !== 3;
    const base = 'HMLG' + String(i).padStart(4, '0') + '0001';
    const cnpj = registered
      ? Array.from({ length: 100 }, (_, n) => base + String(n).padStart(2, '0')).find(validCnpj)
      : '';
    const preliminar = registered ? '' : 'TS-' + String(i).padStart(4, '0');
    const nome =
      ['Café Neblina', 'Oficina Pixel', 'Ateliê Prisma', 'Mercado Planeta'][i] || 'Loja de ensaio ' + (i + 1);
    const categoria = areas[i % 4];
    return {
      ...sample.records[registered ? 0 : 1],
      nome: nome + ' · Fictício',
      nome_fantasia: i % 5 === 4 ? '' : nome + ' · Fictício',
      municipio: 'Seberi',
      cnpj,
      preliminar,
      id: registered ? 'rfb-' + cnpj : 'pre-' + preliminar,
      categoria,
      original: categoria,
      origem: registered ? 'Espelho simulado' : 'Cadastro de ensaio',
      prioridade: i < 24 ? 'Alta' : i < 32 ? 'Média' : 'Baixa',
    };
  });
  const edges = [
    [8, 11],
    [12, 15],
    [16, 19],
    [19, 20],
    [24, 25],
  ].map(([x, y]) => {
    records[y].nome = records[x].nome;
    const [a, b] = [records[x].id, records[y].id].sort();
    return { a, b, evidencia: 'Nome semelhante em fontes simuladas' };
  });
  return { records, edges, source: createHash('sha256').update(JSON.stringify(records)).digest('hex') };
}
async function seed() {
  assert.equal(process.env.TEST_PROJECT, project);
  assert.equal(process.env.SEBERI_TEST, folder);
  assert.equal(docker('port', 'supabase_kong_' + project, '8000/tcp'), '127.0.0.1:' + apiPort);
  const env = parseEnv(run('supabase', ['--workdir', folder, 'status', '-o', 'env']));
  assert.equal(env.API_URL, 'http://127.0.0.1:' + apiPort);
  if (existsSync(credential)) {
    assert.equal(sql("select count(*) from auth.users where email='admin-homolog@example.test'"), '1');
    return;
  }
  assert.equal(sql('select (select count(*) from auth.users)+(select count(*) from review.candidates)'), '0');
  const client = (key) =>
    createClient(env.API_URL, key, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: (url, options) => fetch(url, { ...options, redirect: 'error' }) },
    });
  step = 'provisionar contas sintéticas';
  const admin = client(env.SECRET_KEY || env.SERVICE_ROLE_KEY);
  const api = client(env.PUBLISHABLE_KEY);
  const credentials = [];
  for (const role of ['admin', 'reviewer', 'member']) {
    const email = role + '-homolog@example.test',
      password = randomUUID() + 'Aa1!';
    const { user } = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
    assert.match(user.id, /^[a-f0-9-]{36}$/);
    if (role !== 'member') sql(`insert into review.roles(user_id,role_name) values('${user.id}','${role}')`);
    if (role === 'admin') ok(await api.auth.signInWithPassword({ email, password }));
    credentials.push(email + '  ' + password);
  }
  const session = ok(await api.auth.getSession()).session;
  const rpc = async (name, args) => ok(await api.rpc(name, args));
  const write = (operation, entry) => rpc('panel_write', { operation, entry });
  step = 'criar candidatos simulados';
  const bundle = fixtures();
  const result = JSON.parse(
    sql(`set seberi.destination='local-operator';set request.jwt.claim.sub='${session.user.id}';
 select review.import_registry($data$${JSON.stringify(bundle)}$data$);`),
  );
  assert.equal(result.added, 40);
  const categories = {};
  for (const r of bundle.records.slice(0, 8)) {
    const i = bundle.records.indexOf(r);
    step = 'preparar situação ' + i;
    await rpc('decide_candidate', {
      candidate_id: r.id,
      decision: i === 6 ? 'rejeitado' : 'aprovado',
      justification: 'Ensaio local',
    });
    if (i >= 4) continue;
    categories[r.categoria] ??= await write('categoria', { nome: r.categoria });
    const entry = {
      nome: r.nome,
      categoria: categories[r.categoria],
      municipio: 'Seberi',
      uf: 'RS',
      origem: r.id,
    };
    if (i !== 2)
      Object.assign(entry, {
        descricao: 'Perfil fictício para homologação local.',
        endereco: 'Rua de Ensaio, s/n',
        cep: '00000000',
        site: 'https://example.test',
      });
    const ficha = await write('salvar', entry);
    const candidate = (await rpc('panel_list', { section: 'fila', filters: { q: r.nome } })).rows.find(
      (x) => x.ficha === ficha,
    );
    if (i === 0 || i === 1)
      await write('acompanhar', {
        id: candidate.id,
        versao: candidate.versao,
        etapa: 'Verificado',
        fonte: 'Simulação local',
        confirmado: 'Dados fictícios do cenário',
      });
    if (i === 2) continue;
    step = 'criar perfil e ofertas';
    for (const [kind, nome] of [
      ['produto', i ? 'Peça de ensaio' : 'Pamonha de teste'],
      ['servico', i ? 'Reparo fictício' : 'Entrega simulada'],
    ])
      await write('oferta', { listing_id: ficha, kind, nome });
    const profile = await rpc('profile_edit', { ficha });
    await rpc('profile_edit', {
      ficha,
      revision: profile.revision,
      changes: {
        horarios: { Segunda: '08:30-12:00, 13:00-17:00' },
        opcoes: { Entrega: 'Sim' },
        email: 'contato@example.test',
      },
    });
    step = 'criar CRM e agenda';
    await rpc('save_work', {
      entry: {
        tipo: 'interacao',
        candidato: candidate.id,
        data: { resumo: 'Contato de ensaio', canal: 'Pesquisa online', resultado: 'Solicitou retorno' },
      },
    });
    await rpc('save_work', {
      entry: {
        tipo: 'agenda',
        candidato: candidate.id,
        quando: new Date(Date.now() + (i - 1) * 86400000).toISOString(),
        data: { resumo: 'Retorno de ensaio', assunto: 'Retornar contato', prioridade: 'Alta' },
      },
    });
    await rpc('save_work', {
      entry: {
        tipo: 'pedido',
        ficha,
        data: { resumo: 'Pedido fictício', assunto: i ? 'Correção' : 'Reivindicação' },
      },
    });
    if (i > 1) continue;
    step = 'enviar imagens sintéticas ao Storage de homologação';
    for (const [slot, color] of [
      ['logo', '#246145'],
      ['capa', '#412569'],
      ['foto1', '#ba4728'],
    ]) {
      const body = execFileSync('python3', [
        '-I',
        '-c',
        `from PIL import Image, ImageDraw
import sys
im=Image.new("RGB",(460 if sys.argv[1]=="logo" else 960,460),sys.argv[2])
d=ImageDraw.Draw(im)
d.ellipse((45,45,415,415),fill="#ffda87")
d.polygon([(60,350),(240,100),(420,350)],fill="#184552")
d.text((180,290),"TUDO SEBERI | DEMO",fill="white")
im.save(sys.stdout.buffer,format="PNG")`,
        slot,
        color,
      ]);
      const origin = 'http://127.0.0.1:' + panelPort;
      const response = await fetch(origin + '/media?ficha=' + ficha + '&slot=' + slot, {
        method: 'POST',
        headers: { Origin: origin, Authorization: 'Bearer ' + session.access_token },
        body,
        redirect: 'error',
      });
      assert.equal(response.status, 200);
    }
    if (!editorial && i === 0) await write('publicar', { id: ficha, autorizado: true });
  }
  step = 'validar catálogo';
  assert.equal(ok(await client(env.PUBLISHABLE_KEY).from('businesses').select('id')).length, editorial ? 0 : 1);
  await api.auth.signOut();
  writeFileSync(credential, credentials.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
  console.log('40 candidatos sintéticos, cinco pares e quatro fichas de ensaio.');
}
seed().catch(() => {
  console.error(
    'Falha ao ' +
      step +
      '. Confira os serviços. Não reinicialize o projeto.',
  );
  process.exitCode = 1;
});
