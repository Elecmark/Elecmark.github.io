"""Offline gallery layout proofs for the T3 HTML viewer, with bounded image sets."""
import base64,json,re,sys
from pathlib import Path
D=Path(__file__).resolve().parent
BASE=D.parent
OUT=Path('B:/OUC_Archive/20261227_Gallery/checks')
BLANK='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
def proof(mode):
    data=json.loads((D/'record.json').read_text('utf8'))
    page=(BASE/'海大影集.html').read_text('utf8')
    ids={'a-letterbox','a-crest','a-facade'}
    css='#pictures,footer{display:none}'
    after=''
    if mode=='test':
        after=(D/'smoke.js').read_text('utf8')
    if mode=='plates':
        css='#cover,#chapters,.series:not(:first-child){display:none}'
        ids={'h-info','i-spine'}
    if mode=='viewer':
        after='document.querySelector("[data-view=a-letterbox]").click()'
    if mode=='hubviewer':
        ids={'i-tall','i-wide','j-bowl','j-window'}
        page=page.replace('jump(true)',"render(byBook('hub'))")
        after='document.querySelector("[data-view=j-window]").click();if(document.getElementById("close").getBoundingClientRect().right>innerWidth+1)throw Error("close button clipped!");console.log("hubviewer OK",document.getElementById("viewer").getBoundingClientRect().width,document.getElementById("close").getBoundingClientRect().right,innerWidth)'
    if mode=='footer':
        css='header,.navline,main{display:none}footer.sea{margin-top:0}'
    if mode=='hub':
        css='.series:not(:first-child), .row:not(:nth-child(2)),footer{display:none}'
        ids={'i-tall','i-wide','j-window','i-desk','i-greeting','i-spine'}
        page=page.replace('jump(true)',"render(byBook('hub'))")
    # T3's preview frame expands with its content. Stabilize viewport units only in the proof.
    html=re.sub(r'\b(\d+(?:\.\d+)?)s?d?vh\b',lambda m:f'{float(m[1])*8:g}px',page)
    html=html.replace('window.OUCfolio=','window.OUCpreview=true;window.OUCfolio=')
    html=re.sub('<link rel="preload"[^>]*>','',html)
    html=html.replace('decoding="async"','decoding="sync"').replace('loading="lazy"','loading="eager"')
    html=html.replace('</head>','<style>html{scrollbar-gutter:auto}'+css+'</style></head>')
    urls={}
    for b in data['books']:
        for c in b['chapters']:
            for p in c['photos']:
                if p['id'] in urls:continue
                urls[p['id']]=url='data:image/jpeg;base64,'+base64.b64encode((BASE/p['thumb']).read_bytes()).decode('ascii') if p['id'] in ids else BLANK
                html=html.replace(p['thumb'],url)
                html=html.replace('"src":"'+p['src']+'"','"src":"'+(url if mode=='viewer' and p['id']=='a-letterbox' else '#'+p['id'])+'"')
    if after:html=html.replace('</body>','<script>'+after+'</script></body>')
    OUT.mkdir(exist_ok=True,parents=True)
    (OUT/('proof-'+mode+'.html')).write_text(html,'utf8')
if __name__=='__main__':
    for mode in sys.argv[1:] or ['cover']:proof(mode)
