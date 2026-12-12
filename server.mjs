import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const published=process.argv.includes('--public');
const dir=resolve(root,published?'dist':'.');
const port=Number(process.env.PORT||5173);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.csv':'text/csv; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8'};
createServer(async(req,res)=>{
 try {
 const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
 if(!published && path==='/config.js'){
 res.writeHead(200,{'Content-Type':types['.js'],'Cache-Control':'no-store'});
 return res.end("import base from '/base-config.js'; export default {...base, mode:'development', csvUrl:'/preview-data.csv'};");
 }
 let relative=path==='/'?'index.html':path.slice(1);
 if(!published && path==='/base-config.js')relative='config.js';
 else if(!published && path==='/preview-data.csv'){relative='private/estabelecimentos_preliminares.csv';try{await stat(resolve(dir,relative));}catch(e){if(e.code!=='ENOENT')throw e;relative='public-data/estabelecimentos_aprovados.csv';}}
 else if(!/^(index\.html|config\.js|styles\.css|logo\.svg|cidade\.svg|favicon\.svg|src\/[a-zA-Z0-9_./-]+\.js|vendor\/vue\.global\.js|public-data\/(demo\/)?[a-zA-Z0-9_-]+\.(csv|json))$/.test(relative)){res.writeHead(404);return res.end('Não encontrado');}
 const file=resolve(dir,relative);
 if(!file.startsWith(dir+sep)||!(await stat(file)).isFile())throw Error('not found');
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 res.end(req.method==='HEAD'?undefined:await readFile(file));
 }catch{res.writeHead(404);res.end('Não encontrado');}
}).listen(port,'127.0.0.1',()=>console.log(`Tudo Seberi ${published?'— versão pública':'— prévia privada'}: http://localhost:${port}`));
