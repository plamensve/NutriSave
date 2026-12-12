import test from 'node:test';import assert from 'node:assert/strict';import {targets,normalizePlan} from '../docs/core.mjs';
const target=targets({age:37,height:184,weight:103,activity:1.55,sex:'male',goal:'recomp'});
test('Mifflin and bounded adult goals',()=>{assert.equal(target.bmr,2000);assert.equal(target.kcal,2850);assert.throws(()=>targets({age:16,height:170,weight:60,activity:1.2,sex:'male',goal:'cut'}));});
const data={products:[{id:'p',name:'test',offer_id:'o',edible_ratio:.5,nutrition_per_100g:{kcal:100,protein:5,carbs:10,fat:2,fiber:1}}],recipes:[{id:'r',title:'test',minutes:20,ingredients:[{product_id:'p',grams:100}],steps:['Cook']}],days:Array.from({length:7},(_,i)=>({day:i+1,meals:[{slot:'a',recipe_id:'r'},{slot:'b',recipe_id:'r'},{slot:'c',recipe_id:'r'}]}))};
const opt={target,budget:20,meals:3,week_start:'2026-12-14',locale:'bg'};
test('whole packs, edible yield and totals',()=>{const p=normalizePlan(data,[{id:'o',name:'test',store:'Lidl',pack_g:1000,price_cents:200}],opt);assert.equal(p.shopping[0].packs,5);assert.equal(p.shopping[0].required_g,4200);assert.equal(p.known_cost_cents,1000);assert.equal(p.avg.kcal,300);assert.ok(p.warnings.includes('nutrition_deviation'));});
test('unknown price is not zero',()=>{const p=normalizePlan(data,[],opt);assert.equal(p.shopping[0].cost_cents,null);assert.equal(p.missing_prices,1);assert.ok(p.warnings.includes('missing_prices'));});
test('reject invalid days',()=>assert.throws(()=>normalizePlan({...data,days:data.days.slice(0,6)},[],opt)));
