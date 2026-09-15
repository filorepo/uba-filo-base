"""Scoped invocation of the canonical generator; never edits source Markdown."""
import sys
import json
import hashlib
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE / 'viewer'))
import concepts as c

ROOT = BASE.parent / 'uba-12001-historia-filo-antigua'
JOBS = [
 ('bibliografia/teorico-practico/canto_sperber_y_brisson_819_a_826.md', []),
 ('bibliografia/teorico/unidad_3/2012_ps_capitulo_vii.md', []),
 ('bibliografia/teorico/unidad_1/bibliografia_sobre_periodizacion_brisson.md', []),
 ('bibliografia/teorico/externos/marcel_detienne/los_maestros_de_la_verdad_en_la_grecia_arcaica.md', [(18,38),(142,146)]),
 ('bibliografia/teorico/externos/la_bestia_equilatera_editorial/la_palabra_y_la_ciudad_retorica_y_politica_en_la_grecia_antigua.md', [(129,150)]),
 ('bibliografia/practica/secundario/bravo_f_2009_la_distincion_entre_doxa_y_episteme_del_menon_a_la_republica.md', []),
]
index = int(sys.argv[1])
rel, ranges = JOBS[index]
source = ROOT / rel
original_extract = c.extract_paragraphs

def scoped_extract(text, min_chars=2):
    all_items = original_extract(text, min_chars)
    if not ranges:
        return all_items
    soup = c.BeautifulSoup(c.markdown.markdown(text, extensions=['extra','sane_lists']), 'html.parser')
    counts, allowed, pages_seen = {}, set(), set()
    page = None
    for node in soup.find_all('p'):
        quote = node.get_text('', strip=False).strip()
        if 'ocr-page' in (node.get('class') or []):
            page = int(quote)
            pages_seen.add(page)
            continue
        if len(quote) < min_chars or quote.isdigit():
            continue
        counts[quote] = counts.get(quote, 0) + 1
        if page is not None and any(lo <= page <= hi for lo, hi in ranges):
            allowed.add(c.paragraph_id(quote, counts[quote]))
    expected = {p for lo, hi in ranges for p in range(lo, hi + 1)}
    assert expected <= pages_seen, expected - pages_seen
    selected = [item for item in all_items if item['id'] in allowed]
    assert selected and len(selected) == len(allowed)
    return selected

c.extract_paragraphs = scoped_extract
config, _ = c.load_config(ROOT)
sidecar = c.annotation_path(ROOT, rel)
backup = BASE / 'tmp' / 'concepts-20260914' / f'{index}.before.json'
instruction = ('Conceptualizar sólo los párrafos seleccionados de las páginas del Markdown ' + str(ranges) + '. ' if ranges else '') + 'Ante errores de OCR, no inventar nombres ni reconstruir citas inciertas. Si un fragmento es una referencia bibliográfica, conservar su función sin atribuirle una tesis no expresada.'
dry = '--dry-run' in sys.argv
if not dry:
    backup.parent.mkdir(parents=True, exist_ok=True)
    if not backup.exists():
        c.atomic_write(backup, {'sha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'sidecar': c.load_sidecar(sidecar, rel)})
    # Re-read at final write: preserve edits made in the viewer during API calls.
    atomic = c.atomic_write
    def preserving_write(path, payload):
        if path == sidecar:
            current = c.load_sidecar(path, rel)
            before = json.loads(backup.read_text())['sidecar']['annotations']
            old_ids = {a.get('id') for a in before}
            current_quotes = {a.get('source_quote') or a.get('quote') for a in current['annotations'] if a.get('type') == 'concept'}
            new = [a for a in payload['annotations'] if a.get('id') not in old_ids and (a.get('source_quote') or a.get('quote')) not in current_quotes]
            payload = dict(current, annotations=current['annotations'] + new)
        atomic(path, payload)
    c.atomic_write = preserving_write
result = c.generate_concepts(ROOT, rel, config, instruction=instruction, dry_run=dry)
print(json.dumps(dict(result, pages=ranges), ensure_ascii=False))
