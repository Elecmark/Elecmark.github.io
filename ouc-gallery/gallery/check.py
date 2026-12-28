"""Offline coverage and integrity audit, no file writes."""
from pathlib import Path
import base64,re,sys,json
D=Path(__file__).resolve().parent
P=D.parent
sys.path.insert(0,str(P/'east_rework'))
from receipt import check
record=json.loads((D/'record.json').read_text('utf8'))
html=(P/'海大影集.html').read_text('utf8')
feed=(P/'gallery_data.js').read_text('utf8')
assert not record['missing']
# Offline branding must stay in sync with the source art across catalogue rebuilds.
for art in ('brand/ouc-white.svg','brand/ouc-icon.png','brand/ouc-motto.png','sea-gate.svg','tides.svg'):
    mime='svg+xml' if art.endswith('.svg') else 'png'
    uri='data:image/'+mime+';base64,'+base64.b64encode((D/art).read_bytes()).decode('ascii')
    assert html.count(uri)==1,art
assert not re.search(r'@@[A-Z_]+@@|(?:src=|url\()["\']?https?://',html,re.I)
for src in ('folio.css','folio.js'):
    for part in re.split('@@[A-Z_]+@@',(D/src).read_text('utf8').strip()):
        assert part in html,src
assert 'id="chapters"' in html and '--blue:#004098' in html and '--sky:#00a0e9' in html
books=record['books'];assert books[0]['key']=='exterior' and books[1]['key']=='hub'
assert books[0]['chapters'][0]['photos'][0]['id']=='a-letterbox'
assert books[1]['chapters'][0]['photos'][0]['id']=='h-hull'
assert '<h1>学习综合体</h1>' in html
assert record['rev'] in html and record['rev'] in feed
assert json.loads(feed.split('window.OUCfolio=')[-1].strip().rstrip(';'))==record
known={};ids=set()
for book in books:
    for chapter in book['chapters']:
        group=set()
        assert chapter['key'] not in ids
        ids.add(chapter['key'])
        for p in chapter['photos']:
            key,src=p['id'],P/p['src']
            assert key not in group
            group.add(key)
            assert p['title'] and p['desc']
            if key in known:assert known[key]==src;continue
            known[key]=src
            thumb=(P/p['thumb']).read_bytes()
            assert thumb[:2]==b'\xff\xd8' and thumb[-2:]==b'\xff\xd9'
            assert src.is_file() and src.stat().st_size==p['size'] and p['src'] in html
            if not p['video']:
                report=check(src)
                assert report['pixels']==[p['w'],p['h']]
                if key.startswith('i-'):assert max(report['pixels'])==3840
            else:
                with src.open('rb') as f:assert f.read(12)[4:8]==b'ftyp'
for group in ('hub','axis','coast','east','wetland'):
    for sub,suffix in [('stills','png'),('motion','mp4'),('interior_stills','png'),('interior_motion','mp4')]:
        for f in (P/(group+'_rework')/sub).glob('*.'+suffix):
            if not f.stem.startswith(('encoding_','building_')):assert f in known.values(),f
print('Verified',len(known),'individual files,',sum(k.startswith('i-')for k in known),'new stills,',sum(k.startswith('mi-')for k in known),'new clips,',len(ids),'chapters')
