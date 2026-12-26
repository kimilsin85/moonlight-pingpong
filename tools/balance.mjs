// 난이도 측정용 자동 플레이어. 100판씩 돌려 승수를 비교한다.
// 사용: node tools/balance.mjs '[{"balance":{"continues":0}}]'   (여러 설정을 배열에 넣으면 차례로 비교)
// 바꿀 수 있는 묶음: balance, boss, surge, body. 값은 data/*.json 위에 덮어쓴다.
import { readFileSync } from 'node:fs';import { Game } from '../js/core/game.js';import { rollDice,takeDice,canAgain,rollAgain } from '../js/core/dice.js';import { bossOf } from '../js/core/boss.js';
const j=f=>JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));const cfg0=Object.fromEntries(['balance','waves','abilities','synergies','evolutions','dice','boss','story','weapons','traits','moon','chapters'].map(f=>[f,j(f)]));
const SG={n:0};const V=640;
function goal(g){let b=null,bt=1e9;for(const v of g.balls)if(v.s==='fly'&&!v.small&&v.vy>0&&v.y<g.y){const t=(g.y-v.y)/(v.vy*V);if(t<bt){let x=v.x+v.vx*V*t;while(x<0||x>364)x=x<0?-x:728-x;if(Math.abs(x-g.x)<330*t+20){bt=t;b=x}}}for(const v of g.gems){const t=Math.max(.05,(470-v.y)/120)+.12;if(t<bt&&Math.abs(v.x-g.x)<330*t){bt=t;b=v.x}}return b}
// 1초 안에 토끼 높이에 오는 탄을 피해 가장 안전한 x를 고른다
function dodge(g,want,skill,r){const s=g.shots.filter(v=>!v.back&&v.vy>0).map(v=>({t:(g.y-v.y)/(v.vy*(v.v||g.boss.shotSpeed)),x:v.x+v.vx*(g.y-v.y)/v.vy})).filter(v=>v.t>-.1&&v.t<.9);if(!s.length||r()>skill)return want;let best=g.x,bs=-1e9;for(let x=26;x<=338;x+=12){const m=Math.min(...s.map(v=>Math.abs(v.x-x)));const q=Math.min(m,48)*3-Math.abs(x-(want??g.x))*.15;if(q>bs){bs=q;best=x}}return best}
function auto(g,i,r){if(i%12)return;const w=dodge(g,goal(g),.92,r);if(w!==null)g.moveTo(w+(r()-.5)*24)}
function manual(g,i,r){if(i%6===0){const w=dodge(g,goal(g),.92,r);g.want=w===null?g.x:w+(r()-.5)*24}const near=g.balls.some(v=>v.s==='fly'&&!v.small&&v.vy>0&&Math.hypot(v.x-g.x,v.y-g.y)<70&&v.y<g.y)||g.shots.some(v=>!v.back&&Math.hypot(v.x-g.x,v.y-g.y)<55);
 if(near&&g.lastS!==i&&!(g.until>i)&&r()<.12){g.until=i+8}const dx=g.want-g.x,sx=Math.abs(dx)<4?0:Math.sign(dx)*Math.min(1,Math.abs(dx)/20);g.setStick(sx*(g.until>i?.4:1),g.until>i?-.9:(g.y<g.home-6?.3:0));
 if(i%8===0){g.manual=false;const a=g.aimAngle();g.manual=true;g.setHand(a+(r()-.5)*.08)}}
const sets=JSON.parse(process.argv[2]||'[{}]');
for(const o of sets){const cfg={...cfg0,balance:{...cfg0.balance,...(o.balance||{})},boss:{...cfg0.boss,...(o.boss||{})},chapters:{...cfg0.chapters,list:cfg0.chapters.list.map((v,i)=>({...v,...(o.chapters?.[i]||{}),boss:{...v.boss,...(o.chapters?.[i]?.boss||{})}}))},moon:{...cfg0.moon,surge:{...cfg0.moon.surge,...(o.surge||{})},body:{...cfg0.moon.body,...(o.body||{})}}};console.log(JSON.stringify(o));
for(const [n,f,man] of [['수동',manual,1],['자동',auto,0]]){const N=o.n||100,A=[],ALL=[[],[],[]];for(let s=1;s<=N;s++){const g=new Game(cfg,s*3);g.setManual(!!man);let q=s*7919;const r=()=>(q=(q*16807)%2147483647)/2147483647;const C=ALL;let bt=0,sm=0,hp0=0;for(let i=0;g.phase!=='over'&&i<60*1200;i++){
if(g.phase==='card'){const L=g.cards.list;let c=L.findIndex(v=>v.type==='evolve');if(c<0)c=Math.max(0,L.findIndex(v=>v.note));g.pick(c)}
if(g.phase==='dice'){rollDice(g);if(canAgain(g))rollAgain(g);takeDice(g)}
if(g.phase==='down')g.revive();if(g.phase==='clear'){C[g.chapter].push([g.time2,bt,g.level,g.evolved.length,g.continues]);bt=0;g.nextChapter()}if(g.phase==='finale')g.lastShot();f(g,i,r);if(g.charge>=(g.__k||8)&&i%20===0){const mm=g.manual;g.manual=false;g.surge(g.aimAngle());g.manual=mm;SG.n++}g.step(1/60);if(bossOf(g)){if(!bt)hp0=g.hp;bt+=1/60}for(const e of g.takeEvents())if(e.type==='smash')sm++}
const b=bossOf(g);A.push({t:g.time,w:g.wave,won:g.won,bt,left:g.won?0:b?b.hp/b.max:1,y:b?.y,sm,hp0,ev:g.evolved.length,uq:g.uniq.length})}
const mid=a=>{a=[...a].sort((x,y)=>x-y);return a.length?a[a.length>>1]:0},won=A.filter(a=>a.won),at=k=>A.filter(a=>!a.won&&a.w>=k[0]&&a.w<=k[1]);
console.log(`  ${n}: 1장 통과 ${ALL[0].length}, 2장 통과 ${ALL[1].length}, 승리 ${won.length} / ${N}판`);
ALL.forEach((c,i)=>i<2&&console.log(`    ${i+1}장: 끝난 시각 ${mid(c.map(v=>v[0])).toFixed(0)}초, 보스전 ${mid(c.map(v=>v[1])).toFixed(0)}초, 레벨 ${mid(c.map(v=>v[2]))}, 진화 ${mid(c.map(v=>v[3]))}`));
console.log(`    3장: 보스전 ${mid(won.map(v=>v.bt)).toFixed(0)}초, 진 웨이브 ${JSON.stringify(A.filter(a=>!a.won).reduce((o,a)=>(o[a.w]=(o[a.w]||0)+1,o),{}))}, 보스 남은 체력 ${mid(A.filter(a=>!a.won&&a.left<1).map(a=>a.left*100)).toFixed(0)}%`)}}

console.log('판당 발사',(SG.n/200).toFixed(1));