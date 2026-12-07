import {accountClient,requireAdmin} from './rift-source.mjs';
await import('./app.js?v=20261207');
const link=document.getElementById('admin-link');
async function check(){try{await requireAdmin();link.hidden=false;}catch{link.hidden=true;}}
accountClient().auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&new URLSearchParams(location.search).get('draft')==='1')location.replace('./');else setTimeout(check,0);});
check();
window.addEventListener('rift-access-denied',()=>{link.hidden=true;if(new URLSearchParams(location.search).get('draft')==='1')location.replace('./');});
