// Pure shared business logic; no network or secrets.
export const STORES=['Lidl','Kaufland','Billa','Fantastico'];
export const GOALS=['cut','recomp','maintain','bulk'];
export function targets(p){
 const a=Number(p.age),h=Number(p.height),w=Number(p.weight),activity=Number(p.activity);
 if(![a,h,w,activity].every(Number.isFinite)||a<18||a>90||h<130||h>220||w<40||w>250||![1.2,1.375,1.55,1.725,1.9].includes(activity)||!['male','female'].includes(p.sex)||!GOALS.includes(p.goal)) throw Error('Invalid adult profile');
 const bmr=10*w+6.25*h-5*a+(p.sex==='male'?5:-161);
 const tdee=bmr*activity, delta={cut:-400,recomp:-250,maintain:0,bulk:200}[p.goal];
 const kcal=Math.round(Math.max(p.sex==='male'?1500:1200,tdee+delta)/50)*50;
 const protein=Math.round(Math.min(w,25*(h/100)**2)*({cut:1.6,recomp:1.8,maintain:1.2,bulk:1.8}[p.goal]));
 const fat=Math.round(kcal*.28/9);
 return {bmr:Math.round(bmr),tdee:Math.round(tdee),bmi:Math.round(w/(h/100)**2*10)/10,kcal,protein,fat,carbs:Math.round((kcal-protein*4-fat*9)/4)};
}
export function normalizePlan(data, offers, opts){
 const duration=opts.duration??7;if(![7,14,30].includes(duration))throw Error('Invalid duration');
 if(!data||!Array.isArray(data.products)||!Array.isArray(data.recipes)||!Array.isArray(data.days)||data.days.length!==duration)throw Error('Invalid plan structure');
 if(data.products.length>80||data.recipes.length>42)throw Error('Plan too large');
 const verified=new Map(offers.map(o=>[o.id,o])), products=new Map(), recipes=new Map(), needs=new Map();
 const text=(x,max=500)=>{if(typeof x!=='string'||!x.trim()||x.length>max)throw Error('Invalid text');return x.trim()};
 const num=(x,min,max)=>{if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max)throw Error('Invalid quantity');return x};
 for(const raw of data.products){
  const id=text(raw.id,50);if(products.has(id))throw Error('Duplicate product');
  const o=verified.get(raw.offer_id);
  if(raw.offer_id!=null&&!o)throw Error('Unknown offer ID');
  if(opts.require_offers&&!o)throw Error('Ingredient lacks a verified catalog offer');
  const name=o?o.name:text(raw.name,150);
  const n=raw.nutrition_per_100g;
  if(!n)throw Error('Missing nutrients');
  const nutrients={kcal:num(n.kcal,0,950),protein:num(n.protein,0,100),carbs:num(n.carbs,0,100),fat:num(n.fat,0,100),fiber:num(n.fiber,0,100)};
  if(nutrients.protein+nutrients.carbs+nutrients.fat>105)throw Error('Invalid nutrients');
  const yieldRatio=num(raw.edible_ratio,0.2,1);
  products.set(id,{id,name,offer:o||null,nutrients,edible_ratio:yieldRatio});
 }
 for(const r of data.recipes){
  const id=text(r.id,50);if(recipes.has(id)||!Array.isArray(r.ingredients)||r.ingredients.length<1||r.ingredients.length>20||!Array.isArray(r.steps)||r.steps.length<1||r.steps.length>12)throw Error('Invalid recipe');
  const nutrition={kcal:0,protein:0,carbs:0,fat:0,fiber:0};
  const ingredients=r.ingredients.map(i=>{const p=products.get(i.product_id);if(!p)throw Error('Unknown product');const grams=num(i.grams,0.1,1200);for(const k of Object.keys(nutrition))nutrition[k]+=p.nutrients[k]*grams/100;return {product_id:p.id,grams};});
  const rec={id,title:text(r.title,160),minutes:num(r.minutes,1,180),ingredients,steps:r.steps.map(s=>text(s,500)),nutrition:Object.fromEntries(Object.entries(nutrition).map(([k,v])=>[k,Math.round(v*10)/10]))};
  recipes.set(id,rec);
 }
 const seen=new Set(), days=data.days.map((d,i)=>{
  if(d.day!==i+1||!Array.isArray(d.meals)||d.meals.length!==opts.meals)throw Error('Invalid daily meal count');
  const nutrition={kcal:0,protein:0,carbs:0,fat:0,fiber:0};
  const meals=d.meals.map(m=>{const r=recipes.get(m.recipe_id);if(!r)throw Error('Unknown recipe');seen.add(r.id);for(const n of Object.keys(nutrition))nutrition[n]+=r.nutrition[n];for(const g of r.ingredients)needs.set(g.product_id,(needs.get(g.product_id)||0)+g.grams);return {slot:text(m.slot,50),recipe_id:r.id};});
  return {day:i+1,meals,nutrition:Object.fromEntries(Object.entries(nutrition).map(([k,v])=>[k,Math.round(v*10)/10]))};
 });
 // Merge the same exact offer across different ingredient IDs, rounding packages only once.
 const groups=new Map();
 for(const [id,grams] of needs){const p=products.get(id),o=p.offer,key=o?'offer:'+o.id:'unknown:'+id,prev=groups.get(key)||{key,name:p.name,store:o?.store||null,offer:o,used_g:0,required_g:0};prev.used_g+=grams;prev.required_g+=grams/p.edible_ratio;groups.set(key,prev);}
 const shopping=[...groups.values()].map(g=>{const o=g.offer;const packs=o?Math.ceil(g.required_g/o.pack_g-1e-9):null;return {...g,used_g:Math.round(g.used_g),required_g:Math.round(g.required_g),packs,remaining_g:o?Math.round(packs*o.pack_g-g.required_g):null,cost_cents:o?packs*o.price_cents:null};});
 const known=shopping.reduce((s,x)=>s+(x.cost_cents??0),0),missing=shopping.filter(x=>x.cost_cents===null).length;
 const avg=Object.fromEntries(['kcal','protein','carbs','fat','fiber'].map(k=>[k,Math.round(days.reduce((s,d)=>s+d.nutrition[k],0)/duration)]));
 const warnings=[];
 if(missing)warnings.push('missing_prices');
 if(known>opts.budget*100)warnings.push('over_budget');
 if(days.some(d=>Math.abs(d.nutrition.kcal-opts.target.kcal)>opts.target.kcal*.1||d.nutrition.protein<opts.target.protein*.9))warnings.push('nutrition_deviation');
 return {products:[...products.values()].filter(p=>needs.has(p.id)),recipes:[...recipes.values()].filter(r=>seen.has(r.id)),days,shopping,avg,known_cost_cents:known,missing_prices:missing,warnings,target:opts.target,budget:opts.budget,duration,week_start:opts.week_start,locale:opts.locale};
}
