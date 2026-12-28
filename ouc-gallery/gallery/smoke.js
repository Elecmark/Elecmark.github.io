(()=>{
const $=id=>document.getElementById(id)
const check=(q,m)=>{if(!q)throw Error(m)}
const count=document.querySelectorAll('#content [data-plate]').length
const b=window.OUCfolio.books[0]
check(b.key==='exterior','first book')
check($('cover').querySelector('h1').textContent==='学习综合体','hero title')
check($('cover').querySelector('figure [data-view]').dataset.view==='a-letterbox','lead rendering')
check(count===b.chapters.flatMap(c=>c.photos).length,'all exterior photos on page')
check($('shelf').querySelector('[aria-current]').textContent.includes('综合体外观'),'nav')
check($('chapters').querySelectorAll('svg.landmark').length===3,'three exterior drawings')
check($('chapters').querySelectorAll('a').length===b.chapters.length,'all exterior chapters')
for(const nav of [$('shelf'),$('chapters')]){
  check(nav.scrollWidth<=nav.clientWidth+1,'hidden links in '+nav.id+' at '+innerWidth)
}
check($('top').querySelector('img').src.startsWith('data:image/svg+xml;base64,'),'local wordmark')
check(document.querySelector('.motto img').alt==='海纳百川　取则行远','motto')
const box=el=>el.getBoundingClientRect()
check(box(document.querySelector('.nameplate')).right<=box($('themeToggle')).left,'lockup spacing')
check(document.documentElement.scrollWidth<=innerWidth,'document overflow')
const shots=[...document.querySelectorAll('#content [data-plate]')]
check(shots.every(e=>e.querySelector('img,video')),'plates')
const head=$('cover').querySelector('button[data-view="a-letterbox"]')
head.click()
check($('viewer').open&&$('workTitle').textContent==='从西广场望去','open viewer')
check(box($('viewer')).width<=innerWidth+1&&box($('close')).right<=innerWidth+1,'viewer overflow')
$('next').click()
check($('workTitle').textContent==='I ♥ OUC','viewer next')
document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}))
check($('workTitle').textContent==='从西广场望去','viewer prev')
$('scale').click()
check($('stage').classList.contains('magnify'),'zoom')
$('scale').click();$('close').click()
check(!$('viewer').open,'close')
console.log('brand and cover OK',count,'entries and viewer navigation OK','width',document.body.scrollWidth,innerWidth)
})()
