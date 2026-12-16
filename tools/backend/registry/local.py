"""Carga local com transação única. Entrada e saídas sensíveis nunca vão ao terminal."""
import base64
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
from .prepare import ROOT, check, preview


def execute(sql):
    result = subprocess.run(['docker','--host','unix:///var/run/docker.sock','exec','-i',
        'supabase_db_tudo-seberi','psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],
        input=sql,text=True,capture_output=True)
    if result.returncode:
        # Diagnóstico sem expor a entrada do COPY ou valores de chaves.
        import re
        print('SQLSTATE',re.findall(r'ERROR:  ([A-Z0-9]{5}):', result.stderr))
        for label in ['Contrato inválido','Cadastro fora do contrato','Pares inválidos','Par sem cadastro',
                      'Tamanho inválido','Destino','Integridade','Acesso','Troca de contexto']:
            if label in result.stderr:
                print(label)
        raise SystemExit('Falha na validação local. Confira o lote antes de repetir.')
    return result.stdout.strip()


def main():
    check(sys.argv[1:] in (['--check'],['--apply-local']),'modo')
    check(os.getenv('SEBERI_ENV','local')=='local' and os.getenv('NODE_ENV')!='production'
          and not os.getenv('TEST_PROJECT') and not os.getenv('SEBERI_TEST'),'ambiente')
    if sys.argv[1]=='--apply-local':
        check(os.getenv('SEBERI_CONFIRM_IMPORT')=='tudo-seberi','confirmação do destino')
    port=subprocess.check_output(['docker','--host','unix:///var/run/docker.sock','port',
                                 'supabase_db_tudo-seberi','5432/tcp'],text=True).strip()
    check(port=='127.0.0.1:54322','porta local')
    bundle,report=preview()
    dest=ROOT/'etapa5'
    check(bundle==json.loads((dest/'previa.json').read_text()) and
          report==json.loads((dest/'taxonomia.json').read_text()),'prévia mudou')
    check(len({r['cnpj'] for r in bundle['records'] if r['cnpj']})==1693,'CNPJs')
    check(len(set(r['original'] for r in bundle['records']))==68,'categorias')
    check(sum(not r['cnpj'] for r in bundle['records'])==63,'sem CNPJ')
    backup=max((ROOT/'backups').glob('*-v0.3.0-dev-*/data.dump'),key=lambda p:p.stat().st_mtime)
    check(not (backup.stat().st_mode & 0o077) and not (backup.parent.stat().st_mode & 0o077)
          and hashlib.sha256(backup.read_bytes()).hexdigest()==(backup.parent/'checksum').read_text().split()[0],'backup')
    check(execute("select count(*) from supabase_migrations.schema_migrations where version in ('20261215000100','20261215000200');")=='2','migrations')
    encoded=base64.b64encode(json.dumps(bundle,ensure_ascii=False).encode()).decode()
    sql=(dest_script/'verify.sql').read_text().replace('BUNDLE_BASE64',encoded)
    apply=sys.argv[1]=='--apply-local'
    output=execute(sql+('\ncommit;' if apply else '\nrollback;'))
    summary=json.loads(output.splitlines()[-1])
    print('COMMIT' if apply else 'ROLLBACK',summary)
    if apply:
        os.umask(0o077)
        (dest/'resultado.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))


dest_script=Path(__file__).resolve().parent
if __name__=='__main__':
    main()
