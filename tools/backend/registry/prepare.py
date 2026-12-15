"""Prévia offline. Os dados brutos nunca saem da pasta privada."""
import csv, datetime, hashlib, json, os, re, unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3] / 'private'
GROUPS = {
 'Alimentação': 'Lanchonetes e bares|Restaurantes|Alimentação e encomendas|Padarias e confeitarias',
 'Mercados e supermercados': 'Mercados|Bebidas|Alimentos e conveniências|Hortifrúti|Açougues e pescados',
 'Saúde': 'Saúde e artigos médicos|Óticas',
 'Beleza e estética': 'Cosméticos e perfumaria',
 'Construção e reformas': 'Materiais de construção|Engenharia e arquitetura|Locação de equipamentos',
 'Serviços automotivos': 'Oficinas e serviços automotivos|Autopeças e veículos|Combustíveis',
 'Tecnologia': 'Informática e telefonia|Tecnologia e serviços digitais|Internet e telecom',
 'Serviços profissionais': 'Serviços profissionais e empresariais|Publicidade e marketing|Contabilidade e advocacia|Finanças e seguros',
 'Comércio especializado': 'Casa e móveis|Floriculturas|Gás de cozinha|Papelaria, esporte e lazer',
 'Casa e serviços pessoais': 'Limpeza e jardinagem|Lavanderias e serviços pessoais|Serviços domésticos',
 'Lazer e entretenimento': 'Esportes e lazer|Academias|Cultura e comunicação',
 'Turismo e hospedagem': 'Agências e turismo|Hospedagem',
 'Comunidade': 'Associações e entidades|Serviços públicos e utilidades',
}
ALIASES = dict(zip(
 'Moda|Automotivo|Pets|Serviços públicos|Agro|Associações|Financeiro|Esportes|Flores e eventos|Tecnologia e internet|Serviços profissionais|Alimentação|Indústria|Construção|Beleza|Saúde'.split('|'),
 'Moda e calçados|Serviços automotivos|Pets e veterinária|Serviços públicos e utilidades|Agropecuária e produção rural|Associações e entidades|Finanças e seguros|Lazer e entretenimento|Flores e eventos|Tecnologia|Serviços profissionais|Alimentação|Indústria e fabricação|Construção e reformas|Beleza e estética|Saúde'.split('|'), strict=True))
RAW = 'id nome categoria municipio uf endereco telefone whatsapp site descricao palavras_chave produtos servicos publicar verificacao demo cnpj razao_social nome_fantasia cnae_principal cnaes_secundarios categorias_secundarias prioridade bairro cep telefone_cadastral email_cadastral data_abertura matriz_filial origem referencia ids_preliminares observacoes'.split()


def check(ok, code):
    if not ok:
        raise ValueError(code)


def fold(text):
    text = unicodedata.normalize('NFD', text.lower())
    return re.sub('[^a-z0-9]+', ' ', ''.join(c for c in text if not unicodedata.combining(c))).strip()


def safe(text):
    # Números pessoais em nomes de MEI permanecem só na fonte.
    return ' '.join(re.sub(r'(?:[0-9][. /()-]*){8,}', ' [omitido] ', text).split())


def reconcile(records, cross, suggestions):
    pairs = defaultdict(set)
    by_pre = {r['preliminar']: r['id'] for r in records if r['preliminar']}
    by_tax = {r['cnpj']: r['id'] for r in records if r['cnpj']}

    def add(a,b,why):
        if a != b:
            pairs[tuple(sorted((a,b)))].add(why)

    for row in cross + suggestions:
        if row['cnpj_candidato']:
            add(by_pre[row['id_preliminar']], by_tax[row['cnpj_candidato']],
                'Sugestão anterior' if 'similaridade' in row else 'Cruzamento preliminar')
    exact, roots, grams = defaultdict(list), defaultdict(list), defaultdict(list)
    for row in records:
        key = row['id']
        if row['cnpj']:
            root = row['cnpj'][:8]
            for other in roots[root]:
                add(key, other, 'Raiz comum, conferir unidades')
            roots[root].append(key)
        for field in ('nome', 'razao_social'):
            name = fold(row[field].replace('[omitido]', ''))
            if not name:
                continue
            for other in exact[field,name]:
                add(key,other, 'Nome igual' if field=='nome' else 'Razão igual')
            exact[field,name].append(key)
            # Dice de trigramas, conservador, apenas para triagem.
            if len(name)<10:
                continue
            tokens = {name[i:i+3] for i in range(len(name)-2)}
            for other, previous, words in grams[field,name[:3]]:
                if previous != name and 2*len(tokens & words) >= .9*(len(tokens)+len(words)):
                    add(key,other, 'Nome semelhante' if field=='nome' else 'Razão semelhante')
            grams[field,name[:3]].append((key,name,tokens))
    return [dict(a=a,b=b,evidencia=' · '.join(sorted(v))) for (a,b),v in sorted(pairs.items())]


def preview():
    hashes = {}

    def source(name):
        paths = list(ROOT.rglob(name))
        check(len(paths)==1 and not paths[0].is_symlink(), 'arquivo ausente ou ambíguo')
        hashes[name] = hashlib.sha256(paths[0].read_bytes()).hexdigest()
        return paths[0]

    def read(name):
        with source(name+'.csv').open(encoding='utf-8-sig',newline='') as stream:
            rows=csv.DictReader(stream, strict=True)
            check(len(rows.fieldnames)==len(set(rows.fieldnames)), 'colunas repetidas')
            data=list(rows)
            check(all(None not in row and None not in row.values() for row in data),'estrutura')
            return data

    source('relatorio_analise.md')
    tax=json.loads(source('categorias.json').read_text(encoding='utf-8-sig'))
    rows=read('estabelecimentos_consolidados')
    check(list(rows[0])==RAW,'layout inesperado')
    active=read('cnpj_seberi_ativos')
    federal={r['cnpj']:r for r in active}
    ids={r['id'] for r in rows}
    high={r['id'] for r in rows if r['prioridade']=='Alta'}
    check(len(ids)==len(rows)==1756 and len(high)==1119,'IDs ou contagem')
    check(len(federal)==len(active)==1693 and set(federal)=={r['cnpj'] for r in rows if r['cnpj']},'base federal')
    for file in ('estabelecimentos_relevantes','catalogo_staging_privado','pendencias_verificacao'):
        subset=read(file)
        expected=ids if file.startswith('pendencias') else high
        check(len(subset)==len(expected) and {r['id'] for r in subset}==expected,'recorte divergente')
    cross=read('cruzamento_preliminar')
    suggestions=read('sugestoes_correspondencia')
    prelim=read('estabelecimentos_preliminares_original')
    check({x['id'] for x in prelim}=={x['id_preliminar'] for x in cross}=={x['ids_preliminares'] for x in rows if x['ids_preliminares']},'cruzamento')
    checks={x['id_preliminar']:x for x in cross}
    official={x['categoria'] for x in tax['categorias']}
    rules={x['categoria'] for x in tax['regras']}
    counts=Counter(x['categoria'] for x in rows)
    check(len(official)==52 and len(tax['regras'])==53 and rules-official=={'Óticas'},'taxonomia')
    check(set(counts)-official==set(ALIASES) and sum(counts[c] for c in ALIASES)==39,'divergências')
    parents={leaf:parent for parent,leaves in GROUPS.items() for leaf in leaves.split('|')}
    mapping={}
    for c in sorted(set(counts)|rules):
        label=ALIASES.get(c,c)
        parent=parents.get(label,label)
        reason='Rótulo da fonte preservado' if c not in ALIASES else 'Equivalência temática, sem inferir especialidade'
        if c in parents:
            reason='Especialidade preservada dentro da área de busca'
        mapping[c]=dict(categoria=parent,subcategoria=label if parent!=label else '',criterio=reason,total=counts[c])
    check(len({fold(c) for c in mapping})==len(mapping),'categorias redundantes')
    output=[]
    for i,r in enumerate(rows,1):
        code='registro '+str(i)
        check((r['publicar'],r['verificacao'],r['demo'])==('false','pendente','false'),code)
        check(r['municipio']=='Seberi' and r['uf']=='RS',code)
        item={k:r[k] for k in 'id cnpj cnae_principal cnaes_secundarios matriz_filial municipio uf prioridade origem'.split()}
        item.update({k:safe(r[k]) for k in ['nome','nome_fantasia','razao_social']})
        item.update(preliminar=r['ids_preliminares'],original=r['categoria'],situacao_cadastral='',abertura='')
        m=mapping[r['categoria']]
        item.update({k:m[k] for k in ['categoria','subcategoria','criterio']})
        pending=['Confirmar atendimento, nome e atividade']
        if item['preliminar']:
            previous=checks[item['preliminar']]
            if previous['status']=='CNPJ exato':
                check(r['cnpj']==previous['cnpj_candidato'],code)
            else:
                pending.append(previous['status'])
        if r['cnpj']:
            f=federal[r['cnpj']]
            check(r['id']=='rfb-'+r['cnpj'] and f['situacao_cadastral']=='02',code)
            check(all(f[a]==r[b] for a,b in [('nome_fantasia','nome_fantasia'),('razao_social','razao_social'),('cnae_fiscal_principal','cnae_principal'),('data_inicio_atividade','data_abertura')]),code)
            item.update(situacao_cadastral='02',abertura=datetime.datetime.strptime(r['data_abertura'],'%Y%m%d').date().isoformat())
        else:
            check(r['id']=='pre-'+item['preliminar'],code)
            pending.append('Sem CNPJ')
        if not r['nome_fantasia']:
            pending.append('Sem fantasia')
        if r['categoria'] in ALIASES or r['categoria']=='Outros comércios':
            pending.append('Revisar categoria')
        item['pendencias']=' · '.join(pending)
        output.append(item)
    edges=reconcile(output,cross,suggestions)
    report=dict(arquivos=hashes,taxonomia=mapping,prioridades=Counter(r['prioridade'] for r in rows),
                categorias=Counter(r['categoria'] for r in output),cruzamentos=Counter(r['status'] for r in cross),
                alertas=len(rows)-len({fold(r['nome']) for r in rows}),sugestoes=len(suggestions),
                conflitos=len(edges),motivos=Counter(k for e in edges for k in e['evidencia'].split(' · ')))
    check(report['alertas']==44,'alertas')
    return dict(records=output,edges=edges,source=hashes['estabelecimentos_consolidados.csv']),report


if __name__=='__main__':
    os.umask(0o077)
    try:
        bundle,report=preview()
        dest=ROOT/'etapa5'
        dest.mkdir(exist_ok=True)
        for name,obj in [('previa',bundle),('taxonomia',report)]:
            (dest/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2))
        print(len(bundle['records']),report['prioridades'],len(report['categorias']),report['conflitos'],report['motivos'])
    except Exception as err:
        raise SystemExit(str(err) if type(err)==ValueError and len(str(err))<34 else 'Prévia interrompida, confira as fontes locais')
