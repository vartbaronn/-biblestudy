// للتعديل: الألوان والأدوات في أول الملف
const COLORS = ['#ffe14d','#ffb347','#ff6b6b','#ff8ad8','#c99bff','#8fa8ff','#66d9ff','#5ee6c5','#8ee05f','#c8d96f','#c9a27e','#bdbdbd','#d00000','#0047ff','#007a33','#7b2cbf','#000000'];
const TOOLS = [['read','قراءة'],['letter','حرف'],['word','كلمة'],['verse','آية'],['select','تحديد'],['copy','نسخ'],['erase','ممحاة'],['pen','قلم']];
const DRAW = ['pen', ...Object.keys(SHAPES)];
// لإضافة ترجمة: ضع ملفها بجانب التطبيق وأضف سطراً هنا (وفي sw.js)
const translations = [
  {id:'vd',   language:'arb', dir:'rtl', name:'العربية · فان دايك',      file:'vandyck.js', global:'VANDYCK'},
  {id:'web',  language:'eng', dir:'ltr', name:'English · World English', file:'web.js',     global:'BIBLE_WEB'},
  {id:'l12',  language:'deu', dir:'ltr', name:'Deutsch · Luther 1912',   file:'luther.js',  global:'BIBLE_LUTHER'},
  {id:'lsg',  language:'fra', dir:'ltr', name:'Français · Louis Segond', file:'segond.js',  global:'BIBLE_SEGOND'},
];
const current = () => translations.find(t=>t.id===state.tr);
// يُحمّل ملف الترجمة عند اختيارها فقط (يعمل أيضاً عند فتح index.html مباشرة)
const loading={};
function bible(t){
  if(window[t.global]) return Promise.resolve(window[t.global].books);
  return loading[t.id] ||= new Promise((ok,no)=>{
    const sc=document.createElement('script'); sc.src=t.file;
    sc.onload=()=> window[t.global] ? ok(window[t.global].books) : no(new Error(t.file));
    sc.onerror=()=>{ delete loading[t.id]; sc.remove(); no(new Error(t.file)) };
    document.head.append(sc);
  });
}
const missing = () => `لم يُحمّل ملف ${current().file}. تأكد أنه بجانب index.html ثم أعد فتح الصفحة.`;

const $ = id => document.getElementById(id);
const load = (k,d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
const data = load('study', {marks:{}, draws:{}, notes:{}});
const state = load('state', {tr:'', book:'GEN', ch:1, size:24});
let tool='read', mode='bg', color=COLORS[0], books=[], verses=[], lastSel=[];

function save(){
  try { localStorage.setItem('study',JSON.stringify(data)); localStorage.setItem('state',JSON.stringify(state)) }
  catch { alert('مساحة التخزين ممتلئة، احفظ نسخة احتياطية') }
}
const key = () => `${state.tr}|${state.book}|${state.ch}`;
/* ---------- الأزرار ---------- */
function toolbar(){
  $('tools').replaceChildren(...TOOLS.map(([id,label])=>btn(label, tool===id, ()=>{tool=id; toolbar()})));
  const fill = btn('تظليل', mode==='bg', ()=>{mode='bg';toolbar()});
  const ink = btn('تلوين الخط', mode==='fg', ()=>{mode='fg';toolbar()});
  const custom = Object.assign(document.createElement('input'),{type:'color',value:color});
  custom.onchange = ()=>pick(custom.value);
  $('colors').replaceChildren(fill, ink, ...COLORS.map(c=>{
    const b = btn('', c===color, ()=>pick(c)); b.classList.add('dot'); b.style.background=c; b.setAttribute('aria-label',c); return b;
  }), custom);
  document.body.classList.toggle('drawing', DRAW.includes(tool));
  document.body.classList.toggle('marking', ['letter','word','verse','erase','copy'].includes(tool));
  markShape();
  paint(); // التلوين يبقى ظاهراً في كل الأوضاع
}
function btn(label,on,fn){ const b=document.createElement('button'); b.textContent=label; b.className=on?'on':''; b.onclick=fn; return b }
function pick(c){
  color=c;
  if(tool==='select') lastSel.forEach(s=>addMark(s.v,s.s,s.e));
  toolbar();
}

/* ---------- التشكيل: العلامات تُحفظ دائماً على النص المشكّل ---------- */
const HARAKAT=/[\u064B-\u0652\u0670]/;
function setText(el,full){
  const hide=state.tashkeel===false; let text=''; const map=[];
  for(let i=0;i<full.length;i++){
    if(hide && HARAKAT.test(full[i])) continue;
    map.push(i); text+= hide && full[i]==='ٱ' ? 'ا' : full[i];
  }
  map.push(full.length); el.full=full; el.map=map; el.textContent=text;
}
const toShown=(el,i)=>{ const j=el.map.findIndex(x=>x>=i); return j<0?el.map.length-1:j };

/* ---------- التلوين والتظليل (لا يقطع اتصال الحروف العربية) ---------- */
const sheet = document.head.appendChild(document.createElement('style'));
function addMark(v,s,e){
  const el=verses[v]; s=el.map[s]; e=el.map[e];
  const list = data.marks[key()] ||= [];
  list.push({v,s,e,m:mode,c:color}); save(); paint();
}
function paint(){
  if(!window.Highlight || !CSS.highlights) return;
  CSS.highlights.clear(); const groups={};
  for(const [n,m] of (data.marks[key()]||[]).entries()){
    const node = verses[m.v]?.firstChild; if(!node) continue;
    const r = new Range(); r.setStart(node,toShown(verses[m.v],m.s)); r.setEnd(node,toShown(verses[m.v],m.e));
    const g=(groups[m.m+'-'+m.c.slice(1)] ||= {ranges:[]}); g.ranges.push(r); g.last=n;
  }
  let css='';
  for(const [name,{ranges,last}] of Object.entries(groups)){
    const [m,c]=name.split('-');
    css += `::highlight(${name}){${m==='bg'?`background-color:#${c}99`:`color:#${c}`}}`;
    const h=new Highlight(...ranges); h.priority=last; CSS.highlights.set(name,h);
  }
  sheet.textContent=css;
}
// الحرف مع تشكيله تحت الإصبع
function charAt(node,x,y){
  const re=/\P{M}\p{M}*/gu; let m; const r=new Range();
  while((m=re.exec(node.data))){
    r.setStart(node,m.index); r.setEnd(node,m.index+m[0].length);
    for(const b of r.getClientRects())
      if(x>=b.left && x<=b.right && y>=b.top && y<=b.bottom) return [m.index,m.index+m[0].length];
  }
}
$('text').addEventListener('click', ev=>{
  if(!['letter','word','verse','erase','copy'].includes(tool)) return;
  const el = ev.target.closest('.vtext'); if(!el) return;
  const v = el.dataset.v, node = el.firstChild;
  if(tool==='copy') return copyVerse(el);
  if(tool==='verse') return addMark(v,0,node.length);
  const hit = charAt(node,ev.clientX,ev.clientY); if(!hit) return;
  let [s,e]=hit;
  if(tool==='letter') return addMark(v,s,e);
  if(tool==='erase'){
    data.marks[key()] = (data.marks[key()]||[]).filter(m=>!(m.v===v && m.s<el.map[e] && m.e>el.map[s]));
    save(); return paint();
  }
  while(s>0 && !/\s/.test(node.data[s-1])) s--;
  while(e<node.length && !/\s/.test(node.data[e])) e++;
  addMark(v,s,e);
});
document.addEventListener('selectionchange', ()=>{
  if(tool!=='select') return;
  const sel=getSelection(); if(!sel.rangeCount || sel.isCollapsed) return;
  const range=sel.getRangeAt(0);
  lastSel = [...document.querySelectorAll('.vtext')].filter(el=>range.intersectsNode(el)).map(el=>{
    const n=el.firstChild;
    return {v:el.dataset.v, s:range.startContainer===n?range.startOffset:0, e:range.endContainer===n?range.endOffset:n.length};
  });
});

/* ---------- النسخ واللصق ---------- */
let clip='';
function toast(t){
  const d=Object.assign(document.createElement('div'),{className:'toast',textContent:t}); d.setAttribute('role','status');
  document.body.append(d); setTimeout(()=>d.remove(),2500);
}
function copyVerse(el){
  const book=books.find(b=>b.id===state.book).name;
  clip=`${el.textContent} (${book} ${state.ch}: ${el.dataset.v})`;
  const ok=()=>toast('نُسخت الآية');
  const fallback=()=>toast('نُسخت داخل التطبيق: الصقها في صفحة الملاحظات');
  navigator.clipboard ? navigator.clipboard.writeText(clip).then(ok,fallback) : fallback();
}

/* ---------- الرسم فوق النص (مربوط بالآية) ---------- */
const svg=$('draw'); let cur=null;
const box = v => { const el=verses[v]; if(!el) return; const p=el.parentElement;
  return {x:p.offsetLeft, y:p.offsetTop, w:p.offsetWidth, h:el.offsetTop+el.offsetHeight-p.offsetTop} };
function shape(d){
  const b=box(d.v); if(!b) return;
  const pts=d.p.map(([x,y])=>[b.x+x*b.w, b.y+y*b.h]);
  const [x1,y1]=pts[0], [x2,y2]=pts[pts.length-1];
  let path;
  if(d.t==='pen') path='M'+pts.map(p=>p.join(' ')).join(' L')+(pts.length<2?' h.1':'');
  if(SHAPES[d.t]) path=shapePath(SHAPES[d.t][1],x1,y1,x2,y2);
  const el=document.createElementNS('http://www.w3.org/2000/svg','path');
  for(const [k,v] of Object.entries({d:path,stroke:d.c,fill:'none','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'})) el.setAttribute(k,v);
  svg.append(el); return el;
}
function redraw(){
  svg.replaceChildren();
  (data.draws[key()]||[]).forEach((d,i)=>shape(d)?.setAttribute('data-i',i));
}
function point(ev,v){ const r=svg.getBoundingClientRect(), b=box(v);
  return [(ev.clientX-r.left-b.x)/b.w, (ev.clientY-r.top-b.y)/b.h] }
svg.onpointerdown = ev=>{
  const y=ev.clientY;
  const dist = el => { const r=el.parentElement.getBoundingClientRect(); return y<r.top?r.top-y:y>r.bottom?y-r.bottom:0 };
  const v = Object.keys(verses).sort((a,b)=>dist(verses[a])-dist(verses[b]))[0];
  if(v===undefined) return;
  ev.preventDefault(); getSelection().removeAllRanges(); // حتى لا يتحدد النص أثناء الرسم
  svg.setPointerCapture(ev.pointerId);
  cur={t:tool,c:color,v,p:[point(ev,v)],el:null};
};
svg.onpointermove = ev=>{
  if(!cur) return;
  const p=point(ev,cur.v);
  if(cur.t==='pen') cur.p.push(p); else cur.p[1]=p;
  cur.el?.remove(); cur.el=shape(cur);
};
svg.onpointerup = svg.onpointercancel = ()=>{
  if(!cur) return;
  const {el,...d}=cur; cur=null;
  if(d.t!=='pen'){ // ضغطة بلا سحب ترسم شكلاً بحجم ثابت
    const b=box(d.v); if(!b) return;
    const [x,y]=d.p[0], e=d.p[1];
    if(!e || (Math.abs(e[0]-x)*b.w<8 && Math.abs(e[1]-y)*b.h<8)) d.p=[[x-22/b.w,y-22/b.h],[x+22/b.w,y+22/b.h]];
  }
  (data.draws[key()] ||= []).push(d); save(); redraw();
};
// الممحاة تمسح الرسومات أيضاً: اضغط على الخط المرسوم
$('page').addEventListener('click', ev=>{
  if(tool!=='erase') return;
  const list=data.draws[key()]||[];
  const r=svg.getBoundingClientRect(), pt=new DOMPoint(ev.clientX-r.left, ev.clientY-r.top);
  const hit=[...svg.children].reverse().find(p=>{ p.setAttribute('stroke-width',20); const h=p.isPointInStroke(pt); p.setAttribute('stroke-width',3); return h });
  if(hit){ list.splice(+hit.dataset.i,1); save(); redraw() }
});

/* ---------- لوحة الأشكال ---------- */
function icon(id){
  const ns='http://www.w3.org/2000/svg', s=document.createElementNS(ns,'svg'), p=document.createElementNS(ns,'path');
  s.setAttribute('viewBox','-8 -8 116 116'); p.setAttribute('d',SHAPES[id][1]); s.append(p); return s;
}
function markShape(){
  const on=!!SHAPES[tool];
  $('openShapes').className=on?'on':'';
  $('openShapes').replaceChildren(...(on?[icon(tool)]:[]), ' أشكال');
  for(const b of $('shapes').children) b.className=b.dataset.id===tool?'on':'';
}
$('shapes').append(...Object.keys(SHAPES).map(id=>{
  const b=btn('',false,()=>{ tool=id; $('shapes').hidden=true; toolbar() });
  b.dataset.id=id; b.title=SHAPES[id][0]; b.setAttribute('aria-label',SHAPES[id][0]); b.append(icon(id)); return b;
}));
$('openShapes').onclick=()=>{ $('shapes').hidden=!$('shapes').hidden };

/* ---------- صفحة ملاحظات قابلة للطي ---------- */
function notePanel(id){
  const n = data.notes[id] ||= {text:'',strokes:[],open:false};
  const div=document.createElement('div'); div.className='note'; div.hidden=!n.open;
  const ta=document.createElement('textarea'); ta.value=n.text; ta.placeholder='اكتب هنا…';
  ta.oninput=()=>{n.text=ta.value;save()};
  const cv=document.createElement('canvas'); cv.width=800; cv.height=520;
  const g=cv.getContext('2d');
  const render=()=>{ g.clearRect(0,0,800,520); g.lineWidth=4; g.lineCap=g.lineJoin='round';
    for(const s of n.strokes){ g.strokeStyle=s.c; g.beginPath(); g.moveTo(...s.p[0]); s.p.forEach(p=>g.lineTo(...p)); g.stroke() } };
  let line=null;
  const at=e=>{ const r=cv.getBoundingClientRect(); return [Math.round((e.clientX-r.left)*800/r.width), Math.round((e.clientY-r.top)*520/r.height)] };
  cv.onpointerdown=e=>{ cv.setPointerCapture(e.pointerId); line={c:color,p:[at(e)]}; n.strokes.push(line); render() };
  cv.onpointermove=e=>{ if(line){ line.p.push(at(e)); render() } };
  cv.onpointerup=cv.onpointercancel=()=>{ line=null; save() };
  const undo=btn('تراجع',false,()=>{n.strokes.pop();save();render()});
  const paste=btn('لصق الآية المنسوخة',false,()=>{
    if(!clip) return toast('اختر أداة «نسخ» ثم اضغط على آية');
    ta.setRangeText(clip,ta.selectionStart,ta.selectionEnd,'end'); ta.oninput();
  });
  div.append(ta,paste,cv,undo); render();
  return div;
}

/* ---------- القراءة الصوتية (أصوات الجهاز نفسه) ---------- */
let reading=0, utterance;
function stopSpeech(){
  reading++; window.speechSynthesis?.cancel();
  document.querySelector('.reading')?.classList.remove('reading');
  $('speak').textContent='🔊 استماع'; $('stopFloat').hidden=true;
}
function speak(){
  if(!window.speechSynthesis) return alert('متصفحك لا يدعم القراءة الصوتية');
  const list=[...document.querySelectorAll('.vtext')]; if(!list.length) return;
  const code={arb:'ar',deu:'de',fra:'fr',eng:'en'}[translations.find(t=>t.id===state.tr)?.language]||'ar';
  const voices=speechSynthesis.getVoices(), voice=voices.find(v=>v.lang.toLowerCase().startsWith(code));
  if(voices.length && !voice) return alert('لا يوجد في جهازك صوت لهذه اللغة. أضفه من إعدادات الجهاز (تحويل النص إلى كلام).');
  stopSpeech(); const me=reading; $('speak').textContent='⏹ إيقاف'; $('stopFloat').hidden=false;
  // يبدأ من أول آية ظاهرة على الشاشة
  let i=Math.max(0,list.findIndex(el=>el.getBoundingClientRect().bottom>80));
  const nextVerse=()=>{
    if(me!==reading) return;
    const el=list[i++]; if(!el) return stopSpeech();
    document.querySelector('.reading')?.classList.remove('reading');
    el.parentElement.classList.add('reading'); el.scrollIntoView({block:'center',behavior:'smooth'});
    utterance=new SpeechSynthesisUtterance(el.full.replace(/ٱ/g,'ا'));
    utterance.lang=voice?.lang||code; if(voice) utterance.voice=voice;
    utterance.rate=+$('rate').value;
    utterance.onend=nextVerse;
    utterance.onerror=()=>{ if(me===reading) stopSpeech() };
    speechSynthesis.speak(utterance);
  };
  nextVerse();
}
$('speak').onclick=()=> $('speak').textContent.startsWith('⏹') ? stopSpeech() : speak();
window.speechSynthesis?.getVoices();
$('stopFloat').onclick=stopSpeech;
$('audio').ontoggle=()=>redraw(); // الأشكال تتحرك مع النص

/* ---------- عرض النص ---------- */
const flat = c => c.map(x=>typeof x==='string'?x:x.text||(x.heading??'')).join(' ').replace(/\s+/g,' ').trim();
let request=0;
async function show(){
  stopSpeech();
  const me=++request, want=key(); save();
  $('msg').textContent='جارٍ التحميل…'; $('text').replaceChildren(); svg.replaceChildren(); verses={}; lastSel=[];
  try{
    const t=current(), all=await bible(t);
    if(me!==request) return;
    $('page').dir=t.dir;
    const content=all.find(b=>b.id===state.book).chapters[state.ch-1].map(x=>typeof x==='string'
      ? {type:'heading',content:[x]} : {type:'verse',number:x[0],content:[x[1]]});
    for(const item of content){
      if(item.type==='heading'){ const h=document.createElement('h3'); h.textContent=flat(item.content); $('text').append(h); continue }
      if(item.type!=='verse') continue;
      const wrap=document.createElement('div'), p=document.createElement('div'); p.className='verse';
      const id=`${state.book}|${state.ch}|${item.number}`;
      const num=btn(item.number+' ✎',false,null); num.className='num'+(data.notes[id]?.text||data.notes[id]?.strokes.length?' has':'');
      const span=document.createElement('span'); span.className='vtext'; span.dataset.v=item.number; setText(span,flat(item.content));
      let panel;
      num.onclick=()=>{
        if(!panel){ panel=notePanel(id); wrap.append(panel); panel.hidden=true }
        panel.hidden=!panel.hidden; data.notes[id].open=!panel.hidden; save(); redraw();
      };
      p.append(num,span); wrap.append(p); $('text').append(wrap); verses[item.number]=span;
      if(data.notes[id]?.open){ panel=notePanel(id); wrap.append(panel) }
    }
    $('msg').textContent = window.Highlight ? '' : 'التلوين يحتاج إلى متصفح محدّث.';
    await document.fonts.ready;
    if(want===key()){ paint(); redraw() }
  }catch(e){ if(me===request) $('msg').textContent=missing() }
}
function options(sel,list,value){ sel.replaceChildren(...list.map(([v,l])=>new Option(l,v))); sel.value=value }
function chapters(){
  const b=books.find(b=>b.id===state.book);
  options($('ch'), Array.from({length:b.numberOfChapters},(_,i)=>[i+1,i+1]), state.ch);
}
async function loadBooks(){
  books=(await bible(current())).map(b=>({id:b.id, name:b.name, numberOfChapters:b.chapters.length}));
  if(!books.some(b=>b.id===state.book)){ state.book=books[0].id; state.ch=1 }
  options($('book'), books.map(b=>[b.id,b.name]), state.book); chapters(); await show();
}
function step(n){
  let i=books.findIndex(b=>b.id===state.book), c=state.ch+n;
  if(c<1){ if(!i) return; c=books[--i].numberOfChapters }
  else if(c>books[i].numberOfChapters){ if(i===books.length-1) return; i++; c=1 }
  state.book=books[i].id; state.ch=c; $('book').value=state.book; chapters(); show(); scrollTo(0,0);
}
$('prev').onclick=()=>step(-1); $('next').onclick=()=>step(1);
$('tr').onchange=e=>{state.tr=e.target.value; loadBooks().catch(fail)};
$('book').onchange=e=>{state.book=e.target.value; state.ch=1; chapters(); show()};
$('ch').onchange=e=>{state.ch=+e.target.value; show()};
function size(n){ state.size=Math.max(16,Math.min(48,state.size+n)); document.documentElement.style.setProperty('--size',state.size+'px'); save(); redraw() }
$('bigger').onclick=()=>size(2); $('smaller').onclick=()=>size(-2);
addEventListener('resize', redraw);
$('export').onclick=()=>{
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  a.download='bible-study-backup.json'; a.click();
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  try{ const d=JSON.parse(await e.target.files[0].text());
    if(!d.marks||!d.draws||!d.notes) throw 0;
    if(!confirm('سيتم استبدال دراستك الحالية. متابعة؟')) return;
    Object.assign(data,d); save(); show();
  }catch{ alert('الملف غير صالح') }
};
function fail(){ $('msg').textContent=missing() }
async function start(){
  toolbar(); size(0); $('msg').textContent='جارٍ التحميل…';
  if(!current()) state.tr='vd';
  options($('tr'), translations.map(t=>[t.id,t.name]), state.tr);
  await loadBooks();
}
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
start().catch(fail);

/* ---------- الإعدادات ---------- */
const dark=()=> state.night ?? matchMedia('(prefers-color-scheme: dark)').matches;
function look(){
  const theme=dark()?'dark':'light'; document.documentElement.dataset.theme=theme;
  const c=state.text?.[theme];
  if(c) $('page').style.setProperty('--text',c); else $('page').style.removeProperty('--text');
  $('page').style.setProperty('--font',state.font||'Amiri,serif');
  $('page').style.setProperty('--weight',state.bold?700:400);
  $('font').value=state.font||'Amiri,serif'; $('bold').checked=!!state.bold;
  $('night').checked=dark(); $('tashkeel').checked=state.tashkeel!==false;
  $('textColor').value=c || (dark()?'#e8e3d6':'#1d1a16');
}
$('openSettings').onclick=()=>$('settings').showModal();
$('night').onchange=e=>{ state.night=e.target.checked; save(); look() };
$('textColor').oninput=e=>{ (state.text ||= {})[dark()?'dark':'light']=e.target.value; save(); look() };
$('textReset').onclick=()=>{ delete state.text?.[dark()?'dark':'light']; save(); look() };
// بعد تغيير الخط تتغير مواضع الكلمات فنعيد رسم الأشكال
const refont=()=>{ save(); look(); document.fonts.ready.then(redraw) };
$('font').onchange=e=>{ state.font=e.target.value; refont() };
$('bold').onchange=e=>{ state.bold=e.target.checked; refont() };
$('tashkeel').onchange=e=>{
  state.tashkeel=e.target.checked; save(); stopSpeech(); lastSel=[];
  for(const el of Object.values(verses)) setText(el,el.full);
  paint(); redraw();
};
look();

/* ---------- البحث في الترجمة المختارة ---------- */
const plain=t=>t.toLowerCase().replace(/[\u064B-\u0652\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const indexes={}; let timer;
async function search(){
  const q=plain($('q').value); $('results').replaceChildren(); $('count').textContent='';
  if(q.length<2) return;
  const t=current(), all=await bible(t);
  if(q!==plain($('q').value) || t!==current()) return;
  $('results').dir=t.dir; $('results').replaceChildren();
  const index = indexes[t.id] ||= all.flatMap(b=>b.chapters.flatMap((c,i)=>c.filter(Array.isArray).map(([n,t])=>({b,ch:i+1,n,t,p:plain(t)}))));
  const found=index.filter(x=>x.p.includes(q));
  $('count').textContent = `${found.length} آية` + (found.length>100?' (تظهر أول 100)':'');
  $('results').append(...found.slice(0,100).map(x=>{
    const el=btn('',false,()=>go(x)), ref=document.createElement('b');
    ref.textContent=`${x.b.name} ${x.ch}: ${x.n}`;
    const text=document.createElement('span'); setText(text,x.t); el.append(ref,text); return el;
  }));
}
async function go(x){
  $('search').close();
  Object.assign(state,{book:x.b.id, ch:x.ch});
  await loadBooks();
  const el=verses[x.n]; if(!el) return;
  el.parentElement.classList.add('reading'); el.scrollIntoView({block:'center'});
}
$('openSearch').onclick=()=>{ $('search').showModal(); $('q').focus() };
$('q').oninput=()=>{ clearTimeout(timer); timer=setTimeout(search,250) };

