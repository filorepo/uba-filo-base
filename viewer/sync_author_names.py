#!/usr/bin/env python3
"""Refresh the local Spanish/English name index for Wikidata philosophers."""
from __future__ import annotations
import argparse
import html
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ENDPOINT = "https://query.wikidata.org/sparql"
SEP_CONTENTS = "https://plato.stanford.edu/contents.html"
PAGE = 2000


def query(offset: int) -> list[dict]:
    sparql = f'''SELECT ?item (SAMPLE(?es) AS ?name_es) (SAMPLE(?en) AS ?name_en)
      (GROUP_CONCAT(DISTINCT ?aes;separator="|") AS ?aliases_es)
      (GROUP_CONCAT(DISTINCT ?aen;separator="|") AS ?aliases_en) WHERE {{
      {{ SELECT DISTINCT ?item WHERE {{ ?item wdt:P106/wdt:P279* wd:Q4964182. }} ORDER BY ?item LIMIT {PAGE} OFFSET {offset} }}
      OPTIONAL {{ ?item rdfs:label ?es. FILTER(LANG(?es)="es") }}
      OPTIONAL {{ ?item rdfs:label ?en. FILTER(LANG(?en)="en") }}
      OPTIONAL {{ ?item skos:altLabel ?aes. FILTER(LANG(?aes)="es") }}
      OPTIONAL {{ ?item skos:altLabel ?aen. FILTER(LANG(?aen)="en") }}
    }} GROUP BY ?item ORDER BY ?item'''
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": sparql, "format": "json"})
    request = urllib.request.Request(url, headers={"User-Agent": "uba-filo-viewer/1.0 (local author name index)"})
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.load(response)["results"]["bindings"]


def normalized(value: str) -> str:
    import unicodedata
    return ''.join(c for c in unicodedata.normalize('NFD', value.casefold()) if not unicodedata.combining(c))


def sep_people(rows: list[dict]) -> list[dict]:
    request = urllib.request.Request(SEP_CONTENTS, headers={"User-Agent": "uba-filo-viewer/1.0 (local author name index)"})
    with urllib.request.urlopen(request, timeout=120) as response:
        source = response.read().decode("utf-8", "replace")
    entries = re.findall(r'<a\s+href="(entries/[^"#]+/)"><strong>(.*?)</strong></a>', source, re.I | re.S)
    by_name, by_alias = {}, {}
    for row in rows:
        by_name.setdefault(normalized(row["name"]), row)
        for value in [row["name"], *row.get("aliases", [])]:
            by_alias.setdefault(normalized(value), row)
    selected = {}
    for relative, raw_title in entries:
        title = re.sub(r'<[^>]+>', '', html.unescape(raw_title)).strip()
        canonical = title
        if ',' in title and not re.search(r'\b(?:ethics|logic|philosophy|theory|problem|paradox|argument|concept)\b', title, re.I):
            surname, given = [part.strip() for part in title.split(',', 1)]
            canonical = f"{given} {surname}".strip()
        candidates = [canonical, title]
        row = next((by_name.get(normalized(value)) for value in candidates if by_name.get(normalized(value))), None)
        if not row:
            row = next((by_alias.get(normalized(value)) for value in candidates if by_alias.get(normalized(value))), None)
        if not row:
            continue
        value = dict(row)
        value["name"] = row["name"]
        value["aliases"] = list(dict.fromkeys([*row.get("aliases", []), title, canonical]))[:40]
        value["sep_url"] = "https://plato.stanford.edu/" + relative
        selected[row["qid"]] = value
    return sorted(selected.values(), key=lambda row: normalized(row["name"]))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=Path("carrera/author_names.json"))
    parser.add_argument("--sep-from-existing", action="store_true", help="Filter the current Wikidata index through the SEP contents without redownloading Wikidata")
    args = parser.parse_args()
    if args.sep_from_existing:
        rows = json.loads(args.output.read_text(encoding="utf-8"))["items"]
    else:
        rows, offset = [], 0
        while True:
            page = query(offset)
            for item in page:
                value = lambda key: item.get(key, {}).get("value", "").strip()
                qid = value("item").rsplit("/", 1)[-1]
                name_es, name_en = value("name_es"), value("name_en")
                name = name_es or name_en
                if not name:
                    continue
                aliases = [name_es, name_en, *value("aliases_es").split("|"), *value("aliases_en").split("|")]
                aliases = list(dict.fromkeys(alias for alias in aliases if alias and alias != name))[:40]
                rows.append({"qid": qid, "name": name, "aliases": aliases})
            print(f"{offset + len(page)} entidades consultadas; {len(rows)} nombres utilizables", flush=True)
            if len(page) < PAGE:
                break
            offset += PAGE
            time.sleep(.15)
    rows = sep_people(rows)
    payload = {"version": 1, "source": "Stanford Encyclopedia of Philosophy", "source_url": SEP_CONTENTS, "scope": "person entries matched to Wikidata philosopher identities", "items": rows}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix(".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temporary.replace(args.output)
    print(f"Guardado {args.output} ({len(rows)} identidades)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
