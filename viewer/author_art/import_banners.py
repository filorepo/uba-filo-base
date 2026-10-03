"""Copy the original numbered author banner PNGs from Downloads/bgs."""
from pathlib import Path
from shutil import copy2

SOURCE = Path('/Users/jcancela/Downloads/bgs')
DEST = Path(__file__).resolve().parents[1] / 'static' / 'author_banners'
IDS = [
    'alcmeon-de-crotona', 'anaximandro', 'anaxagoras', 'anaximenes',
    'antistenes', 'aristipo-de-cirene', 'aristofanes', 'aristoteles',
    'arquitas-de-tarento', 'critias', 'democrito', 'diogenes-de-apolonia',
    'empedocles', 'epicuro', 'espeusipo', 'euclides-de-megara',
    'eudoxo-de-cnido', 'filolao', 'gorgias', 'hesiodo', 'heraclito',
    'herodoto', 'homero', 'hipaso-de-metaponto', 'hipias-de-elide',
    'isocrates', 'jenofonte', 'jenofanes', 'licofron', 'meliso-de-samos',
    'leucipo', 'parmenides', 'pindaro', 'pitagoras', 'platon',
    'prodico-de-ceos', 'protagoras', 'simonides-de-ceos', 'solon',
    'socrates', 'trasimaco-de-calcedonia', 'teofrasto', 'tales',
    'tucidides', 'zenon-de-elea',
]
assert len(IDS) == 45 and len(set(IDS)) == 45
DEST.mkdir(parents=True, exist_ok=True)
for number, ident in enumerate(IDS, 1):
    matches = list(SOURCE.glob(f'*-{number}.png'))
    if len(matches) != 1:
        raise RuntimeError(f'Expected one banner #{number}, found {len(matches)}')
    copy2(matches[0], DEST / f'{ident}.png')
    print(f'{number:02d} {ident}')
