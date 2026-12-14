import { localClient } from './local.mjs';
try {
  const client = await localClient();
  const { data, error } = await client.from('businesses').select('id,publicar,verificacao').limit(10);
  if (error || !data.every((r) => r.publicar && r.verificacao === 'verificado')) throw Error();
  console.log('Leitura anônima local concluída. Registros na amostra:', data.length);
} catch {
  console.error('Não foi possível validar a leitura local. Confira API, migrations e chave publicável.');
  process.exitCode = 1;
}
