import {fetchCatalog} from './catalog.mjs';
const env=(k:string)=>Deno.env.get(k)||'';
const legacy=env('SUPABASE_SERVICE_ROLE_KEY');
let secret='';
try{const k=JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}');if(typeof k.default==='string'&&k.default.startsWith('sb_secret_'))secret=k.default;}catch{}
const service=secret||legacy;
async function equal(a:string,b:string){if(!a||!b||a.length>4096)return false;const e=new TextEncoder();const x=new Uint8Array(await crypto.subtle.digest('SHA-256',e.encode(a))),y=new Uint8Array(await crypto.subtle.digest('SHA-256',e.encode(b)));let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;}
async function db(path:string,method:string,body:unknown){
 const r=await fetch(env('SUPABASE_URL')+'/rest/v1/'+path,{method,headers:{apikey:service,...(secret?{}:{Authorization:'Bearer '+service}),'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(body)});
 return r;
}
Deno.serve(async(req)=>{
 if(req.method!=='POST')return Response.json({error:'POST only'},{status:405});
 const authorized=await equal(req.headers.get('apikey')||'',secret)||await equal(req.headers.get('authorization')||'',legacy?'Bearer '+legacy:'');
 if(!service||!authorized)return Response.json({error:'Unauthorized'},{status:401});
 const key=env('PRICE_BAROMETER_API_KEY').trim();
 if(!key)return Response.json({error:'Price API key missing'},{status:503});
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const body=await req.json().catch(()=>({}));
 if(body?.action==='diagnose'){
  if(!key.startsWith('pb_')||key.includes('...')||/\s/.test(key))return Response.json({error:'Invalid Price Barometer key format'},{status:400});
  // Claim the single reserved diagnostic request atomically after the original 401.
  const path='nutrisave_price_sync_runs?run_day=eq.'+day+'&status=eq.failed&details->>error=eq.Price%20API%20HTTP%20401';
  const claim=await fetch(env('SUPABASE_URL')+'/rest/v1/'+path,{method:'PATCH',headers:{apikey:service,...(secret?{}:{Authorization:'Bearer '+service}),'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({status:'running',details:{diagnostic:'started'},finished_at:null})});
  if(!claim.ok||!(await claim.json()).length)return Response.json({error:'Diagnostic already used or no eligible failed run'},{status:409});
  let result:any;
  try{
   const r=await fetch('https://prices.alexandergekov.com/api/v1/products?only_valid=true&limit=1&page=1',{headers:{Authorization:'Bearer '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!r.ok)result={diagnostic:'failed',price_api_status:r.status};
   else{const j=await r.json();result={diagnostic:Array.isArray(j.data)&&Number.isInteger(j.meta?.total)?'ok':'invalid_response',price_api_status:r.status,total:j.meta?.total??null};}
  }catch{result={diagnostic:'network_error'};}
  const saved=await db('nutrisave_price_sync_runs?run_day=eq.'+day,'PATCH',{status:'failed',details:result,finished_at:new Date().toISOString()});
  return Response.json({...result,recorded:saved.ok},{status:result.diagnostic==='ok'&&saved.ok?200:502});
 }
 if(body?.action==='import'){
 const claim=await fetch(env('SUPABASE_URL')+'/rest/v1/nutrisave_price_sync_runs?run_day=eq.'+day+'&status=eq.failed&details->>diagnostic=eq.ok',{method:'PATCH',headers:{apikey:service,...(secret?{}:{Authorization:'Bearer '+service}),'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({status:'running',details:{import:'started',reserved_requests:48},finished_at:null})});
 if(!claim.ok||!(await claim.json()).length)return Response.json({error:'Import already attempted or diagnostic missing'},{status:409});
 }else{
 const lock=await db('nutrisave_price_sync_runs','POST',{run_day:day});
 if(!lock.ok)return Response.json({error:lock.status===409?'Already attempted today':'Cannot register run'},{status:lock.status===409?409:502});
 }
 const finish=async(status:string,details:unknown)=>{const r=await db('nutrisave_price_sync_runs?run_day=eq.'+day,'PATCH',{status,details,finished_at:new Date().toISOString()});if(!r.ok)throw Error('Cannot update run status');};
 try{
  const c=await fetchCatalog(key);
  const details={count:c.products.length,requests:c.requests,total_pages:c.totalPages,next_page:c.complete?null:c.requests+1,priced_weighted:c.products.filter((p:any)=>p.price_cents>0&&p.pack_g>0).length};
  const r=await db('nutrisave_catalog_snapshots','POST',{request_count:c.requests,total_pages:c.totalPages,complete:c.complete,products:c.products});
  if(!r.ok)throw Error('Snapshot write failed');
  await finish(c.complete?'complete':'partial',details);
  return Response.json({...details,complete:c.complete});
 }catch(e){const msg=e instanceof Error?e.message:'Unknown error';await finish('failed',{error:msg}).catch(()=>{});return Response.json({error:msg},{status:502});}
});
