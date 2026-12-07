import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarWeek,applyAction,totals} from './domain.mjs';
const season={id:'s',name:'Temporada',status:'active',startDate:'2026-10-01',weeks:14,rules:{win:40,loss:-15,draw:0,champion:5,minPlayers:6}};
const base=()=>({seasons:[structuredClone(season)],players:[{id:'p',name:'Jogador',riotId:'',aliases:[]}],events:[]});
const event=(date,extra={})=>({type:'event',seasonId:'s',date,participants:6,rows:[{playerId:'p',name:'Jogador',wins:3,losses:1,draws:0,champion:true}],...extra});
test('Thursday and Saturday share the same week from the season start',()=>{
 assert.deepEqual(calendarWeek(season,'2026-12-03'),{week:10,start:'2026-12-03',end:'2026-12-09'});
 assert.equal(calendarWeek(season,'2026-12-05').week,10);
 assert.equal(calendarWeek(season,'2026-12-10').week,11);
 assert.equal(calendarWeek(season,'2026-12-12').week,11);
});
test('empty weeks and out-of-order imports never renumber later events',()=>{
 let s=applyAction(base(),event('2026-12-05')).state;
 s=applyAction(s,event('2026-11-19')).state;
 s=applyAction(s,event('2026-12-03')).state;
 assert.deepEqual(s.events.map(e=>[e.week,e.day]),[[10,2],[8,1],[10,1]]);
 assert.equal(totals(s,'s')[0].history[9].value,110);
 assert.equal(totals(s,'s')[0].history[8].value,null);
});
test('server derives the week even if omitted or forged by the caller',()=>{
 for(const week of [undefined,'',1,999])assert.equal(applyAction(base(),event('2026-12-03',{week})).state.events[0].week,10);
});
test('editing a date recalculates its week without changing other events',()=>{
 let s=applyAction(base(),event('2026-12-03')).state;
 const id=s.events[0].id;
 s=applyAction(s,event('2026-12-10',{eventId:id,week:10})).state;
 assert.equal(s.events[0].week,11);assert.equal(s.events[0].id,id);
});
test('year boundaries and the final day of a season remain inclusive',()=>{
 assert.equal(calendarWeek(season,'2026-10-01').week,1);
 assert.equal(calendarWeek(season,'2027-01-06').week,14);
 assert.throws(()=>calendarWeek(season,'2026-09-30'),/precede/);
 assert.throws(()=>calendarWeek(season,'2027-01-07'),/fora/);
 assert.throws(()=>applyAction(base(),event('2027-01-07')),/fora/);
 assert.throws(()=>calendarWeek(season,'2026-02-30'),/válida/);
});
test('a new season uses its own starting date',()=>{
 const second={...season,id:'s2',startDate:'2027-01-07'};
 assert.equal(calendarWeek(second,'2027-01-09').week,1);
 assert.equal(calendarWeek(second,'2027-01-14').week,2);
});
