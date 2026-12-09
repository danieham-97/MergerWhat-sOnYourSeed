"""Build the offline product index from the dated EPA public downloads in this directory."""
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path
from zipfile import ZipFile
import datetime, gzip, hashlib, json, re
import os
W=Path(os.environ['EPA_WORK'])
previous=json.loads(gzip.decompress(Path(os.environ['PREVIOUS_REGISTRY']).read_bytes()))
dates=json.loads((W/'source-dates.json').read_text())
def load_rows(name):
    with (W/(name+'.ndjson')).open() as stream:
        yield from map(json.loads,stream)
def fixed_rows(name):
    with ZipFile(W/(name+'.zip')) as archive, archive.open(name+'.txt') as f:
        for line in f:
            yield line.rstrip(b'\r\n').decode('cp1252',errors='replace')
def normal(s):return ' '.join(s.split()).upper()
def reg(raw):
    return str(int(raw[:6]))+'-'+str(int(raw[6:11]))
def pool():
    ids={}; values=[]
    def intern(v):
        if v not in ids:ids[v]=len(values);values.append(v)
        return ids[v]
    return intern,values

appril={r['REG_NUM']:r for r in load_rows('appril-active')}
chem={}
for line in fixed_rows('chemname'):
    if line[296:297]=='Y':chem[line[:6]]=line[26:296].strip()
ingredients=defaultdict(dict)
for name in ('formula','form24c'):
    for line in fixed_rows(name):
        n=11 if name=='formula' else len(line)-13 if len(line)>21 else 8
        identifier=reg(line[:n]) if name=='formula' else line[:n]
        pc=line[n:n+6]; assert len(pc)==6 and pc.isdigit(),line
        raw=line[n+6:].strip()
        value=int(raw)/10000 if raw.isdigit() else None
        if value is not None and not 0<value<=100:value=None
        if pc in ingredients[identifier] and value!=ingredients[identifier][pc]:value=None
        ingredients[identifier][pc]=value

site_id,sites=pool(); site_set,site_sets=pool();pest_id,pest_texts=pool()
catalog={};duplicate_xml=Counter()
for mode in ('Sec3','SLN'):
    for r in load_rows(mode):
        rid=r['reg']; a=appril.get(rid,{})
        site_names=sorted({normal(s) for s in r['sites'] if s.strip()})
        cats=sorted(set(r['cats']))
        row=dict(id=rid,kind=mode,name=r['name'],company=r['company'],first=r['first'],signal=r['signal'],rup=r['rup'],
                 si=site_set(tuple(site_id(s) for s in site_names)),pe=pest_id(' · '.join(r['pests'])),cats=cats,
                 tech=a.get('PESTICIDE_TYPE',''),ai=list(ingredients[rid].items()),aliases=' · '.join(r['aliases']))
        if rid in catalog:
            assert row==catalog[rid],('Conflicting PPIS rows',rid)
            duplicate_xml[mode]+=1;continue
        if mode=='Sec3':
            candidates=[]
            for filename in a.get('LABEL_NAMES','').split(','):
                match=re.fullmatch(r'(\d{6})-(\d{5})-(\d{8})\.pdf',filename.strip())
                if match and reg(match[1]+match[2])==rid:
                    try:date=datetime.date.fromisoformat(match[3])
                    except ValueError:continue
                    if date<=datetime.date.fromisoformat(dates['retrieved']):candidates.append(match[0])
            if candidates:row['pdf']=max(candidates)
        catalog[rid]=row

# Match complete site names against EPA's site vocabulary, including names containing commas.
# Keep any unmatched source text available verbatim for search and inspection.
vocabulary={normal(s[9:]) for s in fixed_rows('sitename')} | set(sites)
by_first=defaultdict(list)
for s in vocabulary:
    if s:by_first[s.partition(',')[0].strip()].append(s)
for names in by_first.values():names.sort(key=len,reverse=True)
@lru_cache(maxsize=None)
def decode_sites(raw):
    source=normal(raw).strip(' ,'); pos=0;matched=[];extra=[]
    while pos<len(source):
        comma=source.find(',',pos);end=len(source) if comma<0 else comma
        first=source[pos:end].strip()
        choice=next((s for s in by_first.get(first,()) if source.startswith(s,pos) and (pos+len(s)==len(source) or source[pos+len(s)]==',')),None)
        if choice:
            matched.append(site_id(choice));pos+=len(choice)
        else:
            extra.append(first);pos=end
        while pos<len(source) and source[pos] in ', ':pos+=1
    return site_set(tuple(sorted(set(matched)))),raw.strip(' ,') if extra else ''

dist=defaultdict(lambda:{'active':[],'alternate':[]})
for line in fixed_rows('dist'):
    status=line[103:113].strip()
    if status not in ('Active','Alternate') or not line[113:134].startswith('Active -'):continue
    rid=reg(line)+'-'+str(int(line[11:17]))
    dist[rid][status.lower()].append((line[33:103].strip(),line[17:25]))
for rid,d in dist.items():
    if not d['active']:continue
    names=list(dict.fromkeys(x[0] for x in d['active']+d['alternate'] if x[0]))
    a=appril.get(rid,{})
    si,extra=decode_sites(a.get('SITES',''))
    row=dict(id=rid,kind='DP',name=names[0] if names else rid,company=a.get('COMPANY_NAME',''),first='',signal=a.get('SIGNAL_WORD',''),
             rup={'Y':'T','N':'F'}.get(a.get('RUP_FLAG'),''),si=si,pe=pest_id(a.get('PESTS','').strip(' ,')),
             cats=[],tech=a.get('PESTICIDE_TYPE',''),ai=[],aliases=' · '.join(names[1:]))
    if extra:row['siteRaw']=extra
    assert rid not in catalog
    catalog[rid]=row

records=sorted(catalog.values(),key=lambda r:(r['name'].casefold(),r['id']))
seed_ids=previous['seedIds']
used_chem={pc for r in records for pc,_ in r['ai']}
cat_names=sorted({c for r in records for c in r['cats']});techs=sorted({r['tech'] for r in records if r['tech']})
counts=Counter(r['kind'] for r in records)
meta=dict(**dates, counts=counts, categories=cat_names, technologies=techs, seedRevision=previous['meta']['seedRevision'])
payload=dict(meta=meta,sites=sites,siteSets=site_sets,pests=pest_texts,chemical={pc:chem.get(pc,'EPA PC '+pc) for pc in used_chem},seedIds=seed_ids,products=records)
encoded=json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode()
(W/'registry.gz').write_bytes(gzip.compress(encoded,compresslevel=6,mtime=0))
print('records',len(records),counts,'categories',len(cat_names),'technologies',techs,'distinct site names',len(sites),'duplicate XML rows',duplicate_xml,'only alternate distributor IDs',sum(not v['active'] for v in dist.values()),'DP unmatched site text',sum(bool(p.get('siteRaw')) for p in records),'DP containing any source sites',sum(p['kind']=='DP' and (bool(site_sets[p['si']]) or bool(p.get('siteRaw'))) for p in records),'missing active ingredient definitions',len(used_chem-chem.keys()),'compressed MB',(W/'registry.gz').stat().st_size/1e6,flush=True)
(W/'counts.json').write_text(json.dumps({'counts':counts,'categories':len(cat_names),'sites':len(sites),'total':len(records)},indent=2))
