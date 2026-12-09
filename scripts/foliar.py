"""Refresh the published CPN foliar tables, retaining attributed notes from the crop guides."""
import datetime as dt
import json
import os
import re
from pathlib import Path
from urllib.parse import urlencode
from extension import fetch, txt

ROOT=Path(__file__).resolve().parents[1]
BASE='https://cropprotectionnetwork.org/fungicide-efficacy-tool'
RATINGS={'E','VG','G','F','P','U','NL','NR'}

def main():
    index=ROOT/'index.html'
    markup=index.read_text()
    slot=re.compile(r'(<script type="application/json" id="foliar-data">)(.*?)(</script>)',re.S)
    previous=json.loads(slot.search(markup)[2])
    landing=fetch(BASE,'cpn-source')
    crops={}
    for opt in landing.xpath('//select[@name="crop"]/option[@value!=""]'):
        label=txt(opt)
        if not label.endswith(' Foliar'):continue
        crop=label.removesuffix(' Foliar'); key=opt.get('value')
        if not key.isdigit():raise ValueError('Invalid CPN crop key')
        url=BASE+'?'+urlencode({'crop':key})
        doc=fetch(url,'cpn-'+key)
        disease={o.get('value'):txt(o) for o in doc.xpath('//select[@name="problem"]/option[@value!=""]')}
        table=doc.xpath('//table[.//th[@id="sort-product"]]')[0]
        headers=[txt(c) for c in table.xpath('.//tr[1]/th')]
        cols={k:headers.index(v+' Rating') for k,v in disease.items()}
        if not cols or headers[:3]!=['Product','Ingredient','FRAC']:raise ValueError('CPN table schema changed: '+crop)
        products=[]
        for row in table.xpath('.//tr[td]'):
            cells=list(map(txt,row.xpath('td')))
            # CPN's corn table also lists two at-plant soil products. Keep them in
            # the EPA catalog while preserving this tab's foliar application scope.
            if crop=='Corn' and cells[0] in {'Xyway LFR 1.92 SC','Xyway 3D 2.5 SC'}:continue
            ratings={k:cells[i].replace('–','-').replace(' ','') for k,i in cols.items()}
            if not all(set(v.split('-'))<=RATINGS for v in ratings.values()):raise ValueError('New CPN rating code: '+str(ratings))
            products.append(dict(name=cells[0],ingredients=cells[1],frac=cells[2],ratings=ratings))
        old=previous['crops'].get(crop,{})
        if not products or (len(products)<.9*len(old.get('products',[])) and os.getenv('REVIEWED_CHANGE')!='true'):raise ValueError('CPN row count decreased: '+crop)
        # Carry notes forward by disease name if a publisher changes an internal key.
        notesByName={old['diseases'][k]:v for k,v in old.get('diseaseNotes',{}).items()}
        item={**old,'query':int(key),'guide':old.get('guide',url),'diseases':disease,'products':products}
        if notesByName: item['diseaseNotes']={k:notesByName[v] for k,v in disease.items() if v in notesByName}
        crops[crop]=item
    if not set(previous['crops']).issubset(crops):raise ValueError('Missing published foliar crop')
    checked=dt.datetime.now(dt.timezone.utc).date().isoformat()
    payload=json.dumps(dict(source=BASE,retrieved=checked,crops=crops),separators=(',',':'),ensure_ascii=False).replace('<',r'\u003c')
    index.write_text(slot.sub(lambda i:i[1]+payload+i[3],markup,count=1))
    print({k:len(v['products']) for k,v in crops.items()})
if __name__=='__main__':main()
