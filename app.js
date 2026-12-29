'use strict';
const $ = id => document.getElementById(id);
const paths = {
  heart:'M20.8 4.8a5.6 5.6 0 0 0-7.9 0l-.9.9-.9-.9a5.6 5.6 0 0 0-7.9 7.9l8.8 8.5 8.8-8.5a5.6 5.6 0 0 0 0-7.9Z',
  gear:'M10 2h4l.7 2.6 2 .9 2.5-1.2 2.2 3.4-2 2.1.1 2.3 2.2 1.9-1.8 3.6-2.8-.7-1.9 1.5-.4 3H9.2l-.4-3-1.9-1.5-2.8.7L2.3 14l2.2-1.9.1-2.3-2-2.1 2.2-3.4 2.5 1.2 2-.9ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  pin:'M6 3h12v18l-6-4-6 4Z', play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',
  down:'M6 9l6 6 6-6', left:'M20 12H4m7 7-7-7 7-7', close:'M5 5l14 14M19 5 5 19',
  full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  cc:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM10 10a2.6 3 0 1 0 0 4m8-4a2.6 3 0 1 0 0 4',
  share:'M8 11l8-5M8 13l8 5M8 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0M22 5a3 3 0 1 0-6 0 3 3 0 1 0 6 0M22 19a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  check:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  rewind:'M4 2v6h6M4 8a9.6 9.6 0 1 1-1 8',
  forward:'M20 2v6h-6m6 0a9.6 9.6 0 1 0 1 8'
};
function icon(name) {
  const ten = ['rewind','forward'].includes(name);
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/>${ten?'<text x="12" y="17" text-anchor="middle" fill="currentColor" stroke="none" font-size="10" font-family="Arial" font-weight="bold">10</text>':''}</svg>`;
}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));

const video = $('film');
const films = chapters.flatMap(ch=>ch.films.filter(f=>!f.pending).map(f=>({...f,ch})));
const find = stem=>films.find(f=>f.stem===stem);
const release = document.querySelector('meta[name="version"]').content;
const media = (f,ext)=>'media/'+f.stem+'.'+ext+'?v='+release;
const split = ['13A_Account','13B_Movement','13C_Evidence'];
const legacyStem = '13_Evidence';
const key = 'comp323.films.v2';
const cuts = Object.fromEntries(films.map(f=>[f.stem,f.cut || release]));
const state = { cuts, times:{}, watched:[], favorites:[], speed:1, auto:false, cc:false };
const validRate = rate=>Number.isFinite(rate) && rate>=0.0625 && rate<=16;
let current, favorites=false, startAt=0, timer, stored=true, migrating=false;
try {
  const savedV2=localStorage.getItem(key);
  const raw=savedV2 ?? localStorage.getItem('comp323.films.v1');
  migrating=savedV2===null && raw!==null;
  const saved=JSON.parse(raw) || {};
  for(const field of ['watched','favorites']){
    if(!Array.isArray(saved[field])) continue;
    const stems=saved[field].flatMap(stem=>field==='favorites' && stem===legacyStem ? split : [stem]);
    state[field]=[...new Set(stems.filter(find))];
  }
  for(const f of films){
    // Only these V1 films retain the original timeline after a 54-frame lead-in.
    const prior=saved.times?.[f.stem];
    if(!Number.isFinite(prior) || prior<=0) continue;
    const sameTimeline=['01_Triad','03_Envelope','04_Factors','06_Malware','07_Availability','08_Detection'];
    if(migrating ? !sameTimeline.includes(f.stem) : saved.cuts?.[f.stem]!==cuts[f.stem]) continue;
    const time=prior+(migrating?1.8:0);
    if(time<f.seconds-.5) state.times[f.stem]=time;
  }
  if(find(saved.last) && state.times[saved.last]) state.last=saved.last;
  if(validRate(saved.speed)) state.speed=saved.speed;
  state.auto=saved.auto===true;
  state.cc=saved.cc===true;
} catch { stored=false; }
function save(){
  try { localStorage.setItem(key, JSON.stringify(state)); }
  catch { stored=false; }
  if(!stored) $('storage').textContent='التخزين المحلي غير متاح. ستبقى التغييرات لهذه الجلسة فقط.';
}
function notify(message){
  $('notice').textContent=message;
  clearTimeout(timer);
  timer=setTimeout(()=>$('notice').textContent='',2800);
}
const clock = s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const liked = f=>state.favorites.includes(f.stem);
const seen = f=>state.watched.includes(f.stem);
const list = ()=>favorites?films.filter(liked):films;
const next = ()=>list()[list().indexOf(current)+1];
function toggle(key,flag){
  state[key]=state[key].filter(x=>x!==current.stem);
  if(flag) state[key].push(current.stem);
  save();
}
function clearPosition(){
  delete state.times[current.stem];
  if(state.last===current.stem) delete state.last;
}
// Catalog durations are rounded. Only the loaded video can confirm the final second.
const resumable = time=>time>0 && video.duration-time>=1;
function remember(){
  if(!current || !video.currentSrc || !video.duration || video.ended || video.error || !$('start').hidden || video.readyState<1) return;
  if(resumable(video.currentTime)){
    state.times[current.stem]=video.currentTime;
    state.last=current.stem;
  } else {
    if(!(current.stem in state.times) && state.last!==current.stem) return;
    clearPosition();
  }
  save();
}
function showProgress(){
  const count=films.filter(seen).length;
  const countText=count+' من '+films.length;
  if($('count').textContent!==countText) $('count').textContent=countText;
  const progress=document.querySelector('progress');
  progress.max=films.length;
  progress.value=count;
  document.querySelectorAll('.row').forEach(row=>{
    const film=find(row.dataset.stem);
    row.querySelector('.track').style.width=Math.min(100,(state.times[film.stem]||0)*100/film.seconds)+'%';
  });
}
function render(){
  $('saved').setAttribute('aria-pressed',favorites);
  const empty=!list().length;
  $('empty').hidden=!empty;
  $('layout').hidden=empty;
  $('chapters').querySelectorAll('button').forEach((button,i)=>{
    button.setAttribute('aria-pressed',!favorites && current.ch===chapters[i]);
  });
  if(empty) return;
  const ch=current.ch;
  const queue=list().filter(f=>favorites||f.ch===ch);
  $('label').textContent=favorites?'أفلامك المحفوظة':'الفصل '+ch.name;
  $('topic').textContent=favorites?'المفضلة':ch.topic;
  $('total').textContent=clock(queue.reduce((s,f)=>s+f.seconds,0));
  $('queue').replaceChildren(...queue.map(f=>{
    const row=document.createElement('button');
    row.className='row';
    row.classList.toggle('seen',seen(f));
    row.dataset.stem=f.stem;
    row.setAttribute('aria-current',f===current);
    row.innerHTML=`<span class="thumb"><img alt="" src="${media(f,'jpg')}"><span dir="ltr">${clock(f.seconds)}</span><b class="track"></b></span>
    <span class="line">${f.title}<small>${f===current?'الفيلم الحالي':seen(f)?'تمت المشاهدة':state.times[f.stem]?'تابع من '+clock(state.times[f.stem]):favorites?'الفصل '+f.ch.name:''}</small></span>
    ${seen(f)?icon('check'):liked(f)?icon('heart'):''}`;
    row.onclick=()=>{ if(current===f) {toPlayer();play();} else openFilm(f,true); };
    return row;
  }));
  const pending=ch.films.filter(f=>f.pending);
  $('soon').hidden=favorites||!pending.length;
  $('soon').querySelector('summary').textContent='قريبًا في هذا الفصل ('+pending.length+')';
  $('soon').querySelector('ul').replaceChildren(...pending.map(f=>{
    const item=document.createElement('li'); item.textContent=f.title; return item;
  }));
  const later=chapters[chapters.indexOf(ch)+1];
  $('later').hidden=favorites||!later;
  if(later){
    $('later').querySelector('small').textContent='بعده · الفصل '+later.name;
    $('later').querySelector('strong').textContent=later.topic;
    $('later').onclick=()=>chapter(later);
  }
  $('title').textContent=current.title;
  $('question').textContent=current.question;
  $('heart').setAttribute('aria-pressed',liked(current));
  $('heart').title=liked(current)?'إزالة من المفضلة':'أضف إلى المفضلة';
  $('done').setAttribute('aria-pressed',seen(current));
  $('done').querySelector('span').textContent=seen(current)?'تمت المشاهدة':'شاهدته';
  $('next').hidden=!next();
  showProgress();
}
function toPlayer(){
  if($('stage').getBoundingClientRect().top<0) $('stage').scrollIntoView({block:'start'});
  $('start').hidden ? video.focus({preventScroll:true}) : $('start').focus({preventScroll:true});
}
function openFilm(f,autoplay=false,position,write=true){
  remember();
  video.pause();
  current=f;
  startAt=position ?? state.times[f.stem] ?? 0;
  $('start').hidden=false;
  $('start').querySelector('span').textContent='';
  $('start').setAttribute('aria-label','تشغيل '+f.title);
  $('length').hidden=false;
  $('length').textContent=clock(f.seconds);
  $('retry').hidden=true;
  $('cc').hidden=true;
  syncCaptions();
  $('soon').open=false;
  video.controls=false;
  video.replaceChildren();
  video.poster=media(f,'jpg');
  video.setAttribute('aria-label',f.title);
  video.src=media(f,'mp4');
  if(f.captions!==false){
    const track=document.createElement('track');
    track.kind='captions'; track.label='العربية'; track.srclang='ar';
    track.src=media(f,'vtt');
    track.oncuechange=renderCaptions;
    track.onload=()=>{
      if(!track.isConnected) return;
      $('cc').hidden=false;
      syncCaptions();
    };
    video.append(track);
  }
  video.defaultPlaybackRate=state.speed;
  video.load();
  if(video.textTracks.length) video.textTracks[0].mode='hidden';
  document.title=f.title+' · أمن وسرية الحاسب';
  if(write) history.replaceState(null,'','#'+f.stem);
  render();
  if(autoplay) {toPlayer();play();}
}
function chapter(ch){
  favorites=false;
  const first=films.find(f=>f.ch===ch);
  if(current.ch===ch) render(); else openFilm(first);
  toPlayer();
}
function play(){
  if(video.error) return;
  video.controls=true;
  $('start').hidden=$('length').hidden=true;
  video.focus({preventScroll:true});
  video.play().catch(error=>{
    if(error.name==='NotAllowedError') notify('اضغط تشغيل لبدء الفيلم');
  });
}
function seek(seconds){
  if(!Number.isFinite(video.duration)) return;
  video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+seconds));
  if(!$('start').hidden){
    $('start').hidden=$('length').hidden=true;
    video.controls=true;
  }
}
video.onloadedmetadata=()=>{
  if(video.playbackRate!==state.speed) video.playbackRate=state.speed;
  if(!startAt) return;
  if(resumable(startAt)){
    video.currentTime=startAt;
    $('start').querySelector('span').textContent='متابعة من '+clock(startAt);
    $('start').setAttribute('aria-label','متابعة '+current.title+' من '+clock(startAt));
  } else {
    startAt=0;
    clearPosition();
    save();
    showProgress();
  }
};
video.onerror=()=>{
  $('cc').hidden=true;
  syncCaptions();
  $('retry').hidden=false;
  $('start').hidden=$('length').hidden=true;
  video.controls=false;
};
video.onplay=()=>{
  $('start').hidden=$('length').hidden=true;
  video.controls=true;
};
video.onpause=remember;
video.onseeked=()=>{remember();showProgress();renderCaptions();};
video.ontimeupdate=()=>{
  if(!video.paused && (Math.abs((state.times[current.stem]||0)-video.currentTime)>1 ||
      (state.times[current.stem] && !resumable(video.currentTime)))){
    remember();showProgress();
  }
};
video.onended=()=>{
  clearPosition();
  toggle('watched',true);
  render();
  if(state.auto && next()) openFilm(next(),true);
};
window.addEventListener('pagehide',remember);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) remember(); });
$('chapters').replaceChildren(...chapters.map(ch=>{
  const button=document.createElement('button');
  button.textContent=ch.name;
  button.onclick=()=>chapter(ch);
  return button;
}));
$('start').onclick=play;
$('retry').onclick=()=>openFilm(current,true);
$('jump').onclick=()=>{ favorites=false; const f=films.find(f=>f.cue!=null); openFilm(f,true,f.cue); };
$('rewind').onclick=()=>seek(-10);
$('forward').onclick=()=>seek(10);
$('next').onclick=()=>openFilm(next(),true);
$('done').onclick=()=>{
  toggle('watched',!seen(current));
  render();
};
$('heart').onclick=()=>{
  toggle('favorites',!liked(current));
  notify(liked(current)?'أُضيف إلى المفضلة':'أُزيل من المفضلة');
  if(favorites && list().length) openFilm(list()[0]);
  else if(favorites) {video.pause();render();}
  else render();
};
$('saved').onclick=()=>{
  favorites=!favorites;
  if(!list().length) video.pause();
  if(list().length && !list().includes(current)) openFilm(list()[0]);
  else render();
};
$('back').onclick=()=>$('saved').click();
function syncSpeed(rate){
  if(!validRate(rate)) return;
  const select=$('speed');
  const value=rate+'×';
  if(![...select.options].some(option=>option.value===value)){
    // Native controls can offer speeds outside the site's presets.
    const option=document.createElement('option');
    option.value=option.textContent=value;
    select.append(option);
  }
  select.value=value;
  if(state.speed===rate) return;
  state.speed=rate;
  save();
}
syncSpeed(state.speed);
video.onratechange=()=>{
  if(video.readyState>=1) syncSpeed(video.playbackRate);
};
$('speed').onchange=()=>{
  video.playbackRate=parseFloat($('speed').value);
  syncSpeed(video.playbackRate);
};
$('auto').setAttribute('aria-checked',state.auto);
$('auto').onclick=()=>{ state.auto=!state.auto; $('auto').setAttribute('aria-checked',state.auto); save(); };
let webkitFullscreen=false, captionText='';
const nativeCaptions=()=>document.fullscreenElement===video ||
  document.webkitFullscreenElement===video || webkitFullscreen;
function renderCaptions(){
  const strip=$('captions'), track=video.textTracks[0];
  strip.hidden=!state.cc || $('cc').hidden || !track || nativeCaptions();
  const text=strip.hidden?'':Array.from(track.activeCues || [],cue=>cue.text).join('\n');
  if(text===captionText) return;
  captionText=text;
  strip.replaceChildren(...text.split(/\r?\n/).filter(Boolean).map(line=>{
    const span=document.createElement('span');
    span.dir='auto';
    span.lang=/^[^\p{L}]*[a-z]/iu.test(line)?'en':'ar';
    span.textContent=line;
    return span;
  }));
}
function syncCaptions(){
  const track=video.textTracks[0];
  const enabled=state.cc && !$('cc').hidden;
  $('cc').setAttribute('aria-pressed',enabled);
  if(track && !$('cc').hidden){
    // Hidden keeps cue timing active without painting over the inline video.
    const mode=enabled && nativeCaptions()?'showing':'hidden';
    if(track.mode!==mode) track.mode=mode;
  }
  renderCaptions();
}
function setCaptions(enabled){
  if(state.cc!==enabled){state.cc=enabled;save();}
  syncCaptions();
}
video.textTracks.onchange=()=>{
  const track=video.textTracks[0];
  if($('cc').hidden || !track) return;
  // Inline 'hidden' is our own rendering mode, independent of the CC preference.
  if(track.mode==='showing') setCaptions(true);
  else if(track.mode==='disabled' || nativeCaptions()) setCaptions(false);
};
$('cc').onclick=()=>{if(!$('cc').hidden) setCaptions(!state.cc);};
document.addEventListener('fullscreenchange',syncCaptions);
document.addEventListener('webkitfullscreenchange',syncCaptions);
video.addEventListener('webkitbeginfullscreen',()=>{webkitFullscreen=true;syncCaptions();});
video.addEventListener('webkitendfullscreen',()=>{webkitFullscreen=false;syncCaptions();});
$('full').onclick=async()=>{
  try {
    if(document.fullscreenElement) return await document.exitFullscreen();
    if(!video.controls) play();
    if(video.requestFullscreen) await video.requestFullscreen();
    else video.webkitEnterFullscreen();
  } catch {notify('استخدم زر ملء الشاشة في مشغّل الفيديو');}
};
$('share').onclick=async()=>{
  const url=new URL(location.href);
  url.search=''; url.hash=current.stem;
  try {
    if(navigator.share) await navigator.share({title:current.title,url:url.href});
    else {await navigator.clipboard.writeText(url.href); notify('نُسخ رابط الفيلم');}
  } catch(e) {
    if(e.name==='AbortError') return;
    const input=$('link').querySelector('input');
    input.value=url.href; $('link').showModal(); input.select();
  }
};
$('settings').onclick=()=>{ video.pause(); $('cancel').click(); $('options').showModal(); };
$('reset').onclick=()=>{ $('confirm').hidden=false; $('reset').hidden=true; $('cancel').focus(); };
$('cancel').onclick=()=>{ $('confirm').hidden=true; $('reset').hidden=false; };
$('erase').onclick=()=>{
  video.pause();
  $('start').hidden=false;
  delete state.last; state.times={}; state.watched=[]; save();
  openFilm(current,false,0);
  $('options').close();
  notify('مُسح تقدّم المشاهدة');
};
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||$('layout').hidden||document.querySelector('dialog[open]')||e.target.matches('select,input')) return;
  if(e.code==='Space' && e.target.closest('button')) return;
  const actions={KeyK:()=>video.paused?play():video.pause(),KeyM:()=>video.muted=!video.muted,
    ArrowRight:()=>seek(10),ArrowLeft:()=>seek(-10),KeyC:()=>$('cc').click(),KeyF:()=>$('full').click()};
  actions.Space=actions.KeyK;
  if(Object.hasOwn(actions,e.code)){e.preventDefault();actions[e.code]();}
});
function linkedFilm(){
  const stem=location.hash.slice(1);
  if(stem!==legacyStem) return find(stem);
  history.replaceState(null,'','#'+split[0]);
  return find(split[0]);
}
window.onhashchange=()=>{
  const f=linkedFilm();
  if(f){favorites=false;openFilm(f);}
};
if(!stored || migrating) save();
openFilm(linkedFilm()||find(state.last)||films[0],false,undefined,false);
