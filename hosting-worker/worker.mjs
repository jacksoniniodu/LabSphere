import { newDesk, change, project, problem } from './desk.mjs';
import { assets } from './assets.mjs';

const lifetime=30*86400;
function json(data,status=200,headers={}) {
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
}
export default {async fetch(req,env) {
  try {
    const url=new URL(req.url), path=url.pathname;
    if(!path.startsWith('/api/')){
      const asset=assets[path==='/'?'/index.html':path];
      if(!asset || !['GET','HEAD'].includes(req.method))return new Response('Not found',{status:404});
      return new Response(req.method==='HEAD'?null:asset.body,{headers:{'Content-Type':asset.type,'X-Content-Type-Options':'nosniff'}});
    }
    const isRead=req.method==='GET' && path==='/api/desk';
    if(!isRead && req.method!=='POST')throw problem(405,'Method not allowed.');
    if(!isRead && (req.headers.get('Origin') && req.headers.get('Origin')!==url.origin || !req.headers.get('Content-Type')?.startsWith('application/json')))throw problem(403,'Use a same-origin JSON request.');
    let row;
    let id=req.headers.get('Cookie')?.match(/(?:^|;\s*)labdesk=([a-f0-9-]{36})(?:;|$)/)?.[1];
    const now=Date.now();
    const lookup=()=>env.DB.prepare('SELECT revision,desk FROM demo_workspaces WHERE id=? AND expires_at>?').bind(id,now).first();
    if(id)row=await lookup();
    if(!row) {
      if(!isRead)throw problem(401,'Refresh the demo to start a workspace.');
      id=crypto.randomUUID();
      const initial=newDesk(now);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM demo_workspaces WHERE id IN (SELECT id FROM demo_workspaces WHERE expires_at<=? LIMIT 32)').bind(now),
        env.DB.prepare('INSERT INTO demo_workspaces(id,revision,expires_at,desk) VALUES(?,0,?,?)').bind(id,now+lifetime*1000,JSON.stringify(initial))
      ]);
      return json(project(initial,now),200,{'Set-Cookie':'labdesk='+id+'; Path=/; Max-Age='+lifetime+'; HttpOnly; Secure; SameSite=Strict'});
    }
    if(isRead)return json(project(JSON.parse(row.desk)));
    if(Number(req.headers.get('Content-Length')||0)>8192)throw problem(413,'Request too large.');
    const raw=await req.text();if(raw.length>8192)throw problem(413,'Request too large.');
    let body;try{body=JSON.parse(raw)}catch{throw problem(400,'Invalid JSON.')}
    for(let attempt=0;attempt<4;attempt++){
      if(!row)throw problem(401,'Workspace expired.');
      const next=JSON.parse(row.desk);
      change(next,path,body);
      const res=await env.DB.prepare('UPDATE demo_workspaces SET desk=?, revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(next),id,row.revision).run();
      if(res.meta.changes===1)return json({ok:true});
      row=await lookup();
    }
    throw problem(409,'The desk changed. Refresh and try again.');
  } catch(err) {return json({detail:err.status?err.message:'Could not access the booking desk.'},err.status||500);}
}};
