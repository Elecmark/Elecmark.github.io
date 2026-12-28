(()=>{
'use strict'
const $=id=>document.getElementById(id)
const esc=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))
const two=n=>String(n).padStart(2,'0')
const photos=b=>b.chapters.flatMap(c=>c.photos)
const indexOf=data=>new Map(data.books.flatMap(photos).map(p=>[p.id,p]))
const byBook=key=>folio.books.find(b=>b.key===key)
const verTag=v=>{
  const parts=String(v||'').split('·').map(s=>s.trim()).filter(Boolean)
  if(parts.length>1&&parts[0]==='早期')return parts[1]
  return parts[0]||''
}
let folio=window.OUCfolio, catalog=indexOf(folio),active='',items=[],allItems=[],index=0,verFilter='all'
const viewer=$('viewer'), stage=$('stage'), strip=$('strip'), fresh=new Set()
let loading=false,delayed=null,manual=false,notifyKey='',actionTimer
const page=()=>{const [book,chapter]=location.hash.slice(1).split('/');return [(byBook(book)||folio.books[0]).key,chapter]}

/* Theme toggle (Light Monograph / Deep Ocean Darkroom) */
function syncThemeUI(){
  const dark=document.documentElement.dataset.theme==='dark'
  const btn=$('themeToggle')
  if(!btn)return
  btn.querySelector('.theme-label').textContent=dark?'海大浅色':'深海暗色'
  btn.setAttribute('aria-label',dark?'切换为海大浅色画册':'切换为深海暗色展厅')
  const meta=document.querySelector('meta[name="theme-color"]')
  if(meta)meta.content=dark?'#091322':'#004098'
}
function toggleTheme(){
  const next=document.documentElement.dataset.theme==='dark'?'light':'dark'
  if(next==='dark')document.documentElement.dataset.theme='dark'
  else delete document.documentElement.dataset.theme
  try{
    if(!localStorage.getItem('REDEFINE-THEME-STATUS'))localStorage.setItem('ouc-folio-theme',next)
  }catch(_){}
  syncThemeUI()
}
window.addEventListener('storage',e=>{
  if(e.key!=='REDEFINE-THEME-STATUS'||!e.newValue)return
  try{
    const st=JSON.parse(e.newValue)
    if(typeof st?.isDark==='boolean'){
      if(st.isDark)document.documentElement.dataset.theme='dark'
      else delete document.documentElement.dataset.theme
      syncThemeUI()
    }
  }catch(_){}
})
$('themeToggle').onclick=toggleTheme
syncThemeUI()

/* Scroll reading progress bar */
function updateProgress(){
  const el=$('readProgress')
  if(!el)return
  const max=document.documentElement.scrollHeight-window.innerHeight
  const pct=max>0?Math.min(100,Math.max(0,(window.scrollY/max)*100)):0
  el.style.width=pct.toFixed(1)+'%'
}
window.addEventListener('scroll',updateProgress,{passive:true})
window.addEventListener('resize',updateProgress,{passive:true})

function summary(){
  let clips=0
  for(const p of catalog.values())clips+=+p.video
  $('numbers').textContent=(catalog.size-clips)+' 张 · '+clips+' 段'
  $('sync').classList.remove('bad')
  $('sync').setAttribute('aria-label','自动更新已开启，点击检查影集更新')
}
const compactNames={
  exterior:'外观',hub:'室内',east:'东区',coast:'海滨',motion:'动态',archive:'存档',scooter:'小蓝车',
  west:'西门',eastface:'东门',eastgate:'校门',atrium:'中庭',bridge:'连桥',forum:'天窗',library:'图书馆'
}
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
/* Bespoke architectural line icons for Exterior & Interior chapters */
const marks={
  west:'M2 27h36M5 27V6h30v21M9 27V10h22v17M13 27V14h14v13M17 27V18h6v9M6 30h28',
  eastface:'M2 27h36M4 27V6h32v21M8 6v15M12 6v15M28 6v15M32 6v15M15 6v15h10V6M4 21h32M8 30h24',
  eastgate:'M2 27h36M3 27V14l4-5h6v18M37 27V14l-4-5h-6v18M14 27v-7h12v7M20 20V5m-5 15V9m10 11V9M20 5l5 2-5 2',
  atrium:'M4 5v22M36 5v22M4 17l11 5M36 17l-11 5M20 2C9 12 10 24 20 30 30 24 31 12 20 2Zm0 0v28m-7-17 7-4 7 4m-14 5 7-4 7 4m-13 5 6-4 6 4m-10 4 4-3 4 3',
  bridge:'M2 26h36M4 26V6h6v20M30 26V6h6v20M4 15l32-6M4 23l32-6M4 20l32-6M14 13v5m4-6v5m4-6v5m4-6v5M1 6h11m16 0h11',
  forum:'M2 7 20 2l18 5v18H2ZM2 7h36M2 25l9-18 9 18 9-18 9 18M2 7l9 18 9-18 9 18 9-18M2 16h36M5 29h30',
  library:'M20 10Q14 5 5 6v18q8-1 15 4 7-5 15-4V6q-9-1-15 4Zm0 0v18M20 10v17q10-1 16 3h4q6-4 16-3V10M9 12l7 2m-7 3 7 2m15-7-7 2m7 3-7 2'
}
const drawing=(path,cls='')=>'<svg class="'+cls+'" viewBox="0 0 40 32" focusable="false" aria-hidden="true"><path d="'+path+'"/></svg>'
function chapterLink(b,c,i){
  const label=marks[c.key]?drawing(marks[c.key],'landmark'):'<span class="num">'+two(i+1)+'</span>'
  return '<a href="#'+b.key+'/'+c.key+'" aria-label="'+esc(c.title)+'">'+label+navTitle(c)+'</a>'
}
const verRank=v=>{
  const m=String(v||'').match(/^R(\d+)([a-z]?)$/i)
  if(m)return 100+parseInt(m[1],10)*10+(m[2]?m[2].toLowerCase().charCodeAt(0)-96:0)
  if(v==='2B')return 30
  if(v==='2A')return 20
  if(v==='样片')return 10
  return 0
}
function bookStats(b){
  const list=photos(b)
  const maxPx=Math.max(...list.map(p=>Math.max(p.w,p.h)),0)
  const resLabel=maxPx>=3600?'4K':(maxPx>=2400?'2.8K':(maxPx>=1900?'1080p':maxPx+'px'))
  const vers=[...new Set(list.map(p=>verTag(p.version)).filter(Boolean))].sort((a,b)=>verRank(b)-verRank(a))
  const latest=vers[0]||'—'
  return [
    {v:two(list.length),l:'本册图幅'},
    {v:resLabel,l:maxPx>=3600?'3840 长边':'最高规格'},
    {v:latest,l:'最新版本'}
  ]
}
const heroConfigs={
  exterior:{
    kicker:'OUC Monograph · 01',
    h1:'学习综合体',
    h2:'东西两门 · 海之门与浩海广场',
    pair:['a-letterbox','a-crest'],
    labels:['西门 · 海之门','东门 · 浩海广场'],
    pano:'a-facade',
    panoLabel:'校园东门 · 东西中轴正面',
    primary:{href:'#exterior/west',text:'浏览东西两门'},
    secondary:{href:'#hub',text:'步入综合体室内 →'},
    portrait:false
  },
  hub:{
    kicker:'OUC Monograph · 02',
    h1:'学习综合体',
    h2:'室内 · 创想之舟与图书馆',
    pair:['i-tall','i-wide'],
    labels:['中庭仰望','大厅与长梯'],
    pano:'j-window',
    panoLabel:'窗前的灵山岛 · 挑空海景阅览区',
    primary:{href:'#hub/atrium',text:'走进中庭'},
    video:'ma-02_Lantern',
    videoText:'天窗延时',
    portrait:false
  }
}
function heroIdsFor(bookKey){
  const cfg=heroConfigs[bookKey]
  if(!cfg)return []
  return cfg.pano?[...cfg.pair,cfg.pano]:cfg.pair
}
function title(b){
  const stats=bookStats(b)
  const statHtml=stats.map(s=>'<div class="b-stat"><strong>'+esc(s.v)+'</strong><span>'+esc(s.l)+'</span></div>').join('')
  const cfg=heroConfigs[b.key]
  if(!cfg){
    return '<section class="b-intro-card"><div><div class="leads">'+esc(b.en)+'</div><h1>'+esc(b.title)+'</h1></div><p>'+esc(b.desc)+'</p><div class="b-intro-stats">'+statHtml+'</div></section>'
  }
  const pair=cfg.pair.map(k=>catalog.get(k)).filter(Boolean)
  const pano=cfg.pano?catalog.get(cfg.pano):null
  const c1=pair[0]?(pair[0].w/pair[0].h).toFixed(4):'1'
  const c2=pair[1]?(pair[1].w/pair[1].h).toFixed(4):'1'
  const clauses=b.desc.split('，').map((v,i,a)=>'<span>'+esc(v)+(i===a.length-1?'':'，')+'</span>').join('')
  let secBtn=''
  if(cfg.secondary){
    secBtn='<a class="btn-sec" href="'+cfg.secondary.href+'">'+esc(cfg.secondary.text)+'</a>'
  }else if(cfg.video&&catalog.has(cfg.video)){
    secBtn='<button class="btn-sec" type="button" data-view="'+cfg.video+'"><svg class="play-icon" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14"/><path d="M13 10.5 22 16 13 21.5Z"/></svg>'+esc(cfg.videoText)+'</button>'
  }
  const tocHtml=b.key==='hub'?'<div class="sheet-toc">'+b.chapters.map((c,i)=>'<a href="#'+b.key+'/'+c.key+'"><span><b>'+two(i+1)+'</b>'+esc(c.title)+'</span><small>'+two(c.photos.length)+' 幅</small></a>').join('')+'</div>':''
  const panoHtml=pano?'<figure class="b-folio-card wide-pano" data-plate="'+pano.id+'" data-ver="'+esc(verTag(pano.version))+'">'+image(pano,true)+'<figcaption><span class="cap-left"><span class="num">03</span>'+esc(cfg.panoLabel||pano.title)+'</span><span class="cap-ver">'+esc(verTag(pano.version))+'</span></figcaption></figure>':''
  return '<section class="plate'+(cfg.portrait?' portrait-pair':'')+'">'+
    '<div class="b-sheet">'+
      '<div class="lead-top">'+
        '<div class="leads">'+esc(cfg.kicker)+'</div>'+
        '<h1>'+esc(cfg.h1)+'</h1>'+
        '<h2>'+esc(cfg.h2)+'</h2>'+
        '<p>'+clauses+'</p>'+
        '<div class="actions">'+
          '<a class="btn-pri" href="'+cfg.primary.href+'">'+esc(cfg.primary.text)+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15m-6-6 6 6 6-6"/></svg></a>'+
          secBtn+
        '</div>'+
      '</div>'+
      tocHtml+
      '<div class="sheet-foot">'+
        (b.key==='exterior'?'<div class="gate" aria-hidden="true"></div>':'')+
        '<div class="b-stat-row">'+statHtml+'</div>'+
      '</div>'+
    '</div>'+
    '<div class="hero-visuals">'+
      '<div class="diptych" style="--c1:'+c1+'fr;--c2:'+c2+'fr">'+
        pair.map((p,i)=>'<figure class="b-folio-card" data-plate="'+p.id+'" data-ver="'+esc(verTag(p.version))+'">'+image(p,true)+'<figcaption><span class="cap-left"><span class="num">'+two(i+1)+'</span>'+esc(cfg.labels[i]||p.title)+'</span><span class="cap-ver">'+esc(verTag(p.version))+'</span></figcaption></figure>').join('')+
      '</div>'+
      panoHtml+
    '</div>'+
  '</section>'
}
function figure(p){
  const src=esc(p.src)
  const vt=verTag(p.version)
  let body=p.video?'<video poster="'+esc(p.thumb)+'" data-clip="'+p.id+'" preload="none" playsinline controls muted loop width="1920" aria-label="'+esc(p.title)+'" src="'+src+'"></video>':image(p)
  const tag=p.video?'播放原片':Math.max(p.w,p.h)+' px'
  return '<figure style="--ratio:'+(p.w/p.h).toFixed(4)+'" data-plate="'+p.id+'" data-ver="'+esc(vt)+'">'+body+'<figcaption><div class="figline"><strong>'+esc(p.title)+'</strong><span class="ver-pill">'+esc(vt)+'</span><a href="'+src+'" target="_blank" rel="noopener" aria-label="'+esc(p.title)+'，打开原文件">'+tag+' ↗</a></div><p>'+esc(p.desc)+'</p></figcaption></figure>'
}
function columns(c,bookKey){
  const skip=heroIdsFor(bookKey)
  const rest=c.photos.filter(p=>!skip.includes(p.id)&&(verFilter==='all'||verTag(p.version)===verFilter))
  if(!rest.length)return ''
  const groups=[]
  if(rest.length%2)groups.push(rest.splice(0,1))
  while(rest.length)groups.push(rest.splice(0,2))
  return groups.map(g=>'<div class="row">'+g.map(figure).join('')+'</div>').join('')
}
function renderFilters(b){
  const list=photos(b)
  const counts=new Map()
  for(const p of list){
    const vt=verTag(p.version)
    if(vt)counts.set(vt,(counts.get(vt)||0)+1)
  }
  const el=$('filters')
  if(counts.size<2){el.innerHTML='';return}
  const sorted=[...counts.entries()].sort((a,b)=>verRank(b[0])-verRank(a[0]))
  const btns=[['all','全部',list.length],...sorted.map(([k,n])=>[k,k,n])]
  el.innerHTML='<span class="flbl">版本</span>'+btns.map(([k,lbl,n])=>'<button class="fbtn'+(verFilter===k?' on':'')+'" type="button" data-filter="'+esc(k)+'">'+esc(lbl)+'<small>'+n+'</small></button>').join('')
}
function renderPictures(b){
  const html=b.chapters.map((c,i)=>{
    const cols=columns(c,b.key)
    if(!cols)return ''
    return '<section class="series" id="c-'+c.key+'"><div class="chapter"><span class="roman">'+two(i+1)+'</span><div class="details"><div><h2>'+esc(c.title)+'</h2><small>'+esc(c.en)+'</small></div><p>'+esc(c.desc)+'</p></div></div>'+cols+'</section>'
  }).filter(Boolean).join('')
  $('pictures').innerHTML=html||'<div class="empty-filter">当前筛选版本在本册中无其他配图（上方封面图幅除外）。</div>'
  items=verFilter==='all'?allItems:allItems.filter(p=>verTag(p.version)===verFilter)
  if(!items.length)items=allItems
  updateProgress()
}
function render(b){
  active=b.key;verFilter='all';allItems=photos(b);items=allItems
  document.title=b.title+' · 山海之间 | 海大西海岸影集'
  shelf()
  $('cover').innerHTML=title(b)
  $('back').href='#'+b.key
  $('chapters').innerHTML=b.chapters.length<2?'':'<span class="label">本册目录</span>'+b.chapters.map((c,i)=>chapterLink(b,c,i)).join('')
  $('chapters').scrollLeft=0
  renderFilters(b)
  $('waybar').classList.toggle('empty',!$('chapters').innerHTML&&!$('filters').innerHTML)
  renderPictures(b)
}
function jump(force=false){
  const [key,where]=page()
  if(viewer.open)viewer.close()
  if(force||active!==key)render(byBook(key))
  const el=where?$('c-'+where):$('top')
  if(!where||!el)window.scrollTo(0,0)
  else el.scrollIntoView({block:'start'})
  updateProgress()
}
function buildStrip(){
  strip.innerHTML=items.map((p,i)=>'<button type="button" data-idx="'+i+'" aria-label="'+esc(p.title)+'"><img src="'+esc(p.thumb)+'" alt="" loading="lazy"></button>').join('')
}
function openViewer(id){
  let k=items.findIndex(p=>p.id===id)
  if(k<0){
    items=allItems
    k=items.findIndex(p=>p.id===id)
  }
  if(k<0){
    const p=catalog.get(id)
    if(!p)return
    items=[p];k=0
  }
  for(const v of document.querySelectorAll('video'))if(!v.paused)v.pause()
  index=k
  buildStrip()
  viewer.showModal()
  show(0)
}
function onClick(e){
  const fbtn=e.target.closest('[data-filter]')
  if(fbtn){
    verFilter=fbtn.dataset.filter
    const b=byBook(active)
    if(b){renderFilters(b);renderPictures(b)}
    return
  }
  const sbtn=e.target.closest('#strip button[data-idx]')
  if(sbtn){
    index=+sbtn.dataset.idx
    show(0)
    return
  }
  const a=e.target.closest('a[href^="#"]')
  if(a?.classList.contains('skip')){e.preventDefault();$('pictures').focus({preventScroll:true});$('pictures').scrollIntoView();return}
  if(a&&a.hash===location.hash){e.preventDefault();jump();return}
  const btn=e.target.closest('[data-view]')
  if(!btn)return
  openViewer(btn.dataset.view)
}
let zoomLevel=1
function applyZoom(level,anchor){
  const img=stage.querySelector('img'),p=items[index]
  const nw=img&&(img.naturalWidth||(p&&p.w))||0,nh=img&&(img.naturalHeight||(p&&p.h))||0
  if(!img||!nw||!nh)return
  const box=stage.getBoundingClientRect()
  const pad=24
  const fitScale=Math.min((box.width-pad)/nw,(box.height-pad)/nh)
  const fitW=nw*fitScale
  const fitH=nh*fitScale
  const clamped=Math.max(1,Math.min(4,level))
  const prevZoom=zoomLevel
  const prevW=img.getBoundingClientRect().width||fitW
  const prevH=img.getBoundingClientRect().height||fitH
  const prevRect=img.getBoundingClientRect()
  zoomLevel=clamped
  if(clamped<=1.01){
    zoomLevel=1
    stage.classList.remove('magnify','holding')
    img.style.width='';img.style.height=''
    $('scale').textContent='1 : 1'
    stage.scrollTo(0,0)
    return
  }
  const targetW=Math.round(fitW*clamped)
  const targetH=Math.round(fitH*clamped)
  let relX=0.5,relY=0.5,clientX=box.left+box.width/2,clientY=box.top+box.height/2
  if(anchor&&Number.isFinite(anchor.clientX)){
    clientX=anchor.clientX;clientY=anchor.clientY
    relX=Math.max(0,Math.min(1,(clientX-prevRect.left)/prevW))
    relY=Math.max(0,Math.min(1,(clientY-prevRect.top)/prevH))
  }
  stage.classList.add('magnify')
  img.style.width=targetW+'px'
  img.style.height=targetH+'px'
  $('scale').textContent=Math.round(clamped*100)+'%'
  const viewX=clientX-box.left,viewY=clientY-box.top
  stage.scrollTo(Math.max(0,relX*targetW-viewX),Math.max(0,relY*targetH-viewY))
}
function show(direction){
  index=(index+direction+items.length)%items.length
  const p=items[index]
  zoomLevel=1
  stage.className=''
  stage.replaceChildren()
  $('progress').textContent=two(index+1)+' / '+two(items.length)
  $('technical').textContent=verTag(p.version)+' · '+(p.video?'1080p · 24 fps':p.w+' × '+p.h)
  $('workTitle').textContent=p.title
  $('workDesc').textContent=p.desc
  $('original').href=p.src
  $('original').textContent=p.video?'打开原片 ↗':'打开原图 ↗'
  $('scale').hidden=p.video
  $('scale').textContent='1 : 1'
  for(const b of strip.children)b.classList.toggle('on',+b.dataset.idx===index)
  const cur=strip.children[index]
  if(cur)cur.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'})
  if(p.video){
    const v=document.createElement('video')
    v.poster=p.thumb;v.muted=true;v.controls=true;v.playsInline=true;v.loop=true;v.src=p.src
    stage.append(v);v.play().catch(()=>{})
  }else{
    const img=new Image()
    img.alt=p.title;img.draggable=false;img.src=p.thumb
    stage.append(img)
    if(p.src&&p.src!==p.thumb){
      const original=new Image()
      original.onload=()=>{if(img.isConnected)img.src=p.src}
      original.onerror=()=>{if(img.isConnected)$('technical').textContent=verTag(p.version)+' · 仅预览'}
      original.src=p.src
    }
  }
  stage.scrollTo(0,0)
}
function zoom(e){
  const img=stage.querySelector('img'),p=items[index]
  const nw=img&&(img.naturalWidth||(p&&p.w))||0,nh=img&&(img.naturalHeight||(p&&p.h))||0
  if(!img||!nw||!nh)return
  if(zoomLevel>1.01){applyZoom(1);return}
  const box=stage.getBoundingClientRect()
  const fitScale=Math.min((box.width-24)/nw,(box.height-24)/nh)
  const target=Math.max(2,Math.min(4,1/Math.max(fitScale,0.25)))
  applyZoom(target,e)
}
stage.addEventListener('wheel',e=>{
  const img=stage.querySelector('img')
  if(!img||!img.naturalWidth)return
  e.preventDefault()
  const factor=e.deltaY<0?1.25:0.8
  applyZoom(zoomLevel*factor,e)
},{passive:false})
let origin=null
stage.addEventListener('pointerdown',e=>{
  if(e.target===stage&&zoomLevel<=1.01){viewer.close();return}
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
$('scale').onclick=()=>zoom()
$('prev').onclick=()=>show(-1)
$('next').onclick=()=>show(1)
$('close').onclick=()=>viewer.close()
viewer.addEventListener('close',()=>{stage.replaceChildren();strip.replaceChildren();if(delayed)merge(delayed)})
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
