"""Index citation metadata from applied crop protection journals."""
import concurrent.futures
import datetime as dt
import html
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
JOURNALS = {
    "trials": ("2155-9856", "Arthropod Management Tests", "https://academic.oup.com/amt", 5000),
    "weeds": ("0890-037X", "Weed Technology", "https://www.cambridge.org/core/journals/weed-technology", 2500),
    "planthealth": ("1535-1025", "Plant Health Progress", "https://apsjournals.apsnet.org/journal/php", 1000),
}
USER_AGENT = "Crop-and-Pesticide-Finder/1.0 (https://github.com/danieham-97/MergerWhat-sOnYourSeed)"


def harvest(key, previous):
    issn, name, publisher, minimum = JOURNALS[key]
    source = f"https://api.crossref.org/journals/{issn}/works"
    records = {}
    cursor = "*"
    while True:
        params = urlencode(dict(rows=1000, select="DOI,title,published,type", cursor=cursor))
        for attempt in range(4):
            try:
                with urlopen(Request(source + "?" + params, headers={"User-Agent": USER_AGENT}), timeout=70) as response:
                    page = json.load(response)["message"]
                break
            except OSError:
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)
        before = len(records)
        for item in page["items"]:
            doi = item["DOI"].lower()
            if item.get("type") != "journal-article" or not re.fullmatch(r"10\.\d+/[a-z0-9./_():;-]+", doi):
                continue
            if not item.get("title") or not item.get("published", {}).get("date-parts", [[]])[0]:
                continue
            title = html.unescape(re.sub("<[^>]+>", "", item["title"][0])).strip()
            if title and not re.search(r"^(?:WET |Weed Technology |Plant Health Progress )?(?:Volume .* )?(?:Cover and (?:Front|Back) Matter|Front Matter|Back Matter)$", title, re.I):
                records[doi] = [title, item["published"]["date-parts"][0][0], doi]
        if len(page["items"]) < 1000:
            break
        if len(records) == before:
            raise ValueError(f"{name}: Crossref pagination stalled")
        cursor = page["next-cursor"]
        time.sleep(1)
    if len(records) < minimum or (len(records) < 0.90 * len(previous) and os.getenv("REVIEWED_CHANGE") != "true"):
        raise ValueError(f"Incomplete {name} harvest")
    print(name, len(records), flush=True)
    return dict(name=name, publisher=publisher, source=source,
                items=sorted(records.values(), key=lambda r: (-r[1], r[0], r[2])))


def main():
    target = ROOT / "data/trials.json"
    previous = json.loads(target.read_text()) if target.exists() else {}
    jobs = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for key in JOURNALS:
            old = previous.get("journals", {}).get(key, {})
            if key == "trials" and not old:
                old = previous
            jobs[key] = pool.submit(harvest, key, old.get("items", []))
        journals = {key: job.result() for key, job in jobs.items()}
    new = dict(checked=dt.datetime.now(dt.timezone.utc).date().isoformat(), journals=journals)
    target.write_text(json.dumps(new, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
