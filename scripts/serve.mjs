import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png'};
const port=8000,host='127.0.0.1',url='http://'+host+':'+port+'/';
const server=http.createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,url),p=decodeURIComponent(u.pathname),requested=p==='/'?'/index.html':p;
    const file=path.resolve(root,'.'+requested);
    if(!file.startsWith(root+path.sep)||!/^\/(index\.html|assets\/decoraciones\/nocturna\.png|assets\/decoraciones\/(?:norte|sur|este|oeste|fuente|escudo)\.(?:png|json)|assets\/hero(?:-walk|-actions|-compass)?\.png|dist\/[^.][\w/.-]*\.js)$/.test(requested)){res.writeHead(404);res.end('Not found');return;}
    const content=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(content);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?'El puerto 8000 ya esta ocupado. Cerra el servidor anterior y volve a ejecutar el lanzador.':error.message);process.exitCode=1;});
server.listen(port,host,()=>{
  console.log('Elementum Three.js listo: '+url);
  console.log('Deja esta ventana abierta mientras jugas. Ctrl+C para cerrar.');
  if(process.argv.includes('--open')){
    const [cmd,args]=process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',url]]:process.platform==='darwin'?['open',[url]]:['xdg-open',[url]];
    execFile(cmd,args,error=>{if(error)console.log('Abri manualmente '+url);});
  }
});
