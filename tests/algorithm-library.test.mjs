import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const block=html.match(/<script>\s*(\/\* CFOP algorithm reference:[\s\S]*?)<\/script>/)[1];
const win={},handlers={},main={innerHTML:""},results={innerHTML:""},dialog={innerHTML:"",open:false,showModal(){this.open=true},close(){this.open=false},setAttribute(){},addEventListener(){}};
const doc={addEventListener:(k,f)=>handlers[k]=f,querySelector:q=>q==="#main"?main:q==="#alg-results"?results:null,createElement:()=>dialog,body:{append(){}},querySelectorAll:()=>[]};
const {cases,solved,apply,snapshot,sticker,overhead,invert}=new Function("window","document",block.replace(/\}\)\(\);\s*$/,"window._test={cases,solved,apply,snapshot,sticker,overhead,invert};})();")+";return window._test")(win,doc);
test("complete and uniquely identified case catalog",()=>{
 assert.deepEqual(["F2L","OLL","PLL"].map(t=>cases.filter(c=>c.type===t).length),[41,57,21]);
 assert.equal(new Set(cases.map(c=>c.id)).size,119);
});
test("each setup and solution restores the cube; all OLL and PLL cases preserve F2L",()=>{
 for(const c of cases){
  for(const a of c.algorithms)assert.equal(snapshot(apply(apply(solved(),invert(a)),a)),snapshot(solved()),c.id);
  const cube=apply(solved(),c.setup);
  if(c.type!=="F2L")assert.ok(cube.filter(s=>s.p[1]<1).every(s=>s.c===sticker(cube,s.n,s.n)),c.id);
  if(c.type==="PLL")assert.ok(cube.filter(s=>s.n[1]===1).every(s=>s.c==="Y"),c.id);
  if(c.type==="F2L")assert.ok(cube.filter(s=>s.p[1]===-1&&s.p.filter(x=>x!==0).length<=2).every(s=>s.c===sticker(cube,s.n,s.n)),c.id);
 }
});
test("57 distinct OLL shapes up to rotation",()=>{
 const canonical=g=>{const k=[];for(let i=0;i<4;i++){k.push(g.flat().join(""));g=g[0].map((_,j)=>g.map(r=>r[j]).reverse())}return k.sort()[0]};
 assert.equal(new Set(cases.filter(c=>c.type==="OLL").map(c=>canonical(overhead(apply(solved(),c.setup)).map(r=>r.map(s=>s==="Y"||s==="_"?s:"-"))))).size,57);
});
test("case markup hides solutions until opening and guide covers all 18 turn types",async()=>{
 let page=win.CubeLibrary.render("algorithms");
 assert.equal((page.match(/data-alg-open=/g)||[]).length,41);
 assert.ok(!page.includes("Copy algorithm"));
 await handlers.click({target:{closest:()=>({dataset:{algType:"OLL"}})}});
 assert.equal((main.innerHTML.match(/data-alg-open=/g)||[]).length,57);
 await handlers.click({target:{closest:()=>({dataset:{algType:"PLL"}})}});
 assert.equal((main.innerHTML.match(/data-alg-open=/g)||[]).length,21);
 await handlers.click({target:{closest:()=>({dataset:{algOpen:"pll-01"}})}});
 assert.equal(dialog.open,true);assert.match(dialog.innerHTML,/Copy algorithm/);assert.match(dialog.innerHTML,/Permutation to solve/);
 await handlers.click({target:{closest:()=>({dataset:{algStep:"1"}})}});
 assert.match(dialog.innerHTML,/After move 1/);
 page=win.CubeLibrary.render("notation");
 assert.equal((page.match(/data-turn=/g)||[]).length,54);
 for(const m of "UDRLFBMESrufldbxyz")for(const suffix of ["","'","2"]){
  const a=m+suffix;assert.equal(snapshot(apply(apply(solved(),a),invert(a))),snapshot(solved()));
 }
});
