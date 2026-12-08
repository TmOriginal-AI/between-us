import assert from 'node:assert/strict';
import {createPersonalBridge} from '../personal-sync-bridge.mjs';
const defaults={checkins:[],tasks:{},journal:[],commitments:[],sessions:[],name:'',mode:'personal'};
const rows=new Map();let writes=0;
const key=r=>JSON.stringify([r.user_id,r.kind,r.record_id]);
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(data)});
function device(owner){
 const map=new Map(),legacyKey='personal:'+owner;
 let online=true,valid=true,db=structuredClone(defaults);
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const fetcher=async(url,opts)=>{
  if(!online)throw Error('offline');
  const auth=opts.headers.Authorization.slice(7);if(auth!==owner)return response([],403);
  const u=new URL(url),filter=k=>u.searchParams.get(k)?.slice(3);
  if(opts.method==='GET'){
   const offset=Number(u.searchParams.get('offset')||0),limit=Number(u.searchParams.get('limit')||200);
   return response([...rows.values()].filter(r=>r.user_id===owner&&filter('user_id')===owner).sort((a,b)=>a.kind.localeCompare(b.kind)||a.record_id.localeCompare(b.record_id)).slice(offset,offset+limit));
  }
  const data=JSON.parse(opts.body);
  if(opts.method==='POST'){
   if(data.user_id!==owner||data.revision!==1||rows.has(key(data)))return response([],409);
   rows.set(key(data),structuredClone(data));writes++;return response([data],201);
  }
  const k=key({user_id:owner,kind:filter('kind'),record_id:filter('record_id')}),old=rows.get(k);
  if(filter('user_id')!==owner||!old||old.revision!==Number(filter('revision')))return response([]);
  if(data.revision!==old.revision+1||old.payload===null&&data.payload!==null)return response([],409);
  const next={...old,...data};rows.set(k,next);writes++;return response([next]);
 };
 const bridge=createPersonalBridge({storage,legacyKey,defaults,api:'https://example.invalid',apiKey:'mock',valid:()=>valid,fetcher});
 function save(fn){fn(db);storage.setItem(legacyKey,JSON.stringify(db));}
 async function run(){bridge.stage(owner,db);const result=await bridge.run(owner,owner);if(result==='synced')db=bridge.apply(owner);return result}
 return {bridge,save,run,get db(){return db},offline:()=>online=false,online:()=>online=true,logout:()=>valid=false,login:()=>valid=true};
}
const a=device('alice'),b=device('alice'),other=device('bob');
a.save(d=>{d.journal.push({id:'j1',text:'private',prompt:'free',at:1});d.commitments.push({id:'c1',text:'task',due:'',done:false,at:2});d.sessions.push({id:'s1',topic:'topic',answers:['answer'],at:3});d.checkins.push({day:'2026-12-08',mood:3,needs:[],at:4});d.tasks['2026-12-08']=true});
assert.equal(await a.run(),'synced');assert.equal(await b.run(),'synced');assert.deepEqual(b.db,a.db);
assert.equal(await other.run(),'synced');assert.deepEqual(other.db.journal,[]);
const count=writes;await a.run();await b.run();assert.equal(writes,count);
b.offline();b.save(d=>d.journal[0].text='offline edit');await assert.rejects(b.run(),/offline/);assert.equal(b.db.journal[0].text,'offline edit');
b.online();assert.equal(await b.run(),'synced');assert.equal(await a.run(),'synced');assert.equal(a.db.journal[0].text,'offline edit');
a.save(d=>d.commitments[0].done=true);assert.equal(await a.run(),'synced');await b.run();assert.equal(b.db.commitments[0].done,true);
a.save(d=>d.sessions=[]);await a.run();await b.run();assert.equal(b.db.sessions.length,0);assert.equal([...rows.values()].find(r=>r.kind==='sessions').payload,null);
a.save(d=>d.journal[0].text='version A');b.save(d=>d.journal[0].text='version B');await a.run();assert.equal(await b.run(),'conflict');const c=b.bridge.read().state.conflicts[0];assert.equal(c.local.payload.text,'version B');assert.equal(c.remote.payload.text,'version A');assert.equal(b.db.journal[0].text,'version B');assert.throws(()=>b.bridge.apply('alice'),/Resolve conflicts/);
b.logout();await assert.rejects(b.run(),/Session changed/);b.login();assert.equal(await b.run(),'conflict');
assert.equal(other.db.journal.length,0);assert.ok([...rows.values()].filter(r=>r.user_id==='bob').every(r=>r.kind==='preferences'));
console.log('PASS personal two-device integration: six record kinds, offline retry, deduplication, updates, deletion, conflicts and isolated account');
