import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from './rift-admin.edge.mjs';
const realFetch=globalThis.fetch;
globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'https://api.test':'public-key'}};
const seed={schema:1,seasons:[{id:'s1',name:'Temporada',startDate:'2026-10-01',weeks:14,status:'active',rules:{win:40,loss:-15,draw:0,champion:5,minPlayers:6}}],players:[],events:[]};
function setup({admin=true,user=true,revision=1,conflict=false}={}){
 const calls=[];globalThis.fetch=async(url,options)=>{
  calls.push([url,options]);if(url.endsWith('/user'))return Response.json({id:'a'},{status:user?200:401});
  if(url.endsWith('/ranking_is_admin'))return Response.json(admin);
  if(url.endsWith('/rift_admin_state'))return Response.json({revision,publishedRevision:1,state:structuredClone(seed)});
  if(url.endsWith('/rift_admin_commit'))return conflict?Response.json({code:'40001',message:'Conflict'},{status:409}):Response.json({revision:revision+1,publishedRevision:1,state:seed});
  throw Error('Unexpected request '+url);
 };return calls;
}
const request=(body,authorization='Bearer session',origin='https://kamusaristore.github.io')=>new Request('https://edge.test',{method:'POST',headers:{'Content-Type':'application/json',...(authorization?{authorization}:{}),origin},body:JSON.stringify(body)});
test.after(()=>globalThis.fetch=realFetch);
test('anonymous, expired credentials and wrong origins cannot reach state',async()=>{
 let calls=setup();assert.equal((await handler(request({operation:'state'},null))).status,401);assert.equal(calls.length,0);
 setup({user:false});assert.equal((await handler(request({operation:'state'}))).status,401);
 calls=setup();assert.equal((await handler(request({operation:'state'},'Bearer session','https://other.test'))).status,403);assert.equal(calls.length,0);
});
test('signed-in nonadmin cannot read, edit, publish or restore',async()=>{
 for(const operation of ['state','audit','preview','action']){const calls=setup({admin:false});const r=await handler(request({operation,revision:1,action:{type:'publish'}}));assert.equal(r.status,403);assert.equal(calls.length,2);}
});
test('admin can read private state and projection; preview excludes source archives',async()=>{
 setup();const r=await handler(request({operation:'state'}));assert.equal(r.status,200);assert.equal((await r.json()).state.seasons.length,1);
 setup();const preview=await (await handler(request({operation:'preview'}))).json();assert.ok(preview.rankings);assert.equal(preview.state,undefined);
});
test('draft saves do not update publication, publishing uses server projection',async()=>{
 let calls=setup();let r=await handler(request({operation:'action',revision:1,action:{type:'season',name:'Nova',startDate:'2027-01-07',weeks:14}}));assert.equal(r.status,200);let args=JSON.parse(calls.at(-1)[1].body);assert.equal(args.p_public,null);assert.equal(args.p_state.seasons.length,2);
 calls=setup();r=await handler(request({operation:'action',revision:1,action:{type:'publish'},p_public:{fake:true}}));assert.equal(r.status,200);args=JSON.parse(calls.at(-1)[1].body);assert.ok(args.p_public.rankings);assert.equal(args.p_public.fake,undefined);
});
test('stale revisions and database conflicts cannot overwrite edits',async()=>{
 let calls=setup({revision:2});assert.equal((await handler(request({operation:'action',revision:1,action:{type:'publish'}}))).status,409);assert.ok(calls.every(c=>!c[0].endsWith('/rift_admin_commit')));
 setup({conflict:true});assert.equal((await handler(request({operation:'action',revision:1,action:{type:'publish'}}))).status,409);
});
