from lxml import etree as E
from pathlib import Path
import json,zipfile,collections
import os
w=Path(os.environ['EPA_WORK']);z=zipfile.ZipFile(w/'PPIS-XML.zip')
for name in z.namelist():
    if '-ACTIVE-' not in name: continue
    mode= 'SLN' if '24C' in name else 'Sec3'
    counts=collections.Counter(); types=set()
    with z.open(name) as f,(w/(mode+'.ndjson')).open('w') as o:
        for _,p in E.iterparse(f,tag='PRODUCT',events=('end',)):
            def tags(path):return list(dict.fromkeys(n.text.strip() for n in p.iterfind(path) if n.text and n.text.strip()))
            def one(path):return (p.findtext(path) or '').strip()
            row=dict(reg=one('EPAREGISTRATIONNUMBER'),name=one('PRODUCTNAME'),company=one('COMPANY/COMPANYNAME'),first=one('APPROVEDDATE'),signal=one('SIGNALWORD'),rup=one('RESTRICTEDUSEPRODUCT'),sites=tags('SITELIST/SITE/SITEDESCRIPTION'),cats=tags('TYPESLIST/TYPES/TYPEDESCRIPTION'),pests=tags('PESTLIST/PEST/PESTDESCRIPTION'),aliases=tags('ALTBRANDNAMELIST/ALTBRANDNAME/ALTBRANDNAME'),ai=[[(item.tag,item.text) for item in group] for group in p.findall('FORMULATIONLIST/*')])
            counts['rows']+=1
            for k in row:
                if row[k]:counts[k]+=1
            types.update(row['cats'])
            o.write(json.dumps(row,ensure_ascii=False)+'\n')
            p.clear()
            if p.getprevious() is not None:del p.getparent()[0]
    print(mode,counts,sorted(types),flush=True)
