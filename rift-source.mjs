const config=window.RIFT_CONFIG;
export async function publicRanking(){
 const r=await fetch(config.url+'/rest/v1/rpc/rift_public_state',{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(20000)});
 const value=await r.json();if(!r.ok||!value?.rankings)throw Error('Não foi possível carregar o ranking.');return value;
}
let client;
export function accountClient(){
 if(!client)client=window.supabase.createClient(config.url,config.publishableKey,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true,storageKey:'kamusari-onepiece-account'}});
 return client;
}
export async function requireAdmin(){
 const c=accountClient(),{data,error}=await c.auth.getUser();
 if(error||!data.user)throw Error('Entre com a conta Google autorizada para administrar a liga.');
 const role=await c.rpc('ranking_is_admin');
 if(role.error||role.data!==true)throw Error('Esta área é exclusiva dos administradores da liga.');
 return data.user;
}
export async function request(operation,body={}){
 const {data,error}=await accountClient().auth.getSession();
 if(error||!data.session)throw Error('Entre com a conta de administrador.');
 const r=await fetch(config.url+'/functions/v1/rift-admin',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({operation,...body}),signal:AbortSignal.timeout(30000)});
 const result=await r.json().catch(()=>({error:'Servidor indisponível. Tente novamente.'}));
 if(!r.ok){if(r.status===401||r.status===403)window.dispatchEvent(new Event('rift-access-denied'));throw Error(result.error||'Não foi possível concluir.');}return result;
}
window.RiftSource={async load(draft=false){if(draft){await requireAdmin();return request('preview');}return publicRanking();}};
