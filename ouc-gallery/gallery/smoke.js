(()=>{
const $=id=>document.getElementById(id)
const check=(q,m)=>{if(!q)throw Error(m)}
const count=document.querySelectorAll('#content [data-plate]').length
const b=window.OUCfolio.books[0]
check(b.key==='hub','first book')
check($('cover').querySelector('h1').textContent==='学习综合体','hero title')
check($('cover').querySelector('figure [data-view]').dataset.view==='h-hull','lead rendering')
check(count===b.chapters.flatMap(c=>c.photos).length,'all hub photos on page')
check($('shelf').querySelector('[aria-current]').textContent.includes('学习综合体'),'nav')
check($('chapters').querySelectorAll('svg.landmark').length===5,'five hub drawings')
check($('chapters').querySelectorAll('a').length===b.chapters.length,'all hub chapters')
for(const nav of [$('shelf'),$('chapters')]){
  check(nav.scrollWidth<=nav.clientWidth+1,'hidden links in '+nav.id+' at '+innerWidth)
}
check($('top').querySelector('img').src.startsWith('data:image/svg+xml;base64,'),'local wordmark')
check(document.querySelector('.motto img').alt==='海纳百川　取则行远','motto')
const box=el=>el.getBoundingClientRect()
check(box(document.querySelector('.nameplate')).right<=box($('sync')).left,'lockup spacing')
check(box(document.querySelector('.actions button')).right<box(document.querySelector('.gate')).left ||
      box(document.querySelector('.actions button')).bottom<=box(document.querySelector('.gate')).top,'cover overlap')
check(document.documentElement.scrollWidth<=innerWidth,'document overflow')
const shots=[...document.querySelectorAll('#content [data-plate]')]
check(shots.every(e=>e.querySelector('img,video')),'plates')
check(shots.some(e=>e.dataset.plate==='ma-02_Lantern'),'skylight')
const head=$('cover').querySelector('button[data-view="h-hull"]')
head.click()
check($('viewer').open&&$('workTitle').textContent==='创想之舟','open viewer')
$('next').click()
check($('workTitle').textContent==='舟首与天光','viewer next')
document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}))
check($('workTitle').textContent==='创想之舟','viewer prev')
$('scale').click()
check($('stage').classList.contains('magnify'),'zoom')
$('scale').click();$('close').click()
check(!$('viewer').open,'close')
console.log('brand and cover OK',count,'entries and viewer navigation OK','width',document.body.scrollWidth,innerWidth)
})()
