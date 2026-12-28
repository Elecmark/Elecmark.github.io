(()=>{
'use strict'
const $=id=>document.getElementById(id)
const esc=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))
const two=n=>String(n).padStart(2,'0')
const photos=b=>b.chapters.flatMap(c=>c.photos)
const indexOf=data=>new Map(data.books.flatMap(photos).map(p=>[p.id,p]))
const byBook=key=>folio.books.find(b=>b.key===key)
let folio=window.OUCfolio, catalog=indexOf(folio),active='',items=[],index=0
const viewer=$('viewer'), stage=$('stage'), fresh=new Set()
let loading=false,delayed=null,manual=false,notifyKey='',actionTimer
const page=()=>{const [book,chapter]=location.hash.slice(1).split('/');return [(byBook(book)||folio.books[0]).key,chapter]}
function summary(){
  let clips=0
  for(const p of catalog.values())clips+=+p.video
  $('numbers').textContent=(catalog.size-clips)+' 张 · '+clips+' 段'
  $('sync').classList.remove('bad')
  $('sync').setAttribute('aria-label','自动更新已开启，点击检查影集更新')
}
const compactNames={axis:'中轴',east:'东区',coast:'海滨',motion:'动态',archive:'存档',scooter:'小蓝车',
  atrium:'中庭',bridge:'连桥',forum:'天窗',library:'图书馆',portal:'立面'}
function navTitle(item){
  const full=esc(item.title),short=compactNames[item.key]
  return short?'<span class="wide">'+full+'</span><span class="compact">'+short+'</span>':full
}
function shelf(){
  $('shelf').innerHTML=folio.books.map(b=>'<a href="#'+b.key+'" aria-label="'+esc(b.title)+'，'+photos(b).length+' 件" class="'+b.key+(photos(b).some(p=>fresh.has(p.id))?' fresh':'')+'"'+(b.key===active?' aria-current="page"':'')+'>'+navTitle(b)+'<small>'+two(photos(b).length)+'</small></a>').join('')
  const nav=$('shelf'),chosen=nav.querySelector('[aria-current]')
  if(chosen){
    const a=nav.getBoundingClientRect(),r=chosen.getBoundingClientRect()
    if(r.left<a.left||r.right>a.right)nav.scrollLeft+=r.left-a.left-(a.width-r.width)/2
  }
  summary()
}
function image(p,priority=false){
  return '<button class="image" type="button" data-view="'+p.id+'" aria-label="全幅查看'+esc(p.title)+'"><img '+(priority?'loading="eager" fetchpriority="high"':'loading="lazy"')+' decoding="async" width="'+p.w+'" height="'+p.h+'" alt="'+esc(p.title)+'" src="'+esc(p.thumb)+'"></button>'
}
// Small wayfinding drawings follow the forms visitors see in each section.
const marks={
  atrium:'M4 5v22M36 5v22M4 17l11 5M36 17l-11 5M20 2C9 12 10 24 20 30 30 24 31 12 20 2Zm0 0v28m-7-17 7-4 7 4m-14 5 7-4 7 4m-13 5 6-4 6 4m-10 4 4-3 4 3',
  bridge:'M2 26h36M4 26V6h6v20M30 26V6h6v20M4 15l32-6M4 23l32-6M4 20l32-6M14 13v5m4-6v5m4-6v5m4-6v5M1 6h11m16 0h11',
  forum:'M2 7 20 2l18 5v18H2ZM2 7h36M2 25l9-18 9 18 9-18 9 18M2 7l9 18 9-18 9 18 9-18M2 16h36M5 29h30',
  library:'M20 10Q14 5 5 6v18q8-1 15 4 7-5 15-4V6q-9-1-15 4Zm0 0v18M2 10v17q10-1 16 3h4q6-4 16-3V10M9 12l7 2m-7 3 7 2m15-7-7 2m7 3-7 2',
  portal:'M1 27h38M3 27V5h34v22M6 21V6m3 15V6m22 15V6m3 15V6M3 21h9V9h16v12h9M15 27V12h10v15M18 27V15h4v12M6 24h6m16 0h6M8 30h24'
}
const drawing=(path,cls='')=>'<svg class="'+cls+'" viewBox="0 0 40 32" focusable="false" aria-hidden="true"><path d="'+path+'"/></svg>'
function chapterLink(b,c,i){
  const label=marks[c.key]?drawing(marks[c.key],'landmark'):'<span class="num">'+two(i+1)+'</span>'
  return '<a href="#'+b.key+'/'+c.key+'" aria-label="'+esc(c.title)+'">'+label+navTitle(c)+'</a>'
}
function title(b){
  if(b.key!=='hub')return '<section class="intro"><div><div class="leads">'+esc(b.en)+'</div><h1>'+esc(b.title)+'</h1></div><p>'+esc(b.desc)+'</p></section>'
  const pair=['h-hull','h-high'].map(k=>catalog.get(k)).filter(Boolean)
  const clauses=b.desc.split('，').map((v,i,a)=>'<span>'+esc(v)+(i===a.length-1?'':'，')+'</span>').join('')
  return '<section class="plate"><div class="lead"><div class="leads">Learning complex</div><h1>学习综合体</h1><h2>创想之舟</h2><p>'+clauses+'</p><div class="actions"><a href="#hub/atrium">走进中庭<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17m-7-7 7 7 7-7"/></svg></a>'+
    (catalog.has('ma-02_Lantern')?'<button type="button" data-view="ma-02_Lantern"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.5"/><path d="M13 10.5 22 16 13 21.5Z"/></svg>天窗延时</button>':'')+
    '</div><div class="gate" aria-hidden="true"></div></div><div class="diptych">'+pair.map((p,i)=>'<figure data-plate="'+p.id+'">'+image(p,true)+'<figcaption><span class="num">'+two(i+1)+'</span>'+(i?'回廊俯瞰':'大厅仰望')+'</figcaption></figure>').join('')+'</div></section>'
}
function figure(p){
  const src=esc(p.src)
  let body=p.video?'<video poster="'+esc(p.thumb)+'" data-clip="'+p.id+'" preload="none" playsinline controls muted loop width="1920" aria-label="'+esc(p.title)+'" src="'+src+'"></video>':image(p)
  const tag=p.video?'播放原片':Math.max(p.w,p.h)+' px'
  return '<figure style="--ratio:'+(p.w/p.h).toFixed(4)+'" data-plate="'+p.id+'">'+body+'<figcaption><div class="figline"><strong>'+esc(p.title)+'</strong><a href="'+src+'" target="_blank" rel="noopener" aria-label="'+esc(p.title)+'，打开原文件"><span class="version">'+esc(p.version)+'　·　</span>'+tag+' ↗</a></div><p>'+esc(p.desc)+'</p></figcaption></figure>'
}
function columns(c){
  const rest=c.photos.filter(p=>!['h-hull','h-high'].includes(p.id)),groups=[]
  if(rest.length%2)groups.push(rest.splice(0,1))
  while(rest.length)groups.push(rest.splice(0,2))
  return groups.map(g=>'<div class="row">'+g.map(figure).join('')+'</div>').join('')
}
function render(b){
  active=b.key;items=photos(b)
  document.title=b.title+' · 山海之间 | 海大西海岸影集'
  shelf()
  $('cover').innerHTML=title(b)
  $('back').href='#'+b.key
  $('chapters').innerHTML=b.chapters.length<2?'':'<span class="label">本册目录</span>'+b.chapters.map((c,i)=>chapterLink(b,c,i)).join('')
  $('chapters').scrollLeft=0
  $('pictures').innerHTML=b.chapters.map((c,i)=>'<section class="series" id="c-'+c.key+'"><div class="chapter"><span class="roman">'+two(i+1)+'</span><div class="details"><div><h2>'+esc(c.title)+'</h2><small>'+esc(c.en)+'</small></div><p>'+esc(c.desc)+'</p></div></div>'+columns(c)+'</section>').join('')
}
function jump(force=false){
  const [key,where]=page()
  if(viewer.open)viewer.close()
  if(force||active!==key)render(byBook(key))
  const el=where?$('c-'+where):$('top')
  if(!where||!el)window.scrollTo(0,0)
  else el.scrollIntoView({block:'start'})
}
function onClick(e){
  const a=e.target.closest('a[href^="#"]')
  if(a?.classList.contains('skip')){e.preventDefault();$('pictures').focus({preventScroll:true});$('pictures').scrollIntoView();return}
  if(a&&a.hash===location.hash){e.preventDefault();jump();return}
  const btn=e.target.closest('[data-view]')
  if(!btn)return
  const k=items.findIndex(p=>p.id===btn.dataset.view)
  if(k<0)return
  for(const v of document.querySelectorAll('video'))if(!v.paused)v.pause()
  index=k;viewer.showModal();show(0)
}
function show(direction){
  index=(index+direction+items.length)%items.length
  const p=items[index]
  stage.className=''
  stage.replaceChildren()
  $('progress').textContent=two(index+1)+' / '+two(items.length)
  $('technical').textContent=p.video?'1080p · 24 fps':p.w+' × '+p.h
  $('workTitle').textContent=p.title
  $('workDesc').textContent=p.desc
  $('original').href=p.src
  $('original').textContent=p.video?'打开原片 ↗':'打开原图 ↗'
  $('scale').hidden=p.video
  $('scale').textContent='1 : 1'
  if(p.video){
    const v=document.createElement('video')
    v.poster=p.thumb;v.muted=true;v.controls=true;v.playsInline=true;v.loop=true;v.src=p.src
    stage.append(v);v.play().catch(()=>{})
  }else{
    const img=new Image()
    img.alt=p.title;img.draggable=false;img.src=p.thumb
    stage.append(img)
    const original=new Image()
    original.onload=()=>{if(img.isConnected)img.src=p.src}
    original.onerror=()=>{if(img.isConnected)$('technical').textContent='仅预览'}
    original.src=p.src
  }
  stage.scrollTo(0,0)
}
function zoom(e){
  const img=stage.querySelector('img')
  if(!img)return
  const box=stage.getBoundingClientRect(),z=stage.classList.toggle('magnify')
  $('scale').textContent=z?'适应':'1 : 1'
  if(!z){stage.scrollTo(0,0);return}
  let x=box.width/2,y=box.height/2
  if(e&&e.target===img){x=e.clientX-box.left;y=e.clientY-box.top}
  const s=Math.min(box.width/img.naturalWidth,box.height/img.naturalHeight)
  stage.scrollTo(img.naturalWidth/2+(x-box.width/2)/s-x,img.naturalHeight/2+(y-box.height/2)/s-y)
}
let origin=null
stage.addEventListener('pointerdown',e=>{
  if(e.target.tagName!=='IMG')return
  origin={id:e.pointerId,x:e.clientX,y:e.clientY,l:stage.scrollLeft,t:stage.scrollTop}
  stage.setPointerCapture(e.pointerId)
})
stage.addEventListener('pointermove',e=>{
  if(!origin||origin.id!==e.pointerId||!stage.classList.contains('magnify'))return
  stage.classList.add('holding')
  stage.scrollTo(origin.l+origin.x-e.clientX,origin.t+origin.y-e.clientY)
})
stage.addEventListener('pointerup',e=>{
  if(!origin||origin.id!==e.pointerId)return
  const d=e.clientX-origin.x,h=e.clientY-origin.y
  stage.classList.remove('holding');origin=null
  if(Math.abs(d)<6&&Math.abs(h)<6)zoom({target:stage.querySelector('img'),clientX:e.clientX,clientY:e.clientY})
  else if(!stage.classList.contains('magnify')&&Math.abs(d)>54&&Math.abs(d)>1.3*Math.abs(h))show(d>0?-1:1)
})
stage.addEventListener('pointercancel',()=>{origin=null;stage.classList.remove('holding')})
$('scale').onclick=zoom
$('prev').onclick=()=>show(-1)
$('next').onclick=()=>show(1)
$('close').onclick=()=>viewer.close()
viewer.addEventListener('close',()=>{stage.replaceChildren();if(delayed)merge(delayed)})
document.addEventListener('keydown',e=>{
  if(!viewer.open||e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='VIDEO')return
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();show(e.key==='ArrowRight'?1:-1)}
  if(e.key==='0'||e.key==='1')zoom()
})
document.addEventListener('click',onClick)
document.addEventListener('play',e=>{if(e.target.tagName==='VIDEO')for(const v of document.querySelectorAll('video'))if(v!==e.target&&!v.paused)v.pause()},true)
document.addEventListener('error',e=>{
  if(e.target.tagName!=='IMG')return
  const btn=e.target.closest('[data-view]')
  if(!btn)return
  const p=catalog.get(btn.dataset.view)
  if(p&&!e.target.dataset.retry){e.target.dataset.retry=1;e.target.src=p.src;return}
  btn.classList.add('badfile');btn.disabled=true;btn.textContent='图像文件暂不可用'
},true)
function message(label,key=''){
  clearTimeout(actionTimer)
  notifyKey=key;$('notice').textContent=label;$('notice').hidden=false
  if(!key)actionTimer=setTimeout(()=>{$('notice').hidden=true},3200)
}
$('notice').onclick=()=>{
  $('notice').hidden=true
  if(!notifyKey)return
  const b=folio.books.find(b=>photos(b).some(p=>p.id===notifyKey))
  if(!b)return
  if(active!==b.key){history.pushState(null,'','#'+b.key);render(b)}
  const el=document.querySelector('[data-plate="'+notifyKey+'"]')
  el?.scrollIntoView({block:'center'})
  if(el?.animate&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
    el.animate([{opacity:.55},{opacity:1}],{duration:550})
  fresh.delete(notifyKey);shelf()
}
function merge(data){
  if(!data||!Array.isArray(data.books)||!data.books.length)return
  if(data.rev===folio.rev){if(manual)message('已是最新影集');manual=false;return}
  if(viewer.open){delayed=data;return}
  delayed=null
  const next=indexOf(data),newKeys=[...next.keys()].filter(k=>!catalog.has(k)).sort((a,b)=>next.get(b).when-next.get(a).when)
  const previous=JSON.stringify(byBook(active))
  folio=data;catalog=next
  for(const k of newKeys)fresh.add(k)
  const b=byBook(active)||folio.books[0]
  if(previous===JSON.stringify(b))shelf()
  else{
    const anchor=[...document.querySelectorAll('[data-plate]')].find(x=>x.getBoundingClientRect().bottom>76)
    const offset=anchor?.getBoundingClientRect().top
    const playing=[...document.querySelectorAll('video[data-clip]')].find(v=>!v.paused)
    const key=playing?.dataset.clip,t=playing?.currentTime||0
    render(b)
    if(anchor&&window.scrollY>70){
      const elem=document.querySelector('[data-plate="'+anchor.dataset.plate+'"]')
      if(elem)window.scrollBy(0,elem.getBoundingClientRect().top-offset)
    }
    if(key){const v=document.querySelector('[data-clip="'+key+'"]');if(v){v.currentTime=t;v.play().catch(()=>{})}}
  }
  if(newKeys.length)message('新增 '+newKeys.length+' 件　·　'+catalog.get(newKeys[0]).title+'　↗',newKeys[0])
  else if(manual)message('影集已更新')
  manual=false
}
function update(pressed=false){
  if(loading||document.hidden||window.OUCpreview)return
  loading=true;manual=pressed
  const el=document.createElement('script')
  el.src='gallery_data.js?v='+Date.now()
  const done=()=>{loading=false;el.remove();$('sync').removeAttribute('aria-busy')}
  if(pressed)$('sync').setAttribute('aria-busy','true')
  el.onload=()=>{done();summary();merge(window.OUCfolio)}
  el.onerror=()=>{done();$('sync').classList.add('bad');$('sync').setAttribute('aria-label','更新目录暂不可用，点击重试');$('numbers').textContent='本地副本';if(manual)message('更新目录暂不可用，保留本次内容');manual=false}
  document.head.append(el)
}
$('sync').onclick=()=>update(true)
window.addEventListener('hashchange',()=>jump())
window.addEventListener('focus',()=>update())
document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()})
setInterval(()=>update(),45000)
jump(true)
if(!window.OUCpreview)update()
})()
