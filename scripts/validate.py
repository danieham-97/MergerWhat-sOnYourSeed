"""Reject a build whose files disagree or whose nationwide coverage is incomplete."""
import gzip
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((ROOT / 'data' / name).read_bytes())


def main():
    raw = (ROOT / 'data/registrations.gz').read_bytes()
    data = json.loads(gzip.decompress(raw))
    status = read('epa-status.json')
    assert hashlib.sha256(raw).hexdigest() == status['catalogSha256']
    assert data['meta']['ppisDate'] == status['ppisPublished']
    assert data['meta']['apprilCreated'] == status['apprilCreated']
    records = data['products']
    assert len({r['id'] for r in records}) == len(records)
    assert Counter(r['kind'] for r in records) == data['meta']['counts']
    extension = read('extension.json')
    nationwide = set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split())
    assert nationwide <= set(extension['agencies']) & set(extension['programs'])
    assert nationwide <= {s for r in extension['reports'] for s in r['states']}
    assert {r['kind'] for r in extension['partners']} >= {'1862', '1890', '1994', 'Extension'}
    journals = read('trials.json')['journals']
    for key, minimum in {'trials': 5000, 'weeds': 2500, 'planthealth': 1000}.items():
        items = journals[key]['items']
        assert len({row[2] for row in items}) == len(items) >= minimum
    books = read('handbooks.json')
    assert {'ne', 'pnw', 'mid', 'se', 'mw', 'uc'} <= books.keys()
    assert all(book['items'] and book['states'] for book in books.values())
    reviewed = read('reviewed-evidence.json')
    for reg, label in reviewed['labels'].items():
        match = re.fullmatch(r'(\d{6})-(\d{5})-\d{8}\.pdf', label['file'])
        assert match and reg == f'{int(match[1])}-{int(match[2])}' and label['page'] > 0
    for name in ('original.html', 'v2.html'):
        assert (ROOT / 'seed' / name).stat().st_size > 100_000
    print('Validated', len(records), 'registrations, national sources, seed editions and reviewed label references.')


if __name__ == '__main__':
    main()
