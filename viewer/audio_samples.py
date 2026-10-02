"""Persistent voice/profile samples, independent of document preferences."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import uuid
import audio_settings
import audio_generations
import read_aloud
from storage import atomic_json, file_lock

REPO = 'samples'
PATH = 'voice-profile-bank-v1.md'
TEXT = 'La filosofía examina las razones de nuestras afirmaciones. Una distinción precisa permite comprender el argumento. Heráclito, Sócrates, Platón y Aristóteles invitan a leer con atención, sin confundir una pregunta con su respuesta.'

def describe(root, voice, profile):
    if not isinstance(voice,str) or not isinstance(profile,str) or voice not in audio_settings.VOICES or profile not in audio_settings.PROFILES:
        raise ValueError('Voz o perfil inválido')
    p = audio_settings.PROFILES[profile]
    config = dict(model=audio_settings.read(root)['effective']['model'], voice=voice,
                  profile=profile, profile_version=p['version'], instructions=p['instructions'], speed=1.0)
    ident = str(uuid.uuid5(uuid.NAMESPACE_URL, 'uba-sample:' + audio_settings.digest({**config, 'text': TEXT})))
    target = audio_generations.generation_dir(root, REPO, PATH, ident) / 'part-0001.mp3'
    return {**config, 'generation_id': ident, 'ready': target.is_file() and target.stat().st_size > 0}

def catalog(root):
    items = [describe(root,v,p) for v in audio_settings.VOICES for p in audio_settings.PROFILES]
    return {'items': items, 'total': len(items), 'ready': sum(i['ready'] for i in items), 'speed': 1}

def prepare(root, voice, profile):
    sample = describe(root, voice, profile)
    folder = audio_generations.generation_dir(root, REPO, PATH, sample['generation_id'])
    manifest = folder / 'manifest.json'
    with file_lock(manifest):
        if manifest.exists():
            audio_generations.read_manifest(root, REPO, PATH, sample['generation_id'])
        else:
            atomic_json(manifest, {**sample, 'version': 2, 'repo': REPO, 'path': PATH,
                                   'created_at': read_aloud._now(), 'chunks': [TEXT]})
        result = read_aloud.generate_part(root, REPO, PATH, Path(PATH), 0, generation_id=sample['generation_id'])
    if 'error' in result:
        return {**sample, 'error': result['error']}
    return {**sample, 'ready': True}

def audio(root, ident):
    audio_generations.read_manifest(root, REPO, PATH, ident)
    target = audio_generations.generation_dir(root, REPO, PATH, ident) / 'part-0001.mp3'
    if not target.is_file() or not target.stat().st_size:
        raise ValueError('Muestra no preparada')
    return target.read_bytes()

def prepare_all(root):
    pairs = [(v,p) for v in audio_settings.VOICES for p in audio_settings.PROFILES]
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(lambda pair: prepare(root,*pair), pairs))
    return {'ready': sum(r.get('ready',False) for r in results), 'total': len(results),
            'errors': [{k:r[k] for k in ('voice','profile','error')} for r in results if 'error' in r]}
