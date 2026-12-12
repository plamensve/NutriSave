import {fetchCatalog} from './catalog.mjs';
const env=(k:string)=>Deno.env.get(k)||'';
const service=env('SUPABASE_SERVICE_ROLE_KEY');
async function db(path:string,method:string,body:unknown){
 const r=await fetch(env('SUPABASE_URL')+'/rest/v1/'+path,{method,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(body)});
 return r;
}
Deno.serve(async(req)=>{
 if(req.method!=='POST')return Response.json({error:'POST only'},{status:405});
 if(!service||req.headers.get('authorization')!=='Bearer '+service)return Response.json({error:'Unauthorized'},{status:401});
 const key=env('PRICE_BAROMETER_API_KEY');
 if(!key)return Response.json({error:'Price API key missing'},{status:503});
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const lock=await db('nutrisave_price_sync_runs','POST',{run_day:day});
 if(!lock.ok)return Response.json({error:lock.status===409?'Already attempted today':'Cannot register run'},{status:lock.status===409?409:502});
 const finish=async(status:string,details:unknown)=>{const r=await db('nutrisave_price_sync_runs?run_day=eq.'+day,'PATCH',{status,details,finished_at:new Date().toISOString()});if(!r.ok)throw Error('Cannot update run status');};
 try{
  const c=await fetchCatalog(key);
  const details={count:c.products.length,requests:c.requests,total_pages:c.totalPages};
  const r=await db('nutrisave_catalog_snapshots','POST',{request_count:c.requests,total_pages:c.totalPages,complete:c.complete,products:c.products});
  if(!r.ok)throw Error('Snapshot write failed');
  await finish(c.complete?'complete':'partial',details);
  return Response.json({...details,complete:c.complete});
 }catch(e){const msg=e instanceof Error?e.message:'Unknown error';await finish('failed',{error:msg}).catch(()=>{});return Response.json({error:msg},{status:502});}
});
