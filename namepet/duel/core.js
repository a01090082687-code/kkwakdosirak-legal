// 펫 그리기와 대결 규칙. 화면(index.html)과 시험(node)이 같이 쓴다.
const INK='#4a2f27';
const TYPES=['말랑','딱딱','뾰족'];
const BEATS={말랑:'딱딱',딱딱:'뾰족',뾰족:'말랑'};
const KINDS={hit:'한 방',multi:'톡톡',guard:'막기',heal:'회복',dot:'계속',stun:'멍',charge:'모으기',drain:'뺏기',weak:'약화'};
const ATTACK=['hit','multi','charge','drain'];
const EYES=['dot','sparkle','sleepy','angry','smug','dizzy','sad','wide','shades'];
const MOUTHS=['smile','open','cat','flat','fang','wobble','o','tongue'];

const MOVES=['dash','roll','giant','throw','rain','drop','spray','wave','orbit','hide'];
const SOUNDS=['soft','paper','water','metal','wood','glass','zap','fire','slime','voice','air','food','stone'];
const IDLES=['bounce','sway','shiver','float','strut'];
const num=(v,lo,hi,d)=>{v=Number(v);return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):d};
const color=(v,d)=>/^#[0-9a-f]{6}$/i.test(v)?v:d;
const text=(v,n,d='')=>{v=String(v??'').replace(/[<>&"]/g,'').replace(/\s+/g,' ').trim();return [...v].slice(0,n).join('')||d};
const pick=(v,list)=>list.includes(v)?v:list[0];

// AI가 보낸 그림에서 허락한 태그와 속성만 새로 써서 돌려준다. 나머지는 버린다.
const TAGS={path:1,circle:1,ellipse:1,rect:1,polygon:1,g:1};
const NUMS={cx:1,cy:1,r:1,rx:1,ry:1,x:1,y:1,width:1,height:1,opacity:1};
function cleanSvg(src){
  let out='',depth=0,count=0;
  for(const m of String(src??'').slice(0,9000).matchAll(/<(\/?)([a-z]+)((?:\s+[\w-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/gi)){
    const tag=m[2].toLowerCase();
    if(!TAGS[tag])continue;
    if(m[1]){if(tag==='g'&&depth){out+='</g>';depth--}continue}
    if(++count>60)break;
    let at='';
    for(const a of m[3].matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)){
      const k=a[1].toLowerCase(),v=(a[2]??a[3]).trim();
      const ok=NUMS[k]?/^-?\d*\.?\d+$/.test(v):
        k==='d'?/^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]+$/.test(v):
        k==='points'?/^[\d\s,.+-]+$/.test(v):
        k==='fill'?/^(#[0-9a-f]{3,8}|none|white|black)$/i.test(v):
        k==='transform'?/^((rotate|translate|scale)\([\d\s,.+-]+\)\s*)+$/.test(v):
        k==='class'?/^[ol]$/.test(v):false;
      if(ok)at+=` ${k}="${v}"`;
    }
    if(tag==='g'){out+=`<g${at}>`;depth++;if(m[4]){out+='</g>';depth--}}
    else out+=`<${tag}${at}/>`;
  }
  return out+'</g>'.repeat(depth);
}

// 특기: AI는 조건과 효과를 하나씩 고르고 이름과 설명만 쓴다. 세기는 여기서 정한다.
const WHEN={night:'밤',day:'낮',weekend:'주말',low:'체력 절반 아래',high:'체력 넉넉할 때',early:'싸움 처음',late:'싸움 길어지면',hurt:'맞은 직후',always:'언제나'};
const EFFECT={power:'공격 세짐',tough:'덜 아픔',quick:'더 자주 움직임',regen:'조금씩 회복',dodge:'가끔 피함',thorns:'되돌려 줌',lucky:'가끔 크게 터짐',cling:'한 번 버팀'};
const TRAIT_OF={말랑:['말랑한 몸','맞은 직후 덜 아프다','hurt','tough'],딱딱:['단단한 몸','체력이 넉넉할 때 덜 아프다','high','tough'],뾰족:['뾰족한 몸','때린 쪽도 따끔하다','always','thorns']};
const traitOf=(t,type)=>WHEN[t?.w]&&EFFECT[t?.e]?{n:text(t.n,10,'특기'),d:text(t.d,36),w:t.w,e:t.e}:(([n,d,w,e])=>({n,d,w,e}))(TRAIT_OF[type]);
// 기술의 연출. AI가 빠뜨리거나 옛 펫이면 기술 종류에 맞는 것으로 채운다.
const STAR='<path class="o" d="M30 6L37 22L54 24L41 36L45 53L30 44L15 53L19 36L6 24L23 22Z" fill="#ffd257"/>';
const DEFAULT_MOVE={hit:'dash',multi:'spray',guard:'orbit',heal:'orbit',dot:'spray',stun:'wave',charge:'giant',drain:'throw',weak:'rain'};
function stageOf(s){
  const m=MOVES.includes(s?.m)?s.m:DEFAULT_MOVE[s?.k]||'dash';
  return {m,s:pick(s?.s,SOUNDS),fx:text(s?.fx,6),p:['dash','roll','giant','hide'].includes(m)?'':cleanSvg(s?.p)||STAR};
}
function fixStats(s){
  const k=['hp','atk','def','spd'],v=k.map(n=>num(s?.[n],5,65,25)),sum=v.reduce((a,b)=>a+b);
  // 5는 바닥으로 두고 나머지 80을 비율대로 나눠, 누구든 총점이 100이 되게 한다.
  const rest=v.map(n=>n-5),rs=sum-20||1,r=rest.map(n=>sum===20?20:Math.floor(n/rs*80));
  r[r.indexOf(Math.max(...r))]+=80-r.reduce((a,b)=>a+b);
  return Object.fromEntries(k.map((n,i)=>[n,r[i]+5]));
}
function makePet(raw,name){
  if(!raw||raw.ok===false)return null;
  const f=raw.face||{},pt=(a,d)=>Array.isArray(a)?a.slice(0,2).filter(Array.isArray).map(p=>[num(p[0],5,195,100),num(p[1],20,178,170)]):d;
  const sk=(Array.isArray(raw.skills)?raw.skills:[]).slice(0,3).map(s=>({n:text(s?.n,10,'몸통 박치기'),k:KINDS[s?.k]?s.k:'hit',t:text(s?.t,32),...stageOf(s)}));
  while(sk.length<3)sk.push({n:'몸통 박치기',k:'hit',t:'냅다 들이받았다!',...stageOf({})});
  if(!sk.some(s=>ATTACK.includes(s.k)))sk[0].k='hit';
  const body=cleanSvg(raw.body);
  if(!body)return null;
  return tune({name:text(name||raw.name,12,'이름없음'),title:text(raw.title,16),bio:text(raw.bio,60),cry:text(raw.cry,10,'...'),win:text(raw.win,30,'이겼다!'),lose:text(raw.lose,30,'졌다...'),
    type:pick(raw.type,TYPES),stats:fixStats(raw.stats),trait:traitOf(raw.trait,pick(raw.type,TYPES)),skills:sk,aura:color(raw.aura,'#ffe9b8'),limb:color(raw.limb,'#e8c08a'),idle:pick(raw.idle,IDLES),
    face:{x:num(f.x,40,160,100),y:num(f.y,40,160,110),s:num(f.s,.7,1.4,1),eyes:pick(f.eyes,EYES),mouth:pick(f.mouth,MOUTHS),cheek:color(f.cheek,'#ff9d8a')},
    hands:pt(raw.hands,[]),feet:pt(raw.feet,[]),back:cleanSvg(raw.back),body,front:cleanSvg(raw.front)});
}

function eye(kind,side){
  const x=side*22,k=INK,sh=`<circle cx="${x-3}" cy="-4" r="3" fill="#fff"/><circle cx="${x+3}" cy="3" r="1.6" fill="#fff"/>`;
  const line=d=>`<path d="${d}" fill="none" stroke="${k}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch(kind){
    case 'sparkle':return `<ellipse cx="${x}" cy="0" rx="10.5" ry="12" fill="${k}"/><circle cx="${x-3.5}" cy="-4.5" r="4.4" fill="#fff"/><circle cx="${x+4}" cy="4.5" r="2.6" fill="#fff"/>`;
    case 'sleepy':return line(`M${x-9} 0Q${x} 7 ${x+9} 0`);
    case 'angry':return `<ellipse cx="${x}" cy="1" rx="8" ry="9" fill="${k}"/>${sh}`+line(`M${x-side*11} -8L${x+side*10} -15`);
    case 'smug':return `<path d="M${x-9} -2H${x+9}Q${x+8} 9 ${x} 9Q${x-8} 9 ${x-9} -2Z" fill="${k}"/><circle cx="${x+side*-3}" cy="2" r="2.4" fill="#fff"/>`+line(`M${x-10} -3H${x+10}`);
    case 'dizzy':return line(`M${x-7} -7L${x+7} 7M${x+7} -7L${x-7} 7`);
    case 'sad':return `<ellipse cx="${x}" cy="1" rx="8.5" ry="10" fill="${k}"/><circle cx="${x-3}" cy="-3" r="3.4" fill="#fff"/><ellipse cx="${x}" cy="7" rx="5" ry="2.6" fill="#bfe6ff"/>`+line(`M${x-side*9} -16L${x+side*9} -11`);
    case 'wide':return `<circle cx="${x}" cy="0" r="12" fill="#fff" stroke="${k}" stroke-width="4"/><circle cx="${x}" cy="0" r="4.5" fill="${k}"/>`;
    case 'happy':return line(`M${x-9} 3Q${x} -9 ${x+9} 3`);
    case 'shut':return line(side<0?`M${x-8} -7L${x+7} 0L${x-8} 7`:`M${x+8} -7L${x-7} 0L${x+8} 7`);
    case 'shades':return `<path d="M${x-15} -8H${x+15}Q${x+15} 10 ${x} 10Q${x-15} 10 ${x-15} -8Z" fill="#2b2430"/><path d="M${x-9} -4L${x-3} -4L${x-8} 4Z" fill="#fff" opacity=".55"/>`+(side<0?line('M-9 -7H9'):'');
    default:return `<ellipse cx="${x}" cy="0" rx="8" ry="9.5" fill="${k}"/>${sh}`;
  }
}
function mouth(kind){
  const L=d=>`<path d="${d}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch(kind){
    case 'open':return `<path d="M-11 12Q0 15 11 12Q10 28 0 28Q-10 28 -11 12Z" fill="#8a2f36" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M-5 24Q0 19 5 24Q3 26 0 26Q-3 26 -5 24Z" fill="#ff8f93"/>`;
    case 'cat':return L('M-10 14Q-9 20 -4 20Q0 20 0 14Q0 20 4 20Q9 20 10 14');
    case 'flat':return L('M-7 17H7');
    case 'fang':return L('M-10 14Q0 21 10 14')+`<path d="M4 18L7 25L10 16Z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
    case 'wobble':return L('M-10 19Q-6 13 -2 18T5 18T10 16');
    case 'o':return `<ellipse cx="0" cy="18" rx="5" ry="6" fill="#8a2f36" stroke="${INK}" stroke-width="3.5"/>`;
    case 'tongue':return `<path d="M-4 17V24Q-4 29 1 29Q6 29 6 24V16Z" fill="#ff8f93" stroke="${INK}" stroke-width="3"/>`+L('M-10 14Q0 21 10 14');
    default:return L('M-9 14Q0 22 9 14');
  }
}
const MOOD={happy:['happy','open'],hurt:['shut','wobble'],ko:['dizzy','wobble'],mad:['angry','fang'],sleep:['sleepy','flat'],joy:['sparkle','open']};
function petSvg(p,mood){
  const f=p.face,[ey,mo]=MOOD[mood]||[f.eyes,f.mouth];
  const nub=(q,rx,ry,c)=>`<ellipse class="${c}" cx="${q[0]}" cy="${q[1]}" rx="${rx}" ry="${ry}" fill="${p.limb}" stroke="${INK}" stroke-width="4.5"/>`;
  return `<svg class="pet i-${p.idle}" viewBox="0 0 200 200" role="img" aria-label="${p.name}"><ellipse class="shadow" cx="100" cy="181" rx="56" ry="8" fill="#000" opacity=".13"/><g class="all"><g class="bk">${p.back}</g>${p.feet.map((q,i)=>nub(q,14,9,'ft f'+i)).join('')}<g class="bd">${p.body}</g>${p.hands.map((q,i)=>nub(q,9,11,'hd h'+i)).join('')}<g class="face" transform="translate(${f.x} ${f.y}) scale(${f.s})"><ellipse cx="-36" cy="13" rx="8" ry="5.5" fill="${f.cheek}" opacity=".75"/><ellipse cx="36" cy="13" rx="8" ry="5.5" fill="${f.cheek}" opacity=".75"/><g class="eyes">${eye(ey,-1)}${eye(ey,1)}</g>${mouth(mo)}</g><g class="fr">${p.front}</g></g></svg>`;
}

// 씨앗으로 정해지는 난수: 같은 두 펫과 같은 씨앗이면 대결이 똑같이 흘러간다(공유, 다시 보기용).
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const maxHp=p=>Math.round((120+p.stats.hp*3)*(p.bal||1));
// 대결의 약속은 셋뿐이다. 1) 몸: 말랑 > 딱딱 > 뾰족 > 말랑  2) 막기 > 한 방과 모은 공격, 톡톡 > 막기, 멍 > 모으기  3) 한 번에 체력의 CAP 넘게는 못 깎는다.
// 유리한 몸은 가끔(VITAL) 급소를 찌른다. 늘 조금 센 것보다 눈에 띄고, 불리한 쪽도 이길 길이 남는다.
const VITAL=.34,CAP=.36,CHEER=1.3;
// 한 줄씩 이어지는 대결. ctl.cheer가 켜지면 상대가 모은 공격을 하려 할 때는 내 펫이 막고, 아니면 다음 공격이 세진다.
function* rounds(A,B,seed,ctl={}){
  const R=rng(seed),mk=p=>({p,max:maxHp(p),hp:maxHp(p),atk:p.stats.atk,def:p.stats.def,spd:p.stats.spd,guard:0,dot:0,dotp:0,stun:0,charge:null,weak:0,last:-1,gauge:0,turns:0,hurt:0,shown:0,clung:0});
  const s=[mk(A),mk(B)];let cheered=false;
  const ev=(who,o)=>({who,hp:[s[0].hp,s[1].hp],cheer:cheered,...o});
  const T=(u,e)=>{const t=u.p.trait;if(t.e!==e)return false;const h=ctl.hour??12,q=u.hp/u.max;
    return {night:h>=18||h<6,day:h>=6&&h<18,weekend:!!ctl.weekend,low:q<=.5,high:q>=.7,early:u.turns<=3,late:u.turns>=6,hurt:u.hurt>0,always:true}[t.w]};
  // 조건이 까다로울수록 효과가 크다
  const F=u=>({always:.6,high:.85,early:1.1,late:1.1,low:1.1,hurt:1,night:.9,day:.9,weekend:1.2}[u.p.trait.w]);
  let miss=0,crit=0,thorn=0,held=0;
  const edge=(a,b)=>BEATS[a.p.type]===b.p.type?1:0;let vital=0;
  let broke='';
  // way: 막기에 걸리는 방식. heavy(한 방, 모은 공격)는 거의 막히고 multi(톡톡)는 막기를 깬다
  const dmg=(a,b,pow,way)=>{let d=dmg.rush*(a.p.bal||1)**.6*pow*(22+a.atk*.72)/(1+b.def/50)*(edge(a,b)&&R()<VITAL?(vital=1,1.55):1)*(.88+R()*.24);if(a.weak>0)d*=.72;if(a===s[0]&&ctl.cheer&&!(b.charge&&ctl.cheer==='block')){d*=CHEER;ctl.cheer=false;cheered=true}if(T(a,'power'))d*=1+.4*F(a);if(T(b,'tough'))d*=1-.3*F(b);if(T(a,'lucky')&&R()<.28*F(a)){d*=1.8;crit=1}if(T(b,'dodge')&&R()<.3*F(b)){miss=1;return 0}if(b.guard>0){if(way==='multi'){b.guard=0;d*=1.5;broke='막기를 깼다!'}else{d*=way==='heavy'?.25:.5;b.guard--;if(way==='heavy')broke='딱 막았다!'}}return Math.max(1,Math.round(d))};
  const hit=(b,d)=>{
    if(d<=0)return 0;
    d=Math.min(d,b.room);b.room-=d;if(d<=0)return 0;
    if(d>=b.hp&&b.p.trait.e==='cling'&&!b.clung&&T(b,'cling')){b.clung=1;held=1;b.hp=1;return d}
    b.hp=Math.max(0,b.hp-d);b.hurt=1;return d};
  for(let n=0;n<60&&s[0].hp>0&&s[1].hp>0;n++){
    const rush=1.25+Math.max(0,n-8)*.2; // 길어지면 둘 다 세져서 30초 안쪽에 끝난다
    dmg.rush=rush;
    // 빠른 쪽이 더 자주 움직인다.
    while(s[0].gauge<100&&s[1].gauge<100)for(const u of s)u.gauge+=9+u.spd*(T(u,'quick')?.1:.085)+(T(u,'quick')?5*F(u):0)+R()*1.5;
    const i=s[0].gauge>=s[1].gauge?0:1,a=s[i],b=s[1-i];a.gauge-=100;cheered=false;miss=crit=thorn=held=0;vital=0;broke='';a.turns++;for(const u of s)u.room=Math.round(u.max*CAP);
    if(T(a,'regen')&&a.hp<a.max)a.hp=Math.min(a.max,a.hp+Math.round(a.max*.05*F(a)));
    for(const u of [a,b])if(!u.shown&&(u===a||['tough','dodge','thorns'].includes(u.p.trait.e))&&u.p.trait.e!=='cling'&&T(u,u.p.trait.e)){u.shown=1;yield ev(s.indexOf(u),{ev:'trait',n:u.p.trait.n,t:u.p.trait.d})}
    if(a.dot>0){a.dot--;const d=hit(a,a.dotp);yield ev(i,{ev:'tick',d});if(a.hp<=0)break}
    if(a.stun>0){a.stun--;yield ev(i,{ev:'dazed'});continue}
    if(a.charge){const c=a.charge;a.charge=null;if(i===1&&ctl.cheer){   // 모으는 것을 보고 응원했으면 이때 막는다
      ctl.cheer=false;cheered=true;b.guard=1}const d=hit(b,dmg(a,b,2.6,'heavy'));a.hurt=0;if(d&&T(b,'thorns')){thorn=Math.max(1,Math.round(d*.3*F(b)));a.hp=Math.max(1,a.hp-thorn)}yield ev(i,{ev:'skill',k:'burst',n:c.n,t:c.t,sk:c,d,vital,miss,crit,thorn,held,broke});continue}
    const w=a.p.skills.map((k,j)=>{let v=j===a.last?.35:1;if(k.k==='heal')v*=a.hp<a.max*.45?2:a.hp<a.max*.8?.8:0;if(k.k==='guard'&&a.guard)v=0;if(k.k==='dot'&&b.dot)v=0;if(k.k==='stun'&&(b.stun||b.stunned))v=0;if(k.k==='weak'&&b.weak)v=0;
      // 카운터를 쓸 수 있으면 더 자주 고른다
      if(k.k==='multi'&&b.guard||k.k==='stun'&&b.charge||k.k==='guard'&&b.charge)v*=3;if(k.k==='hit'&&b.guard)v*=.5;return v});
    w.push(.45);
    let r=R()*w.reduce((x,y)=>x+y),j=0;while((r-=w[j])>0&&j<w.length-1)j++;
    const k=a.p.skills[j]||{n:'몸통 박치기',k:'basic',t:a.p.cry+'!',m:'dash',s:'soft',fx:'',p:''};a.last=j;b.stunned=0;
    let d=0,h=0;
    switch(k.k){
      case 'hit':d=hit(b,dmg(a,b,1.35,'heavy'));break;
      case 'multi':{const c=2+Math.floor(R()*3);for(let q=0;q<c;q++)d+=hit(b,dmg(a,b,.46,'multi'));break}
      case 'guard':a.guard=2;d=hit(b,dmg(a,b,.7));break;
      case 'heal':h=Math.round(Math.min(a.max-a.hp,a.max*.13));a.hp+=h;break;
      case 'dot':b.dot=3;b.dotp=Math.max(3,Math.round(dmg(a,b,.36)));miss=0;d=hit(b,dmg(a,b,.5));break;
      case 'stun':d=hit(b,dmg(a,b,.2));b.stun=1;b.stunned=1;if(b.charge){b.charge=null;b.stun=0;broke='모으던 힘이 흩어졌다!'}break;
      case 'charge':a.charge=k;break;
      case 'drain':d=hit(b,dmg(a,b,.95));h=Math.min(a.max-a.hp,Math.round(d*.5));a.hp+=h;break;
      case 'weak':b.weak=3;d=hit(b,dmg(a,b,.75));break;
      default:d=hit(b,dmg(a,b,.85));
    }
    if(a.weak>0)a.weak--;
    a.hurt=0;
    if(d&&T(b,'thorns')){thorn=Math.max(1,Math.round(d*.3*F(b)));a.hp=Math.max(1,a.hp-thorn)}
    yield ev(i,{ev:'skill',k:k.k,n:k.n,t:k.t,sk:k,d,h,vital,miss,crit,thorn,held,broke});
  }
  const win=s[0].hp/s[0].max>=s[1].hp/s[1].max?0:1;
  return win;
}
function battle(A,B,seed,ctl){
  const g=rounds(A,B,seed,ctl),log=[];let n;
  while(!(n=g.next()).done)log.push(n.value);
  return {log,win:n.value,max:[maxHp(A),maxHp(B)]};
}
// 싸우기 전에 보여 줄 한 줄 예상. 왼쪽이 유리하면 1, 불리하면 -1
const WHY={말랑:'말랑은 딱딱을 폭 감싸요',딱딱:'딱딱은 뾰족을 부러뜨려요',뾰족:'뾰족은 말랑을 콕 찔러요'};
function outlook(a,b){
  const has=(p,...k)=>p.skills.find(s=>k.includes(s.k)),tip=(x,y)=>has(x,'multi')&&has(y,'guard')?`${x.name}의 ‘${has(x,'multi').n}’ 앞에서는 막기가 깨져요.`:has(x,'stun')&&has(y,'charge')?`${x.name}의 ‘${has(x,'stun').n}’에 모으던 힘이 흩어져요.`:has(x,'guard')&&has(y,'hit','charge')?`${x.name}의 ‘${has(x,'guard').n}’에 큰 공격이 막혀요.`:'';
  const side=BEATS[a.type]===b.type?1:BEATS[b.type]===a.type?-1:0;
  return {side,why:side?WHY[(side>0?a:b).type]+'.':'몸은 서로 비슷해요.',tip:side<0?tip(a,b)||tip(b,a):tip(b,a)||tip(a,b)};
}
const WHEN_SAY={night:'밤이 되면',day:'낮에는',weekend:'주말에는',low:'체력이 절반 아래면',high:'체력이 넉넉하면',early:'싸움 처음 세 번은',late:'싸움이 길어지면',hurt:'방금 맞았으면',always:'언제나'};
const EFFECT_SAY={power:'공격이 세져요',tough:'덜 아파요',quick:'더 자주 움직여요',regen:'조금씩 회복해요',dodge:'가끔 공격을 피해요',thorns:'때린 쪽도 아파요',lucky:'가끔 크게 터져요',cling:'쓰러질 공격을 한 번 버텨요'};
const traitSay=t=>`${WHEN_SAY[t.w]} ${EFFECT_SAY[t.e]}`;
// AI가 어떤 기술과 능력을 골라도 공평하게: 표준 상대 셋과 미리 겨뤄 보고 체력을 살짝 맞춘다.
const REFS=TYPES.map((type,i)=>({type,cry:'',stats:[{hp:30,atk:25,def:25,spd:20},{hp:40,atk:18,def:30,spd:12},{hp:20,atk:38,def:14,spd:28}][i],trait:{w:'low',e:'power',n:'',d:''},skills:[['hit','guard','heal'],['multi','stun','heal'],['charge','dot','drain']][i].map(k=>({n:'',k,t:''}))}));
function tune(p){
  p.bal=1;
  for(let step=0;step<7;step++){
    let w=0,g=0;
    for(const q of REFS)for(let s=0;s<30;s++){const c={hour:s%2?22:12,weekend:s%4===0};w+=battle(p,q,s*7919+step,c).win===0;w+=battle(q,p,s*104729+step,c).win===1;g+=2}
    p.bal=Math.min(1.7,Math.max(.35,p.bal*(1-(w/g-.5)*.5)));
  }
  p.bal=Math.round(p.bal*100)/100;
  return p;
}
if(typeof module!=='undefined')module.exports={outlook,traitSay,WHEN,EFFECT,makePet,petSvg,battle,cleanSvg,fixStats,INK,TYPES,KINDS};
