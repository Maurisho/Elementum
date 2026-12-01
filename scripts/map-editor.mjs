import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';


if(os.userInfo().username.toLowerCase()!=='mauro')throw Error('Este editor está reservado al perfil de Mauro.');
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=path.join(process.env.LOCALAPPDATA||os.homedir(),'Elementum','Mapas');
await fs.mkdir(dir,{recursive:true,mode:0o700});
const file=path.join(dir,'salas.json');
let maps=[];
try{maps=JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
let ticket=randomBytes(32).toString('hex');
const cookie='editor='+randomBytes(32).toString('hex');
function validate(list){
  if(!Array.isArray(list))throw Error('Biblioteca inválida.');
  let total=0;
  for(const m of list){
    if(typeof m.name!=='string'||!m.name.trim()||!Number.isFinite(m.chance)||m.chance<0||m.chance>100)throw Error('Revisá el nombre y la probabilidad.');
    total+=m.chance;
    if(typeof m.tiles!=='string'||!/^[.#jbaf]{153}$/.test(m.tiles))throw Error('Cuadrícula inválida.');
  }

}
validate(maps);
let origin,busy=false;
const server=http.createServer(async(req,res)=>{
  const reply=(status,type,body)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});res.end(body);};
  try{
    if(req.headers.host!==new URL(origin).host)return reply(403,'text/plain','Acceso privado');
    const u=new URL(req.url,origin);
    if(ticket&&u.pathname==='/entrar'&&u.searchParams.get('clave')===ticket){
      ticket=null;res.writeHead(303,{'Set-Cookie':cookie+'; HttpOnly; SameSite=Strict; Path=/','Location':'/','Referrer-Policy':'no-referrer','Cache-Control':'no-store'});return res.end();
    }
    if(!(req.headers.cookie||'').split('; ').includes(cookie))return reply(403,'text/plain','Acceso privado');
    if(u.pathname==='/maps'&&req.method==='POST'){
      if(req.headers.origin!==origin)return reply(403,'text/plain','Origen inválido');
      if(busy)return reply(409,'text/plain','Hay otro guardado en curso.');
      busy=true;
      try{
        req.setEncoding('utf8');let body='';for await(const chunk of req){body+=chunk;}
        const next=JSON.parse(body);validate(next);
        await fs.writeFile(file+'.tmp',JSON.stringify(next),{mode:0o600});await fs.rename(file+'.tmp',file);maps=next;
        return reply(200,'text/plain','Guardado');
      }finally{busy=false;}
    }
    if(req.method!=='GET')return reply(405,'text/plain','Método inválido');
    if(u.pathname==='/maps')return reply(200,'application/json',JSON.stringify(maps));
    if(u.pathname==='/')return reply(200,'text/html; charset=utf-8',await fs.readFile(path.join(root,'editor/mapas.html')));
    if(u.pathname==='/jugar'){
      const preview=u.searchParams.get('sala');
      const list=preview!==null&&maps[Number(preview)]?[{...maps[Number(preview)],chance:100}]:maps;
      const game=await fs.readFile(path.join(root,'index.html'),'utf8');
      return reply(200,'text/html; charset=utf-8',game.replace('<head>','<head><script>window.privateRoomMaps='+JSON.stringify(list).replaceAll('<','\\u003c')+';</script>'));
    }
    if(/^\/(dist\/(?:render\/)?[\w-]+\.js|assets\/hero[\w-]*\.png)$/.test(u.pathname))return reply(200,u.pathname.endsWith('.js')?'text/javascript':'image/png',await fs.readFile(path.join(root,u.pathname)));
    reply(404,'text/plain','Ruta desconocida');
  }catch(e){reply(400,'text/plain; charset=utf-8',e.message);}
});
server.listen(0,'127.0.0.1',async()=>{
  origin='http://127.0.0.1:'+server.address().port;
  const url=origin+'/entrar?clave='+ticket;
  if(process.argv.includes('--check')){
    try{
      const denied=await fetch(origin+'/maps');
      const login=await fetch(url,{redirect:'manual'});
      const headers={Cookie:login.headers.get('set-cookie').split(';')[0]};
      const editor=await fetch(origin,{headers});
      const game=await fetch(origin+'/jugar',{headers});
      const reused=await fetch(url,{redirect:'manual'});
      if(denied.status!==403||reused.status!==403||!(await editor.text()).includes('Editor de salas')||!(await game.text()).includes('window.privateRoomMaps='))throw Error('Falló la prueba de acceso.');
      console.log('Acceso privado, clave de un solo uso, editor y juego verificados.');
    }finally{server.close();}
    return;
  }
  console.log('Editor privado activo. Cerrá esta ventana al terminar.');
  execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],err=>{if(err)console.log(url);});
});
