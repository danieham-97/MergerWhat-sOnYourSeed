"""Index publisher-listed handbook chapters and preserve the last good edition per publisher."""
import datetime as dt
import json
import os
import sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from extension import fetch, txt

DATA = Path(__file__).resolve().parents[1] / 'data/handbooks.json'
# The state lists describe the geographic scope supplied by the publishers.
SOURCES = {
    'pnw': ('Pacific Northwest Pest Management Handbooks', 'https://pnwhandbooks.org/', 'ID OR WA', 150),
    'ne': ('New England Vegetable Management Guide', 'https://nevegetable.org/', 'CT MA ME NH RI VT', 20),
    'mid': ('Mid-Atlantic Commercial Vegetable Production Recommendations',
            'https://extension.psu.edu/mid-atlantic-commercial-vegetable-production-recommendations-sections', 'DE MD NJ PA VA WV', 20),
    'mw': ('Midwest Vegetable Production Guide', 'https://mwveguide.org/', 'IL IN IA KS MI MN MO OH', 1),
    'se': ('Southeastern Vegetable Crop Handbook', 'https://vegetables.tennessee.edu/southeastern-vegetable-crop-handbook/',
           'AL AR FL GA KY LA MS NC OK SC TN TX VA', 1),
    'uc': ('University of California IPM Pest Management Guidelines', 'https://ipm.ucanr.edu/agriculture/', 'CA', 40),
}


def harvest(key):
    name, url, states, minimum = SOURCES[key]
    doc = fetch(url, key)
    rows = {}
    for a in doc.xpath('//a[@href]'):
        href = urljoin(url, a.get('href').strip())
        parsed = urlsplit(href)
        if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.fragment:
            continue
        title = txt(a)
        if not title:
            continue
        path = parsed.path.strip('/').split('/')
        same_site = parsed.hostname == urlsplit(url).hostname
        if key == 'pnw' and same_site and path[0] in ('insect', 'weed', 'plantdisease') and path[-1] != 'search':
            topic = {'insect': 'Insect management', 'weed': 'Weed management', 'plantdisease': 'Plant disease management'}[path[0]]
            rows[href] = [title, href, topic]
        elif key == 'ne' and same_site and path[0] in ('crops', 'pest-management'):
            rows[href] = [title, href, 'Vegetable management']
        elif key == 'mid' and parsed.hostname == 'njaes.rutgers.edu' and '/commercial-veg-rec/' in parsed.path and parsed.path.endswith('.pdf'):
            rows[href] = [title, href, 'Vegetable management']
        elif key == 'mw' and same_site and parsed.path == '/guide':
            rows[url] = [name, url, 'Vegetable management']
        elif key == 'se' and title == 'View the Handbook' and parsed.path.lower().endswith('.pdf'):
            rows[href] = [name, href, 'Vegetable management']
        elif key == 'uc' and same_site and len(path) == 2 and path[0].lower() == 'agriculture':
            rows[href] = [title, href, 'Agricultural pest management']
    if len(rows) < minimum:
        raise ValueError(f'{key}: only {len(rows)} chapters at {url}')
    return dict(name=name, url=url, states=states.split(), checked=dt.datetime.now(dt.timezone.utc).date().isoformat(),
                items=sorted(rows.values(), key=lambda row: (row[0], row[1])))


def main():
    data = json.loads(DATA.read_text()) if DATA.exists() else {}
    failures = []
    for key in SOURCES:
        try:
            new = harvest(key)
            if key in data and len(new['items']) < 0.90 * len(data[key]['items']) and os.getenv('REVIEWED_CHANGE') != 'true':
                raise ValueError('Large chapter count decrease')
            data[key] = new
            print(key, len(new['items']), flush=True)
        except (ValueError, OSError, IndexError) as error:
            if key in data and isinstance(error, OSError):
                print(f"::warning::{key}: previous {data[key]['checked']} index retained ({error})", flush=True)
                data[key]['note'] = 'Last index retained after a source connection error'
            else:
                failures.append(key)
                print(key, error, file=sys.stderr, flush=True)
    DATA.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
    if failures:
        sys.exit('Previous chapter indexes retained for: ' + ', '.join(failures))


if __name__ == '__main__':
    main()
