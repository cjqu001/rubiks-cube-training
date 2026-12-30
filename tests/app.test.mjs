// Drives the real page in headless Chrome or Edge. Run: node --test
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { launch, serve } from "./browser.mjs";

let browser, site;
before(async () => { site = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); site?.close(); });

const DAY = 86400000, NOW = Date.UTC(2027, 0, 15, 12);
const clock = `Date.now=()=>${NOW}+(globalThis.later||0);`;
const open = async (t, options = {}, url = site.url + '#home') => {
  const tab = await browser.open(url, options);
  t.after(async () => { await tab.close(); assert.deepEqual(tab.errors, [], "page errors"); });
  return tab;
};
const total = async tab => (await tab.text(".overall b"));
const rate = (tab, id, level) => tab.click(`[data-a="rate:${id}:${level}"]`);
const record = (level, due, log = []) => ({ level, before: null, due, note: "", log });
// Put a known record in storage and load it the way a returning visitor would.
const seed = async (tab, data) => { await tab.run(`localStorage.setItem(storeKey,${JSON.stringify(JSON.stringify({ version: 1, skills: {}, tips: {}, ...data }))})`); await tab.reload(); };
const upload = async (tab, text) => {
  await tab.run(`(async()=>{const d=new DataTransfer();d.items.add(new File([${JSON.stringify(text)}],"b.json"));const u=$("#upload");u.files=d.files;u.dispatchEvent(new Event("change"));await new Promise(r=>setTimeout(r,150))})()`);
};

test("fresh start, the 28-skill count, reload, bonuses and undo", async t => {
  const tab = await open(t);
  assert.equal(await total(tab), "0/28 from memory");
  assert.match(await tab.text(".next"), /The white sticker faces up/);
  assert.match(await tab.text(".next"), /first Cross drill/);
  assert.equal(await tab.run("order(core)[0].id"), "cross-top");
  assert.match(await tab.text("#foot"), /Saved on this browser/);

  await rate(tab, "cross-direct", 3);
  await tab.reload();
  assert.equal(await total(tab), "1/28 from memory");
  assert.equal(await tab.run(`rec(byId("cross-direct")).log.length`), 0, "self-assessment is not an attempt");

  await tab.click('[data-a="bonus:0"]');
  await rate(tab, "swap-adjacent", 3); await rate(tab, "swap-opposite", 3);
  await tab.click('[data-a="stage:2"]'); await tab.click('[data-a="bonus:2"]');
  await rate(tab, "oll-dot", 3);
  await tab.run(`location.hash="tips"`);
  await tab.run("new Promise(r=>setTimeout(r,50))");
  await tab.click('[data-tip="B1"]');
  assert.match(await tab.text("#tipCount"), /^1 of 17/);
  await tab.run(`location.hash="home"`);
  await tab.run("new Promise(r=>setTimeout(r,50))");
  assert.equal(await total(tab), "1/28 from memory");

  await rate(tab, "cross-direct", 2);
  assert.equal(await total(tab), "0/28 from memory");
  await tab.reload();
  await tab.click("#undoBtn");
  assert.equal(await total(tab), "1/28 from memory", "undo survives a reload");
});

test("recommendation order with fixed dates", async t => {
  const tab = await open(t, { before: clock });
  const first = () => tab.run("order(core)[0].id");
  await seed(tab, { skills: { "cross-top": record(3, NOW + 5 * DAY), "pll-h": record(2, NOW - DAY), "oll-pi": record(1, NOW - 3 * DAY) } });
  assert.deepEqual(await tab.run("order(core).slice(0,3).map(s=>s.id)"), ["oll-pi", "pll-h", "cross-direct"]);
  assert.match(await tab.text(".next .why"), /review was due/);
  await seed(tab, { skills: { "cross-top": record(3, NOW + 5 * DAY) } });
  assert.equal(await first(), "cross-direct");
  assert.match(await tab.text(".next .why"), /next new skill/);

  const ids = await tab.run("core.map(s=>s.id)");
  await seed(tab, { skills: Object.fromEntries(ids.map((id, i) => [id, record(3, NOW + (30 - i) * DAY)])) });
  assert.equal(await first(), ids.at(-1));
  assert.equal(await total(tab), "28/28 from memory");
  assert.match(await tab.text(".next .why"), /Nothing is due.*optional/);
  await tab.click("#practiceBtn");
  assert.match(await tab.text("#modal"), /Start optional review/);
});

test("rating intervals", async t => {
  const tab = await open(t, { before: clock });
  for (const [level, days] of [[3, 7], [2, 2], [1, 1], [0, 0]]) {
    await rate(tab, "cross-top", level);
    assert.equal(await tab.run(`rec(byId("cross-top")).due`), NOW + days * DAY);
  }
});

test("a session: five skills, one retry, undo, setup rotation", async t => {
  const tab = await open(t, { before: clock });
  await tab.click("#practiceBtn"); await tab.click('[data-a="session:all"]');
  assert.equal(await tab.run("new Set(quiz.queue.map(q=>q.id)).size"), 5);
  assert.match(await tab.text("#modal"), /Setup from solved[\s\S]*I’m ready/);
  await tab.click('[data-a="ready"]');
  assert.equal(await tab.run(`$("#modal details").open`), false, "setup folds away");
  await tab.click('[data-a="reveal"]'); await tab.click('[data-a="grade:0"]');
  assert.equal(await tab.run("quiz.queue.length"), 6);
  await tab.click('[data-a="retry"]');
  assert.deepEqual(await tab.run(`[quiz.queue.length,quiz.round,rec(byId("cross-top")).log.length]`), [5, 0, 0]);
  await tab.click('[data-a="grade:0"]');
  for (let i = 0; i < 4; i++) { await tab.click('[data-a="reveal"]'); await tab.click('[data-a="grade:3"]'); }
  assert.match(await tab.text("#modalTitle"), /Second try/);
  await tab.click('[data-a="reveal"]'); await tab.click('[data-a="grade:0"]');
  assert.match(await tab.text("#modal"), /5 skills in 6 attempts/);
  assert.equal(await tab.run("state.skills['cross-top'].log.length"), 2);
  await tab.click('[data-a="close"]');
  assert.equal(await total(tab), "4/28 from memory");

  // cross-bad has four setups, and each attempt moves on to the next one.
  const seen = await tab.run(`[0,1,2,3,4].map(()=>{const s=byId("cross-bad"),v=nextVariant(s);rate(s,2,v);return v})`);
  assert.deepEqual(seen, [0, 1, 2, 3, 0]);
  assert.ok(await tab.run(`sessionFor("all").every(q=>!byId(q.id).bonus)`), "extras stay opt-in");
});

test("nothing gives the answer away before Reveal", async t => {
  const tab = await open(t);
  const leaks = await tab.run(`skills.flatMap(s=>variants(s).flatMap((d,v)=>{
    startQuiz([{id:s.id,v}]);const bad=[];
    for(const step of ["start","ready"]){
      if(step==="ready"){quiz.ready=true;showQuiz()}
      const seen=modal.innerHTML.replaceAll("&#39;","'"),plain=modal.textContent,key=s.id+"/"+v+"/"+step;
      if(seen.includes(s.id))bad.push(key+" id");
      if(plain.includes(d.why))bad.push(key+" why");
      if(/Video|Must Know|Solving the Cross|One solution|My note/.test(plain))bad.push(key+" extras");
      if(s.grid&&new RegExp("\\\\b("+(s.name.split(" / ").filter(n=>n.length>1).join("|")||"(?!)")+")\\\\b").test(modal.innerHTML))bad.push(key+" name");
      if(!s.grid&&plain.includes(s.name))bad.push(key+" name");
      if(modal.querySelectorAll(".moves").length!==1)bad.push(key+" moves");
    }
    quiz.reveal=true;showQuiz();
    if(!modal.textContent.includes(s.name)||!modal.textContent.includes(d.why))bad.push(s.id+" missing after reveal");
    return bad}))`);
  assert.deepEqual(leaks, []);
  await tab.run(`startQuiz([{id:"oll-sune",v:0}])`);
  assert.match(await tab.run(`$("#modal [role=img]").getAttribute("aria-label")`), /Front side, left to right: not yellow, not yellow, yellow/);
  await tab.click('[data-a="reveal"]');
  assert.equal(await tab.run(`$("#modal .answer .moves").textContent`), "R U R' U R U2 R'");
  assert.equal(await tab.run("document.activeElement.id"), "answerTitle");
  await tab.run(`startQuiz([{id:"pll-z",v:0}]);quiz.reveal=true;showQuiz()`);
  assert.deepEqual(await tab.run(`[...document.querySelectorAll(".answer .moves")].map(e=>e.textContent)`), ["M' U' M2 U' M2 U' M' U2 M2", "U"]);
  assert.equal(await tab.run("Object.keys(state.skills).length"), 0, "revealing never changes progress");
});

test("videos open the right place", async t => {
  const tab = await open(t);
  assert.equal(await tab.run(`jump("B",322)`), "https://www.youtube.com/watch?v=M-vKaV2NbEo&t=322s");
  assert.equal(await tab.run(`jump("T",67)`), "https://www.youtube.com/watch?v=HDlDcRhCR0Q&t=67s");
  assert.ok(await tab.run(`tips.every(t=>{openTip(t);const u=new URL(modal.querySelector("a").href);return u.searchParams.get("t")===t.sec+"s"&&u.searchParams.get("v")===(t.id[0]==="B"?"M-vKaV2NbEo":"HDlDcRhCR0Q")})`));
  assert.ok(await tab.run(`skills.every(s=>variants(s).every(d=>!d.video||source(s,d).includes((d.video==="B"?"M-vKaV2NbEo":"HDlDcRhCR0Q")+"&amp;t="+d.sec+"s")))`));
});

test("notes, backup round trip, cancel and bad files", async t => {
  const tab = await open(t);
  await tab.click('[data-a="expand:cross-top"]');
  const text = `<img src=x onerror="alert(1)"> F2 & 'smile'`;
  await tab.run(`(()=>{const n=$('[data-note="cross-top"]');n.value=${JSON.stringify(text)};n.dispatchEvent(new Event("input",{bubbles:true}))})()`);
  await tab.reload();
  await tab.click('[data-a="expand:cross-top"]');
  assert.equal(await tab.run(`$('[data-note="cross-top"]').value`), text);
  assert.equal(await total(tab), "0/28 from memory", "a note never changes progress");
  await tab.run(`startQuiz([{id:"cross-top",v:0}]);quiz.reveal=true;showQuiz()`);
  assert.equal(await tab.text(".myNote"), text);
  assert.equal(await tab.run(`document.querySelectorAll("#modal img").length`), 0);
  await tab.click('[data-a="grade:3"]'); await tab.click('[data-a="close"]');

  await tab.click("#backupBtn"); await tab.click('[data-a="export"]');
  let name;
  for (let i = 0; i < 50 && !name; i++) { await new Promise(r => setTimeout(r, 100)); name = existsSync(tab.downloads) && readdirSync(tab.downloads).find(f => f.endsWith(".json")); }
  assert.match(name, /^cfop-backup-\d{4}-\d\d-\d\d\.json$/);
  const saved = readFileSync(join(tab.downloads, name), "utf8"), now = () => tab.run("JSON.stringify(state)");
  assert.equal(JSON.stringify(JSON.parse(saved)), await now());

  await tab.click('[data-a="close"]');
  await rate(tab, "cross-top", 0); await rate(tab, "cross-direct", 3);
  const changed = await now();
  await tab.click("#backupBtn"); await upload(tab, saved);
  assert.match(await tab.text("#modal"), /Replace your progress/);
  await tab.click('#modal .actions [data-a="close"]');
  assert.equal(await now(), changed, "cancel changes nothing");

  const good = JSON.parse(saved), bad = [
    "not json", "[]", "null", "{}",
    JSON.stringify({ ...good, version: 2 }),
    JSON.stringify({ ...good, skills: { "cross-nope": good.skills["cross-top"] } }),
    JSON.stringify({ ...good, skills: { "cross-top": { ...good.skills["cross-top"], due: "tomorrow" } } }),
    JSON.stringify({ ...good, skills: { "cross-top": { ...good.skills["cross-top"], level: 4 } } }),
    JSON.stringify({ ...good, skills: { "cross-top": { ...good.skills["cross-top"], note: {} } } }),
    JSON.stringify({ ...good, skills: { "cross-top": { ...good.skills["cross-top"], log: [{ at: 1, level: 1, v: 9 }] } } }),
    JSON.stringify({ ...good, tips: { B99: { done: true, note: "" } } }),
    `{"version":1,"tips":{},"skills":{"__proto__":{"level":3}}}`,
  ];
  for (const file of bad) {
    await upload(tab, file);
    assert.match(await tab.text("#modal"), /not imported/, file.slice(0, 60));
    assert.equal(await now(), changed, file.slice(0, 60));
  }
  await upload(tab, saved); await tab.click('[data-a="restore"]');
  await tab.reload();
  assert.equal(JSON.stringify(JSON.parse(saved)), await now());
  assert.equal(await total(tab), "1/28 from memory");
});

test("storage that is blocked, full or damaged", async t => {
  const blocked = await open(t, { before: `Object.defineProperty(window,"localStorage",{get(){throw new DOMException("no","SecurityError")}})` });
  assert.doesNotMatch(await blocked.text("#foot"), /Saved on this browser/);
  assert.match(await blocked.text("#storage"), /not saving changes/);
  await rate(blocked, "cross-top", 3);
  assert.equal(await total(blocked), "1/28 from memory");
  await blocked.click("#backupBtn");
  assert.match(await blocked.text("#modal"), /Export JSON/);

  const full = await open(t);
  await full.run(`Storage.prototype.setItem=()=>{throw new DOMException("full","QuotaExceededError")}`);
  await rate(full, "cross-top", 3);
  assert.match(await full.text("#foot"), /Not saved/);

  const damaged = await open(t);
  await damaged.run(`localStorage.setItem(storeKey,"{oops")`); await damaged.reload();
  await rate(damaged, "cross-top", 3);
  assert.equal(await damaged.run("localStorage.getItem(storeKey)"), "{oops", "damaged data is left alone");
  assert.match(await damaged.text("#storage"), /cannot be read/);
  await damaged.click("#backupBtn"); await damaged.click('[data-a="startOver"]'); await damaged.click('[data-a="startOverYes"]');
  await damaged.reload();
  assert.equal(await total(damaged), "1/28 from memory");
});

test("filters by stage, status and review date", async t => {
  const tab = await open(t, { before: clock });
  await seed(tab, { skills: { "cross-top": record(3, NOW + 5 * DAY), "oll-pi": record(1, NOW - DAY), "pll-h": record(2, NOW + 20 * DAY) } });
  const pick = (id, v) => tab.run(`(()=>{const f=$("#f-${id}");f.value="${v}";f.dispatchEvent(new Event("change",{bubbles:true}))})()`);
  const rows = () => tab.run(`all(".skill").map(e=>e.id.slice(4))`);
  await pick("due", "now"); assert.deepEqual(await rows(), ["oll-pi"]);
  await pick("due", "week"); assert.deepEqual(await rows(), ["cross-top", "oll-pi"]);
  await pick("stage", "0"); assert.deepEqual(await rows(), ["cross-top"]);
  await tab.click('[data-a="clear"]');
  await pick("level", "2"); assert.deepEqual(await rows(), ["pll-h"]);
});

test("layout at 360 px and on desktop", async t => {
  const tab = await open(t, { width: 360, height: 740 });
  const settle = () => tab.run("new Promise(r=>setTimeout(r,60))");
  const fits = async where => {
    assert.ok(await tab.run("document.documentElement.scrollWidth<=innerWidth"), where + " scrolls sideways");
    assert.deepEqual(await tab.run(`(()=>{const root=modal.open?modal:document.body;return [...root.querySelectorAll("button,select,summary,.cb")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&!e.closest("#deck")&&(r.height<40||r.width<40||r.left<-1||r.right>innerWidth+1)}).map(e=>e.outerHTML.slice(0,90))})()`), [], where + " tap targets");
    assert.deepEqual(await tab.run(`(()=>{const root=modal.open?modal:document.body;return [...root.querySelectorAll("button,p,h1,h2,h3,.moves")].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.outerHTML.slice(0,90))})()`), [], where + " clipped text");
  };
  for (const width of [360, 820, 1280]) {
    await tab.size(width, 800);
    await tab.run(`location.hash="home";openStages=new Set([0,1,2,3]);openBonus=new Set([0,2]);undo={id:"cross-top",x:blank()};filters.level="0";render()`); await settle();
    await fits(`home ${width}`);
    for (const id of await tab.run("skills.map(s=>s.id)")) { await tab.run(`opened="${id}";render()`); await fits(`${id} ${width}`); }
    await tab.run(`opened="";skills.forEach(s=>variants(s).forEach((d,v)=>0))`);
    for (const id of ["cross-bad", "pll-y", "oll-sune", "swap-adjacent"]) {
      await tab.run(`startQuiz([{id:"${id}",v:0}])`); await fits(`quiz ${id} ${width}`);
      await tab.run(`quiz.reveal=true;showQuiz()`); await fits(`reveal ${id} ${width}`);
    }
    await tab.run("practiceMenu()"); await fits(`practice menu ${width}`);
    await tab.run("backup()"); await fits(`backup ${width}`);
    await tab.run("closeModal()");
    for (const page of ["tips", "resources"]) { await tab.run(`location.hash="${page}"`); await settle(); await fits(`${page} ${width}`); }
  }
  await tab.run("filters.level='all'");
});

test("refresh under a repository subpath, and opening the file directly", async t => {
  const tab = await open(t, {}, site.url + "#tips");
  await tab.reload();
  assert.equal(await tab.text("h1"), "Cross tips");
  assert.equal(await tab.run("storeKey"), "cfopNotebook.v1./my-repo/");
  const file = await open(t, {}, new URL("../index.html", import.meta.url).href + "#home");
  assert.equal(await total(file), "0/28 from memory");
  await rate(file, "cross-top", 3); await file.reload();
  assert.equal(await total(file), "1/28 from memory");
  await file.run(`location.hash="slides"`); await file.run("new Promise(r=>setTimeout(r,60))");
  await file.press("Escape");
  assert.deepEqual(await file.run(`[deck.hidden,location.hash]`), [true, "#home"]);
});

test("keyboard: focus ring, dialogs and the study deck", async t => {
  const tab = await open(t);
  await tab.press("Tab"); await tab.press("Tab");
  assert.equal(await tab.run("document.activeElement.id"), "practiceBtn");
  assert.equal(await tab.run("getComputedStyle(document.activeElement).outlineStyle"), "solid");
  await tab.press("Enter");
  assert.equal(await tab.run("modal.open"), true);
  await tab.press("Escape");
  assert.deepEqual(await tab.run("[modal.open,document.activeElement.id]"), [false, "practiceBtn"]);
  await rate(tab, "cross-top", 1);
  assert.equal(await tab.run("document.activeElement.dataset.a"), "rate:cross-top:1", "focus stays on the rating");

  await tab.run(`location.hash="slides"`); await tab.run("new Promise(r=>setTimeout(r,60))");
  const at = () => tab.run(`+$("#jump").value`);
  assert.equal(await tab.run("visible(prefs).length"), 53);
  await tab.press("ArrowRight"); assert.equal(await at(), 2);
  await tab.press(" "); assert.equal(await at(), 3);
  await tab.press("End"); assert.equal(await at(), 53);
  await tab.press("ArrowLeft"); assert.equal(await at(), 52);
  await tab.run(`$("#jump").focus();$("#jump").value=10`); await tab.press("Enter"); assert.equal(await at(), 10);
  assert.ok(await tab.run(`(()=>{const r=$(".slide").getBoundingClientRect();return Math.abs(r.width/r.height-16/9)<.01&&r.width<=innerWidth})()`));
  const overflow = await tab.run(`catalog.filter((_,i)=>{showSlide(i);const s=$(".slText"),c=$(".slide").getBoundingClientRect(),l=$(".slLink").getBoundingClientRect();return s.getBoundingClientRect().bottom>l.top+1||l.bottom>c.bottom}).map(c=>c.id)`);
  assert.deepEqual(overflow, [], "slides that overflow");
  await tab.click('[data-a="prev"]'); await tab.click('[data-a="next"]');
  await tab.press("ArrowLeft"); assert.equal(await at(), 52, "arrows still work after the last slide");
  await tab.press("e"); assert.equal(await tab.text("#modalTitle"), "Slide menu");
  await tab.click('[data-a="addSlide"]'); await tab.click("#saveSlides");
  await tab.press("Escape");
  assert.equal(await tab.run("visible(prefs).length"), 54);
  await tab.press("Escape");
  assert.equal(await tab.run("deck.hidden"), true);
});

test("two tabs on the same page stay in step", async t => {
  const tab = await open(t);
  await tab.run(`(async()=>{const f=document.createElement("iframe");f.src=location.href;document.body.append(f);await new Promise(r=>f.onload=r);f.contentDocument.querySelector('[data-a="rate:cross-top:3"]').click();await new Promise(r=>setTimeout(r,200));f.remove()})()`);
  assert.equal(await total(tab), "1/28 from memory");
});


test("default reference shows all 41 F2L cases and navigates to all OLL and PLL algorithms", async t => {
 const tab=await open(t,{},site.url);
 assert.equal(await tab.run('document.querySelectorAll(".alg-card").length'),41);
 assert.equal(await tab.run('document.querySelectorAll(".alg-inline-sequence").length'),43);
 for(const [type,count] of [["oll",57],["pll",21]]){
  await tab.click("#nav-"+type);
  await tab.run("new Promise(r=>setTimeout(r,100))");
  assert.equal(await tab.run('document.querySelectorAll(".alg-card").length'),count);
  assert.equal(await tab.run('document.querySelectorAll(".alg-inline-sequence").length'),count);
 }
 await tab.click(".alg-card");
 assert.equal(await tab.run('document.querySelector(".alg-dialog").open'),true);
 await tab.click("[data-alg-close]");
 await tab.click("#nav-notation");
 await tab.run("new Promise(r=>setTimeout(r,100))");
 assert.equal(await tab.run('document.querySelectorAll("[data-turn]").length'),36);
 assert.equal(await tab.run('document.querySelectorAll(".turn-card .turn-diagram").length'),36);
 assert.equal(await tab.run('document.title'),"CQ CFOP Training");
 await tab.click('[data-turn="R"][data-suffix="prime"]');
 assert.equal(await tab.run('document.querySelector(".alg-dialog").open'),true);
 assert.match(await tab.text(".turn-description h3"),/Right column down/);
 await tab.click('[data-turn-suffix="2"]');
 assert.match(await tab.text(".alg-dialog-head h2"),/^R2/);
 assert.match(await tab.text(".turn-description h3"),/twice/);
 await tab.click("[data-alg-close]");
});
