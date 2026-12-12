export const BASE = 'https://prices.alexandergekov.com/api/v1';
export function packGrams(quantity) {
  const m = String(quantity ?? '').trim().toLowerCase().replace(/,/g,'.').match(/^(?:(\d+)\s*[xх×]\s*)?(\d+(?:\.\d+)?)\s*(kg|кг|g|гр\.?|г)$/u);
  if (!m) return null;
  const grams = Number(m[1] || 1)*Number(m[2])*(['kg','кг'].includes(m[3])?1000:1);
  return Number.isFinite(grams)&&grams>0?grams:null;
}
export function normalizeProduct(p) {
  if (!Number.isSafeInteger(p?.id)||p.id<=0||typeof p.name!=='string'||!p.name.trim()) return null;
  const eur = typeof p.price_eur==='number'&&Number.isFinite(p.price_eur)&&p.price_eur>0?Math.round(p.price_eur*100):null;
  return {source_id:p.id,name:p.name,store:p.supermarket?.name??null,store_slug:p.supermarket?.slug??null,category:p.category??null,quantity:p.quantity??null,pack_g:packGrams(p.quantity),price_cents:eur,valid_from:p.brochure?.valid_from??null,valid_until:p.brochure?.valid_until??null,brochure_id:p.brochure?.id??null,raw:p};
}
export async function fetchCatalog(key,{fetcher=fetch,maxPages=48}={}) {
  if (!key) throw Error('PRICE_BAROMETER_API_KEY missing');
  if (!Number.isInteger(maxPages)||maxPages<1||maxPages>48) throw Error('Invalid request budget');
  const products=new Map();let totalPages=1,requests=0;
  for(let page=1;page<=Math.min(totalPages,maxPages);page++){
    const url=new URL(BASE+'/products');
    url.search=new URLSearchParams({only_valid:'true',limit:'20',page:String(page)}).toString();
    requests++;
    const response=await fetcher(url,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw Error('Price API HTTP '+response.status);
    const body=await response.json();
    if(!Array.isArray(body.data)||!Number.isInteger(body.meta?.total_pages)||body.meta.total_pages<0) throw Error('Invalid API response');
    if(page===1) totalPages=body.meta.total_pages;
    else if(totalPages!==body.meta.total_pages) throw Error('Catalog changed during pagination');
    for(const raw of body.data){const p=normalizeProduct(raw);if(p)products.set(p.source_id,p);}
  }
  return {products:[...products.values()],requests,totalPages,complete:totalPages<=maxPages};
}
