"""Publish a browser-ready photographic catalogue in place, with no web server.
Run python gallery/publish.py from anywhere. Only verified complete PNGs / MP4s
with entries in catalogue.py appear. The public list changes by atomic rename.
"""
import base64,os,sys,json,copy,hashlib,subprocess,struct,zlib,shutil,datetime as dt
from pathlib import Path
D=Path(__file__).resolve().parent
sys.path.insert(0,str(D))
from catalogue import ROOT,books,sources
out=D/'prints'
ffmpeg=next((Path('B:/OUC_Archive/20261227_Axis')/'local_lib'/'imageio_ffmpeg'/'binaries').glob('ffmpeg*.exe'),shutil.which('ffmpeg'))
def write(fn,data):
    data=data.encode('utf8') if isinstance(data,str) else data
    if fn.exists() and fn.read_bytes()==data:return
    tmp=fn.with_suffix('.'+str(os.getpid())+'.part')
    tmp.write_bytes(data)
    tmp.replace(fn)
def jsonstr(item):
    return json.dumps(item,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
def dimensions(src):
    if src.suffix=='.mp4':
        with src.open('rb') as file:
            assert file.read(12)[4:8]==b'ftyp'
        return 1920,1080
    with src.open('rb') as fh:
        head=fh.read(24)
        fh.seek(-12,2)
        assert head[:8]==b'\x89PNG\r\n\x1a\n' and fh.read(12)[4:8]==b'IEND'
        return struct.unpack('!II',head[16:24])
def plate(p):
    src=ROOT/p['src']
    h=src.stat()
    key=hashlib.sha256(f"{p['src']}|{h.st_size}|{h.st_mtime_ns}".encode()).hexdigest()[:10]
    short=out/(p['id']+'-'+key+'.jpg')
    w,h=dimensions(src)
    if not short.exists():
        assert ffmpeg,'Need ffmpeg to generate a new preview'
        tmp=short.with_suffix('.'+str(os.getpid())+'.tmp.jpg')
        # Only make a small display proxy. Do not alter the source pixels, crop, grade or sharpen.
        maxsize=1920 if p['id'] in ('a-letterbox','a-crest','h-gate','h-east','h-hull','h-high','h-loft','i-tall','i-wide') else 1344
        factor=min(maxsize/max(w,h),1.)
        tw,th=round(factor*w/2)*2,round(factor*h/2)*2
        cmd=[str(ffmpeg),'-v','error','-nostdin','-threads','3','-y']
        if p['video']:cmd+=['-ss','1.375']
        cmd+=['-i',str(src),'-an','-frames:v','1','-vf',f'scale={tw}:{th}:flags=lanczos:out_range=full,format=yuvj444p','-q:v','2','-threads','3','-update','1',str(tmp)]
        subprocess.run(cmd,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        assert tmp.read_bytes()[-2:]==b'\xff\xd9'
        tmp.replace(short)
    p.update(w=w,h=h,thumb=short.relative_to(ROOT).as_posix(),size=src.stat().st_size,when=int(src.stat().st_mtime))
    return p
def collect():
    unique={}
    results=[]
    for book in copy.deepcopy(books):
        for chapter in book['chapters']:
            have=[]
            for p in chapter['photos']:
                src=ROOT/p['src']
                if not src.is_file():continue
                if p['id'] not in unique:unique[p['id']]=plate(p)
                item=unique[p['id']]
                have.append({**item,'title':p['title'],'desc':p['desc']})
            chapter['photos']=have
        book['chapters']=[c for c in book['chapters'] if c['photos']]
        if book['chapters']:results.append(book)
    # Ensure no finished render in a curated, non-archive directory is lost.
    included={p['src'] for p in unique.values()}
    missing=[]
    for key,(folder,rev) in sources.items():
        if folder.startswith('renders/'):continue
        for f in (ROOT/folder).glob('*.mp4' if key.startswith('m') else '*.png'):
            if f.stem.startswith(('building_','encoding_','.')):continue
            rel=f.relative_to(ROOT).as_posix()
            if rel not in included:missing.append(rel)
    if missing:print('Needs captions:',missing,flush=True)
    print('Verified entries:',len(unique),'unique,',[(b['key'],sum(len(c['photos']) for c in b['chapters']))for b in results],flush=True)
    return {'books':results,'rev':hashlib.sha256(jsonstr(results).encode()).hexdigest()[:16],'missing':missing}
def embed_art(html):
    # Keep the wordmark and other UI assets available even on file://, offline.
    for token,path in {
        'OUC_MARK':'brand/ouc-white.svg', 'OUC_ICON':'brand/ouc-icon.png',
        'OUC_MOTTO':'brand/ouc-motto.png', 'SEA_GATE':'sea-gate.svg',
        'WAVES':'tides.svg',
    }.items():
        mime='svg+xml' if path.endswith('.svg') else 'png'
        uri='data:image/'+mime+';base64,'+base64.b64encode((D/path).read_bytes()).decode('ascii')
        marker='@@'+token+'@@'
        assert html.count(marker)==1,marker
        html=html.replace(marker,uri)
    return html
def publish(dry=False):
    out.mkdir(exist_ok=True)
    data=collect()
    text=jsonstr(data)
    if dry:return
    template=(D/'folio.html').read_text('utf8')
    styles=(D/'folio.css').read_text('utf8')
    js=(D/'folio.js').read_text('utf8')
    html=template.replace('/*STYLES*/',styles).replace('/*CODE*/',js).replace('/*BOOT*/',text)
    required=[p for b in data['books'] for c in b['chapters'] for p in c['photos']]
    cover=data['books'][0]['chapters'][0]['photos'][0]
    html=embed_art(html.replace('@@COVER@@',cover['thumb']))
    assert '/*BOOT*/' not in html and '@@COVER@@' not in html
    # The older one-page edition still reads window.albums until the reader reloads it.
    legacy=D/'previous.js'
    if not legacy.exists():
        old=(ROOT/'gallery_data.js').read_text('utf8')
        if old.startswith('window.albums='):write(legacy,old.split('\n')[0].rstrip(';')+';\n')
    old=legacy.read_text('utf8') if legacy.exists() else ''
    write(ROOT/'gallery_data.js',old+'window.OUCfolio='+text+';\n')
    write(ROOT/'海大影集.html',html)
    write(D/'record.json',json.dumps(data,ensure_ascii=False,indent=2))
if __name__=='__main__':publish('--plates' in sys.argv)
