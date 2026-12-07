export const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
export const clone=v=>JSON.parse(JSON.stringify(v));
const riotKey=v=>String(v??'').normalize('NFKC').trim().toLowerCase();
const number=v=>v==null||v===''?null:Number(v);
const integer=(v,label,min=0,max=1000)=>{if(v===''||v==null||!Number.isInteger(Number(v))||Number(v)<min||Number(v)>max)throw Error(label+' inválido.');return Number(v);};
const str=(v,label,max=120)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw Error(label+' inválido.');return v.trim();};
export function validDate(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date)throw Error('Informe uma data válida.');return date;}
const sheetDate=v=>{if(!v)return '';const [d,m,y=2026]=String(v).split('/');return validDate(`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`);};
export function suggestedWeek(season,date){validDate(date);validDate(season.startDate);return Math.floor((Date.parse(date)-Date.parse(season.startDate))/604800000)+1;}
export function calendarWeek(season,date){
 const week=suggestedWeek(season,date);
 if(week<1)throw Error('A data precede o início da temporada.');
 if(week>season.weeks)throw Error('A data está fora das '+season.weeks+' semanas da temporada.');
 const first=Date.parse(season.startDate)+(week-1)*604800000;
 const iso=ms=>new Date(ms).toISOString().slice(0,10);
 return {week,start:iso(first),end:iso(first+6*86400000)};
}
export function pdl(result,rules){return result.wins==null||result.losses==null?null:result.wins*rules.win+result.losses*rules.loss+(result.draws||0)*rules.draw+(result.champion?rules.champion:0);}
export function makeSeed(ranking,launches){
 const state={schema:1,capturedAt:'2026-12-07',seasons:[{id:'s1',name:'1ª temporada',startDate:'2026-10-01',weeks:14,status:'active',rules:{win:40,loss:-15,draw:0,champion:5,minPlayers:6}}],players:ranking.values.slice(1).filter(r=>r[0]).map((r,i)=>({id:'p'+(i+1),name:r[0],riotId:'',aliases:[]})),events:[],sourceArchive:{ranking,launches}};
 for(const set of launches.values.slice(1,15))for(const day of [1,2]){const offset=day===1?1:4;if(!set[offset])continue;const event={id:`s1-w${set[0]}-d${day}`,seasonId:'s1',week:set[0],day,date:sheetDate(set[offset]),participants:number(set[offset+1]),legacyChampion:set[offset+2]||'',status:'published',source:'Planilha original',results:[]};
  for(const row of launches.values.slice(21).filter(r=>r[0]===set[0]&&r[1])){const i=day===1?2:5,w=number(row[i]),l=number(row[i+1]);if(w===null&&l===null)continue;const player=state.players.find(p=>p.name===row[1]);if(!player)throw Error('Jogador da planilha não localizado: '+row[1]);event.results.push({playerId:player.id,wins:w,losses:l,draws:null,champion:row[1]===event.legacyChampion,rank:null});}
  state.events.push(event);
 }
 return state;
}
export function totals(state,seasonId){
 const season=state.seasons.find(s=>s.id===seasonId);if(!season)throw Error('Temporada não encontrada.');
 const events=state.events.filter(e=>e.seasonId===seasonId&&e.status!=='cancelled');
 return state.players.map(player=>{let total=0;const history=[],details=[];
  for(let week=1;week<=season.weeks;week++){
   const entries=events.filter(e=>e.week===week).map(e=>({e,r:e.results.find(r=>r.playerId===player.id)})).filter(x=>x.r);
   const valid=entries.filter(({e,r})=>e.participants>=season.rules.minPlayers&&pdl(r,season.rules)!==null);
   const best=valid.length?Math.max(...valid.map(({r})=>pdl(r,season.rules))):null;
   const winners=valid.filter(({r})=>pdl(r,season.rules)===best);let selected=false;
   for(const {e,r} of entries){const eligible=e.participants>=season.rules.minPlayers&&pdl(r,season.rules)!==null;const chosen=eligible&&pdl(r,season.rules)===best&&!selected;if(chosen)selected=true;
    details.push({...r,eventId:e.id,week,day:e.day,date:e.date,participants:e.participants,pdl:pdl(r,season.rules),complete:r.wins!==null&&r.losses!==null,valid:eligible,counted:chosen,tied:eligible&&pdl(r,season.rules)===best&&winners.length>1,championPending:!e.results.some(r=>r.champion)});
   }
   if(best!==null)total=Math.max(0,total+best);history.push({week:'Semana '+week,value:best,total});
  }
  return {id:player.id,name:player.name,riotId:player.riotId,total,history,details};
 }).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'pt-BR'));
}
export function migrationAudit(state){const computed=totals(state,'s1');return state.sourceArchive.ranking.values.slice(1).filter(r=>r[0]).flatMap(row=>{const p=computed.find(p=>p.name===row[0]);return p.total!==Number(row[1])?[{player:row[0],sheet:row[1],site:p.total}]:[];});}
export function warnings(state){return state.events.filter(e=>e.status!=='cancelled').flatMap(e=>{const notes=[];if(e.results.length!==e.participants)notes.push(`${e.results.length} resultados / ${e.participants??'não informado'} participantes`);if(!e.results.some(r=>r.champion))notes.push(`Campeão sem correspondência: ${e.legacyChampion||'não informado'}`);if(e.results.some(r=>r.wins==null||r.losses==null))notes.push('Resultados incompletos');return notes.length?[{eventId:e.id,date:e.date,notes}]:[];});}
export function csvRows(text){const rows=[];let row=[],cell='',quoted=false;text=String(text).replace(/^\uFEFF/,'');const delimiter=text.split('\n')[0].includes(';')?';':',';
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}else if(c==='"')quoted=true;else if(c===delimiter){row.push(cell);cell='';}else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell='';}else if(c!=='\r')cell+=c;}
 if(quoted)throw Error('O CSV está incompleto. Exporte novamente.');if(cell||row.length){row.push(cell);rows.push(row);}return rows;
}
export function parseCsv(state,text){
 if(typeof text!=='string'||text.length>500000)throw Error('Envie um CSV de até 500 KB.');
 const rows=csvRows(text),h=rows.shift()?.map(norm)||[];const col=name=>{const i=h.indexOf(name);if(i<0)throw Error('Coluna ausente: '+name);return i;};const nc=col('player name'),rc=col('record'),sc=col('score'),pc=col('rank');const seen=new Set(),ranks=new Set();
 const parsed=rows.filter(r=>r.some(x=>x.trim())).map((row,i)=>{const name=str(row[nc],'Nome'),record=String(row[rc]).trim().replace(/^="(.*)"$/,'$1');const m=record.match(/^(\d+)\s*-\s*(\d+)\s*-\s*(\d+)$/);if(!m)throw Error('Record inválido na linha '+(i+2)+'. Use vitórias-derrotas-empates.');const wins=integer(m[1],'Vitórias',0,30),losses=integer(m[2],'Derrotas',0,30),draws=integer(m[3],'Empates',0,30),score=integer(row[sc],'Score',0,120),rank=integer(row[pc],'Posição',1,500);
 if(score!==wins*3+draws)throw Error('Score não confere com Record para '+name+'.');if(seen.has(norm(name)))throw Error('Jogador repetido: '+name);seen.add(norm(name));if(ranks.has(rank))throw Error('Posição repetida: '+rank);ranks.add(rank);
 const byId=state.players.find(p=>p.riotId&&riotKey(p.riotId)===riotKey(name));const candidates=state.players.filter(p=>!p.riotId&&[p.name,...p.aliases].some(n=>norm(n.split('#')[0])===norm(name.split('#')[0])));const p=byId||(candidates.length===1?candidates[0]:null);
 return {name,riotId:name.includes('#')?name:'',wins,losses,draws,score,rank,champion:rank===1,playerId:p?.id||'',match:byId?'Riot ID':p?'Conferir nome':'Novo jogador',omw:row[h.indexOf('omw%')]||'',gw:row[h.indexOf('gw%')]||'',ogw:row[h.indexOf('ogw%')]||'',legend:row[h.indexOf('deck legend')]||''};});
 if(!parsed.length||parsed.length>500||parsed.filter(r=>r.champion).length!==1)throw Error('O arquivo precisa de 1 a 500 jogadores e um campeão na posição 1.');return parsed;
}
export function applyAction(original,action){
 const state=clone(original);if(!action||typeof action!=='object')throw Error('Ação inválida.');let description='';
 const season=id=>{const s=state.seasons.find(s=>s.id===id);if(!s||s.status!=='active')throw Error('Temporada encerrada ou não encontrada.');return s;};
 if(action.type==='event'){
  const s=season(action.seasonId),date=validDate(action.date),week=calendarWeek(s,date).week,day=integer(action.day??(new Date(date+'T12:00:00Z').getUTCDay()===4?1:2),'Dia',1,2);
  const old=action.eventId?state.events.find(e=>e.id===action.eventId):null;if(action.eventId&&!old)throw Error('Torneio não encontrado.');if(old&&old.seasonId!==s.id)throw Error('Temporada incompatível.');
  const collision=state.events.find(e=>e.seasonId===s.id&&e.id!==old?.id&&(e.date===date||(e.week===week&&e.day===day)));if(collision)throw Error('Já existe torneio nessa data ou nesse dia da semana. Abra-o para corrigir.');
  if(!Array.isArray(action.rows)||action.rows.length<1||action.rows.length>500)throw Error('Informe entre 1 e 500 resultados.');
  const raw=action.csv?parseCsv(state,action.csv):null;if(raw&&raw.length!==action.rows.length)throw Error('Revise todas as linhas do CSV.');const ids=new Set();
  const results=action.rows.map((edit,i)=>{const imported=raw?.[i];let p=edit.playerId?state.players.find(p=>p.id===edit.playerId):null;if(edit.playerId&&!p)throw Error('Jogador não encontrado.');const name=imported?.name||str(edit.name,'Nome do jogador');const riotId=imported?.riotId||'';
   const identity=riotId&&state.players.find(p=>riotKey(p.riotId)===riotKey(riotId));if(identity&&identity.id!==p?.id)throw Error('Esse Riot ID pertence a '+identity.name+'.');if(p&&riotId&&p.riotId&&riotKey(p.riotId)!==riotKey(riotId))throw Error('Riot ID diferente do cadastro de '+p.name+'. Corrija o cadastro antes de importar.');
   if(!p){if(state.players.some(p=>norm(p.name)===norm(name)))throw Error('Nome já cadastrado. Selecione o jogador existente: '+name);p={id:'player-'+crypto.randomUUID(),name:name.split('#')[0].trim(),riotId,aliases:[]};state.players.push(p);}
   if(riotId)p.riotId=riotId;if(name!==p.name&&!p.aliases.includes(name))p.aliases.push(name);if(ids.has(p.id))throw Error('O mesmo jogador aparece duas vezes.');ids.add(p.id);
   return {playerId:p.id,wins:integer(edit.wins,'Vitórias',0,30),losses:integer(edit.losses,'Derrotas',0,30),draws:edit.draws==null?null:integer(edit.draws,'Empates',0,30),champion:!!edit.champion,rank:imported?.rank??(i+1),score:imported?.score??null,omw:imported?.omw||'',gw:imported?.gw||'',ogw:imported?.ogw||'',legend:imported?.legend||''};});
  if(results.filter(r=>r.champion).length!==1)throw Error('Escolha exatamente um campeão.');const participants=integer(action.participants,'Participantes',results.length,500);if(raw&&participants!==results.length)throw Error('CSV: participantes deve corresponder ao número de jogadores do arquivo.');
  const event={id:old?.id||'event-'+crypto.randomUUID(),seasonId:s.id,date,week,day,participants,status:'published',source:action.filename?str(action.filename,'Arquivo',250):old?.source||'Cadastro manual',results,originalCsv:action.csv||old?.originalCsv||null};
  if(old)state.events[state.events.indexOf(old)]=event;else state.events.push(event);description=(old?'Corrigiu':'Cadastrou')+' torneio de '+date;
 }else if(action.type==='event-status'){
  const e=state.events.find(e=>e.id===action.eventId);if(!e)throw Error('Torneio não encontrado.');season(e.seasonId);e.status=e.status==='cancelled'?'published':'cancelled';description=(e.status==='cancelled'?'Cancelou':'Restaurou')+' torneio de '+e.date;
 }else if(action.type==='player'){
  const p=state.players.find(p=>p.id===action.playerId);if(!p)throw Error('Jogador não encontrado.');const name=str(action.name,'Nome');const riotId=String(action.riotId||'').trim();if(riotId&&(riotId.length>120||!/^.+#.+$/.test(riotId)))throw Error('Use o Riot ID completo: nome#tag.');if(state.players.some(x=>x.id!==p.id&&(norm(x.name)===norm(name)||(riotId&&riotKey(x.riotId)===riotKey(riotId)))))throw Error('Nome ou Riot ID já cadastrado.');if(name!==p.name&&!p.aliases.includes(p.name))p.aliases.push(p.name);p.name=name;p.riotId=riotId;description='Atualizou cadastro de '+name;
 }else if(action.type==='season'){
  const name=str(action.name,'Nome da temporada'),startDate=validDate(action.startDate);if(state.seasons.some(s=>norm(s.name)===norm(name)))throw Error('Temporada já cadastrada.');state.seasons.push({id:'season-'+crypto.randomUUID(),name,startDate,weeks:integer(action.weeks,'Semanas',1,52),status:'active',rules:{win:40,loss:-15,draw:0,champion:5,minPlayers:6}});description='Criou '+name;
 }else if(action.type==='close-season'){const s=season(action.seasonId);s.status='archived';description='Encerrou '+s.name;
 }else throw Error('Ação desconhecida.');return {state,description};
}
export function projection(state){return {seasons:state.seasons,rankings:Object.fromEntries(state.seasons.map(s=>[s.id,totals(state,s.id)]))};}
export function csvExport(state,seasonId){const cell=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';const rows=[['Jogador','Riot ID','PDL total',...Array.from({length:state.seasons.find(s=>s.id===seasonId).weeks},(_,i)=>'Semana '+(i+1))],...totals(state,seasonId).map(p=>[p.name,p.riotId,p.total,...p.history.map(h=>h.value)])];return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n');}
