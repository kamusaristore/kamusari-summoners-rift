import {accountClient,requireAdmin,request,publicRanking} from './rift-source.mjs';
const $=id=>document.getElementById(id),client=accountClient();let started=false,checking=false;
window.AdminTransport={request(path,body){return path==='/api/ranking'?publicRanking():request(path.split('/').pop(),body);}};
function deny(message){$('admin-workspace').hidden=true;$('admin-gate').hidden=false;$('gate-status').textContent=message;$('dialog').close();}
async function authorize(){
 if(checking)return;checking=true;
 try{await requireAdmin();$('admin-gate').hidden=true;$('admin-workspace').hidden=false;$('signout').hidden=false;if(!started){started=true;await import('./admin.mjs?v=20261207-thu-sat');} }
 catch(e){deny(e.message);}finally{checking=false;}
}
$('login').onclick=async()=>{try{$('login').disabled=true;const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:'https://kamusaristore.github.io/kamusari-summoners-rift/admin.html',queryParams:{prompt:'select_account'}}});if(error)throw error;}catch(e){deny(e.message);$('login').disabled=false;}};
$('signout').onclick=async()=>{const {error}=await client.auth.signOut({scope:'local'});if(error)deny(error.message);else location.reload();};
window.addEventListener('rift-access-denied',()=>deny('Acesso não autorizado. Entre com uma conta de administrador.'));
client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')deny('Você saiu da conta.');else if(event==='SIGNED_IN')setTimeout(authorize,0);});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)authorize();});
await authorize();
