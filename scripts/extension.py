"""Import the published national IPM resource index and all NIFA directory pages."""
import concurrent.futures
import datetime as dt
import json
import os
import re
from pathlib import Path
from urllib.parse import parse_qs, unquote, urljoin, urlsplit
from urllib.request import Request, urlopen
from lxml import html

ROOT = Path(__file__).resolve().parents[1]
IPM = 'https://ipmdata.ipmcenters.org/source_list.cfm'
NIFA = 'https://www.nifa.usda.gov/grants/land-grant-university-website-directory?state=All&field_map_filter_value=All'
NPIC = 'https://npic.orst.edu/reg/state_agencies.html'
STATES = dict(item.split(':', 1) for item in (
    'AL:Alabama|AK:Alaska|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|DC:District of Columbia|'
    'FL:Florida|GA:Georgia|HI:Hawaii|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|'
    'MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|'
    'NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|'
    'PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|'
    'WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming|AS:American Samoa|GU:Guam|MP:Northern Mariana Islands|'
    'PR:Puerto Rico|VI:U.S. Virgin Islands|FM:Micronesia|MH:Marshall Islands|PW:Palau'
).split('|'))

def txt(node):
    return ' '.join(node.text_content().split())

def fetch(url, key):
    cache = os.getenv('EXT_SOURCE_CACHE')
    path = Path(cache) / (key + '.html') if cache else None
    if path and path.is_file():
        return html.fromstring(path.read_bytes())
    import time
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'Crop-and-Pesticide-Finder/1.0'}), timeout=55) as r:
                raw = r.read(12_000_001)
            if len(raw) > 12_000_000:
                raise ValueError('Oversized source: ' + url)
            if path:
                path.write_bytes(raw)
            return html.fromstring(raw)
        except OSError:
            if attempt == 2: raise
            time.sleep(2 ** attempt)

def national_profiles():
    rows = {}
    for tr in fetch(IPM, 'ipm').xpath('//table//tr[td]'):
        cells = tr.xpath('td')
        if len(cells) != 9: raise ValueError('IPM source layout changed')
        href = urljoin(IPM, cells[0].xpath('.//a')[0].get('href'))
        parts = urlsplit(href)
        source = parse_qs(parts.query).get('sourceid', [''])[0]
        if parts.hostname != 'ipmdata.ipmcenters.org' or not source.isdigit(): raise ValueError(href)
        crop, states, region, kind, year, version, title = map(txt, cells[1:8])
        rows[source] = dict(crop=crop, states=[x.strip() for x in states.split(',') if x.strip()],
                            region=region, kind=kind, year=year if year.isdigit() and int(year)>1900 else '',
                            title=title or (crop+' '+kind), url=href)
    if len(rows) < 800: raise ValueError('Incomplete IPM index')
    return sorted(rows.values(), key=lambda r:(-int(r['year'] or 0),r['title'],r['url']))

def institutions():
    first = fetch(NIFA, 'nifa-all')
    # Filter by the publisher's state ID. A directory-wide sort can repeat entries
    # across pages when many institutions have the same sort key.
    ids=first.xpath('//select[@name="state"]/option[@value!="All"]/@value')
    if len(ids)<50: raise ValueError('Incomplete list of NIFA jurisdictions')
    def jurisdiction(key):
        base=NIFA.replace('state=All','state='+key)
        doc=fetch(base,'nifa-state-'+key)
        pages=[int(parse_qs(urlsplit(a).query)['page'][0]) for a in doc.xpath('//a[contains(@href,"page=")]/@href')]
        return [doc,*[fetch(base+'&page='+str(i),'nifa-state-'+key+'-'+str(i)) for i in range(1,max(pages,default=0)+1)]]
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        docs=[doc for group in pool.map(jurisdiction,ids) for doc in group]
    campuses = {}
    states = {v:k for k,v in STATES.items()}
    states.update({'Virgin Islands':'VI','US Virgin Islands':'VI','Northern Marianas':'MP','Federated States of Micronesia':'FM','Republic of Palau':'PW','Republic of the Marshall Islands':'MH',"Hawai’i":'HI'})
    for doc in docs:
        rows=doc.xpath('//tbody/tr[td]')
        if not rows and not doc.xpath('//main'): raise ValueError('Unexpected NIFA page')
        for row in rows:
            name, state, program = row.xpath('td')
            region = txt(state)
            href = unquote(name.xpath('.//a/@href')[0]).strip()
            href = re.sub(r'^https?://\s*(?=https?://)', '', href).strip()
            if not urlsplit(href).hostname or urlsplit(href).scheme not in ('https','http'):
                href=NIFA
            key=(txt(name),region,txt(program))
            campuses[key]=dict(name=key[0],state=states.get(region,region),kind=key[2],url=href)
    if len(campuses)<150 or not {'1862','1890','1994','Extension'} <= {x['kind'] for x in campuses.values()}: raise ValueError('Incomplete institution directory')
    return sorted(campuses.values(),key=lambda x:(x['state'],x['name']))

def programs():
    url='https://sfyl.ifas.ufl.edu/who-we-are/state-extension-programs/'
    names={v:k for k,v in STATES.items()};names["Hawai'i"]='HI'
    links={names[txt(a)]:a.get('href') for a in fetch(url,'ext').xpath('//main//a[@href]') if txt(a) in names}
    if not set(list(STATES)[:51]) <= set(links): raise ValueError('Missing state Extension program')
    return links

def regulators():
    result={}
    for href in fetch(NPIC,'states').xpath('//a/@href'):
        u=urljoin(NPIC,href.strip()); p=urlsplit(u); code=parse_qs(p.query).get('state',[''])[0]
        if code in STATES and p.fragment=='statePesticide' and p.hostname=='npic.orst.edu':result[code]=u
    if len(result)<51:raise ValueError('Incomplete state agency directory')
    return result

def main():
    target=ROOT/'data/extension.json'
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        reports, partners, agencies = [f.result() for f in [pool.submit(national_profiles),pool.submit(institutions),pool.submit(regulators)]]
    new=dict(checked=dt.datetime.now(dt.timezone.utc).date().isoformat(),states=STATES,agencies=agencies,
             partners=partners,programs=programs(),reports=reports,sources=dict(ipm=IPM,nifa=NIFA,npic=NPIC))
    if target.exists():
        old=json.loads(target.read_text())
        if any(len(new[k]) < .90*len(old[k]) for k in ('reports','partners','agencies')) and os.getenv('REVIEWED_CHANGE')!='true':
            raise ValueError('Large directory decrease requires review')
    target.write_text(json.dumps(new,ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(reports),'national IPM records;',len(partners),'directory entries;',len(agencies),'regulator links')

if __name__=='__main__':main()
