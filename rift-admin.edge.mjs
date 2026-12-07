import {applyAction,projection,warnings} from './domain.mjs';
const allowedOrigins=new Set(['https://kamusaristore.github.io']);
class HttpError extends Error{constructor(message,status=400){super(message);this.status=status;}}
export async function handler(req){
 const origin=req.headers.get('origin'),headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
 if(allowedOrigins.has(origin))headers['Access-Control-Allow-Origin']=origin;
 const reply=(body,status=200)=>Response.json(body,{status,headers});
 if(origin&&!allowedOrigins.has(origin))return reply({error:'Origem não autorizada.'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({error:'Método não permitido.'},405);
 try{
  const authorization=req.headers.get('authorization');if(!authorization?.startsWith('Bearer '))throw new HttpError('Entre com sua conta de administrador.',401);
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY');
  const rpc=async(name,args={})=>{const r=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(args)});const d=await r.json();if(!r.ok)throw new HttpError(d.message||'Falha de acesso aos dados.',d.code==='40001'?409:r.status);return d;};
  const user=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:authorization}});if(!user.ok)throw new HttpError('Sua sessão expirou. Entre novamente.',401);
  if(await rpc('ranking_is_admin')!==true)throw new HttpError('Acesso exclusivo de administradores.',403);
  if(!req.headers.get('content-type')?.includes('application/json'))throw new HttpError('Envie JSON.',415);
  if(Number(req.headers.get('content-length')||0)>2000000)throw new HttpError('Arquivo muito grande.',413);
  const raw=await req.text();if(raw.length>2000000)throw new HttpError('Arquivo muito grande.',413);const body=JSON.parse(raw);
  const present=v=>({...v,warnings:warnings(v.state)});
  if(body.operation==='state')return reply(present(await rpc('rift_admin_state')));
  if(body.operation==='audit')return reply(await rpc('rift_admin_audit'));
  if(body.operation==='preview'){const data=await rpc('rift_admin_state');return reply({revision:data.revision,...projection(data.state)});}
  if(body.operation!=='action')throw new HttpError('Operação desconhecida.');
  const current=await rpc('rift_admin_state');if(current.revision!==body.revision)throw new HttpError('Outra alteração foi salva. Atualize e revise novamente.',409);
  let next;const action=body.action;
  if(action?.type==='publish')next={state:current.state,description:'Publicou resultados no ranking oficial'};
  else if(action?.type==='restore'){if(!Number.isSafeInteger(action.id)||action.id<1)throw new HttpError('Versão inválida.');next={state:(await rpc('rift_admin_state',{p_id:action.id})).state,description:'Restaurou versão '+action.id+' como rascunho'};}
  else next=applyAction(current.state,action||{});
  const saved=await rpc('rift_admin_commit',{p_expected:current.revision,p_state:next.state,p_action:next.description,p_public:action.type==='publish'?projection(next.state):null});
  return reply(present(saved));
 }catch(e){return reply({error:e instanceof Error?e.message:'Não foi possível salvar.'},e instanceof HttpError?e.status:400);}
}
if(import.meta.main)Deno.serve(handler);
