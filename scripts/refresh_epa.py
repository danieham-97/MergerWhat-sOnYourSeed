"""Rebuild the active registration catalog only after validating the complete EPA batch."""
import argparse
import concurrent.futures
import datetime as dt
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data'
FILES={n+'.zip':'https://www3.epa.gov/pesticides/PPISdata/'+n+'.zip'
       for n in ('PPIS-XML','dist','formula','form24c','chemname','sitename')}
FILES['appril.xlsx']='https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx'

def fetch(item,work):
    name,url=item
    import time
    target=work/name
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url,timeout=120) as response,target.open('wb') as f:
                shutil.copyfileobj(response,f)
            break
        except OSError:
            if attempt==2:raise
            time.sleep(2**attempt)
    return name,hashlib.sha256(target.read_bytes()).hexdigest()

def changes(previous,current):
    def indexed(data):
        result={}
        for r in data['products']:
            ai=r['ai']
            result[r['id']]={**r,'si':sorted(data['sites'][i] for i in data['siteSets'][r['si']]),
                'pe':data['pests'][r['pe']],'ai':[(pc,pct,data['chemical'][pc]) for pc,pct in ai]}
        return result
    old,new=map(indexed,(previous,current))
    both=old.keys() & new.keys()
    return dict(added=len(new.keys()-old.keys()),removed=len(old.keys()-new.keys()),changed=sum(old[k]!=new[k] for k in both))

def allowed(previous,delta,reviewed):
    base=len(previous['products'])
    if not reviewed and (delta['added']>.10*base or delta['removed']>.03*base or delta['changed']>.15*base):
        raise ValueError('Unusually large registration change. Existing publication retained. Review counts before approving a manual refresh.')

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--source-dir',type=Path,help='Use already retrieved source files for reproducibility')
    parser.add_argument('--reviewed',action='store_true')
    args=parser.parse_args()
    registry=DATA/'registrations.gz'
    old=json.loads(gzip.decompress(registry.read_bytes()))
    statusfile=DATA/'epa-status.json'
    status=json.loads(statusfile.read_text()) if statusfile.exists() else {}
    today=dt.datetime.now(dt.timezone.utc).date().isoformat()
    with tempfile.TemporaryDirectory() as tmp:
        w=Path(tmp)
        if args.source_dir:
            for name in FILES: shutil.copyfile(args.source_dir/name,w/name)
            hashes={n:hashlib.sha256((w/n).read_bytes()).hexdigest() for n in FILES}
        else:
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
                hashes=dict(pool.map(lambda i:fetch(i,w),FILES.items()))
        with zipfile.ZipFile(w/'PPIS-XML.zip') as z: names=z.namelist()
        dates=[dt.datetime.strptime(m[1],'%m-%d-%Y').date().isoformat() for n in names if (m:=re.search(r'-ACTIVE-(\d\d-\d\d-\d{4})\.xml$',n,re.I))]
        if len(dates)!=2 or len(set(dates))!=1:raise ValueError('Inconsistent PPIS source dates')
        with zipfile.ZipFile(w/'appril.xlsx') as z:
            prop=ElementTree.fromstring(z.read('docProps/core.xml'))
            excel=dt.date.fromisoformat(prop.findtext('{http://purl.org/dc/terms/}created')[:10]).isoformat()
        if dates[0]>today or excel>today or dates[0]<old['meta']['ppisDate'] or excel<old['meta']['apprilCreated']:raise ValueError('Future or regressed source date')
        dates_meta=dict(ppisDate=dates[0],apprilCreated=excel,retrieved=today)
        digest=hashlib.sha256(registry.read_bytes()).hexdigest()
        if hashes==status.get('fingerprints') and digest==status.get('catalogSha256'):
            delta=dict(added=0,removed=0,changed=0)
        else:
            (w/'source-dates.json').write_text(json.dumps(dates_meta))
            env={**os.environ,'EPA_WORK':str(w),'PREVIOUS_REGISTRY':str(registry)}
            for filename in ('read_appril.py','read_ppis.py','assemble.py'):
                subprocess.run([sys.executable,str(ROOT/'scripts'/filename)],check=True,env=env)
            new=json.loads(gzip.decompress((w/'registry.gz').read_bytes()))
            for kind,count in old['meta']['counts'].items():
                current=new['meta']['counts'].get(kind,0)
                if current < 1 or (current < .9*count and not args.reviewed):raise ValueError('Incomplete '+kind+' group')
            delta=changes(old,new);print('Registration changes:',delta,flush=True)
            allowed(old,delta,args.reviewed)
            shutil.copyfile(w/'registry.gz',registry)
            digest=hashlib.sha256(registry.read_bytes()).hexdigest()
        statusfile.write_text(json.dumps(dict(lastChecked=today,ppisPublished=dates[0],apprilCreated=excel,
            changes=delta,catalogSha256=digest,fingerprints=hashes),indent=2,sort_keys=True)+'\n')
        print('Validated EPA publication',dates[0],'checked',today,delta)

if __name__=='__main__':main()
