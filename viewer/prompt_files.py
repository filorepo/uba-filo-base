"""Source-file prompt catalog and revisioned JSON/Markdown editing."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import config_store
import prompt_config
from storage import atomic_bytes, file_lock

DESCRIPTIONS = {
 'viewer_generate':'Define las acciones para generar explicaciones y comentarios sobre un texto.',
 'viewer_concepts':'Extrae y explica conceptos de los documentos de la materia.',
 'study_questions':'Genera preguntas de práctica y define cómo se evalúan las respuestas.',
 'super_guia':'Genera las preguntas y respuestas de la Super Guía según el programa.',
 'comment_generation':'Define la política compartida de generación de comentarios.',
 'learning':'Configura el aprendizaje, los perfiles de práctica y la evaluación oral.',
 'training':'Configura planes de estudio, simulacros y preguntas de comprensión durante el audio.',
 'read_aloud':'Define la voz, el perfil, la velocidad y las omisiones de nuevas lecturas en audio.',
 'CAMPUS_BIBLIOGRAFIA_PROMPT':'Organiza y verifica la bibliografía publicada en el campus de la materia.',
 'LECTURE_PROMPT':'Transforma una clase en apuntes estructurados para estudiar.',
 'SUMMARY_PROMPT':'Prepara resúmenes de los materiales de la materia.',
 'TRANSCRIPT_PROMPT':'Guía la transcripción y el procesamiento del contenido de una clase.',
 'EXAMPLE_EXAM_PROMPT':'Prepara y analiza ejemplos de examen para calibrar la práctica.',
 'LECTURE_SUBTITLES_QA_PROMPT':'Revisa la calidad de las transcripciones y los subtítulos de clases.',
 'READING_LIST_PROMPT':'Organiza las listas de lectura y su alcance por parcial.',
 'resumen-bib':'Guía la elaboración de resúmenes de bibliografía.',
}

def target(base, root, scope, rel):
    if scope not in ('subject','global'):raise ValueError('Ámbito inválido')
    owner=base if scope=='global' else root
    if not isinstance(rel,str) or '\\' in rel:raise ValueError('Ruta inválida')
    parts=PurePosixPath(rel).parts
    if not parts or parts[0]!='prompts' or any(p.startswith('.') for p in parts) or PurePosixPath(rel).is_absolute():raise ValueError('Sólo se editan archivos de prompts')
    path=owner.joinpath(*parts)
    if path.suffix.lower() not in ('.json','.md') or not path.resolve().is_relative_to((owner/'prompts').resolve()):raise ValueError('Archivo de prompt inválido')
    if any(p.is_symlink() for p in [owner/'prompts',path,*path.parents[:len(parts)-1]]):raise ValueError('No se editan enlaces simbólicos')
    if not path.is_file():raise ValueError('Prompt no encontrado')
    if path.stat().st_size>500_000:raise ValueError('Prompt demasiado grande (máximo 500 KB)')
    return path,owner

def inventory(base,root):
    items=[]
    owners=[('subject',root)] if root.resolve()!=base.resolve() else []
    owners.append(('global',base))
    for scope,owner in owners:
        directory=owner/'prompts'
        if not directory.is_dir() or directory.is_symlink():continue
        for file in sorted(directory.rglob('*')):
            if file.suffix.lower() not in ('.json','.md'):continue
            rel=file.relative_to(owner).as_posix()
            try:
                path,_=target(base,root,scope,rel)
                text=path.read_text(encoding='utf-8')
                description=DESCRIPTIONS.get(path.stem)
                if not description:
                    if path.suffix.lower()=='.json':
                        try:value=json.loads(text)
                        except ValueError:value={}
                        description=next((value.get(k) for k in ('description','descripcion') if isinstance(value,dict) and isinstance(value.get(k),str) and value[k].strip()),None)
                    else:
                        description=next((line.lstrip('# ').strip() for line in text.splitlines() if line.strip() and not line.startswith(('```','---','<!--'))),None)
                items.append({'path':rel,'scope':scope,'name':path.name,'description':(description or 'Instrucciones para trabajar con los materiales de estudio.')[:350],'format':path.suffix[1:].upper()})
            except (OSError,UnicodeError,ValueError):continue
    return {'items':items}

def read(base,root,scope,rel):
    path,_=target(base,root,scope,rel)
    with file_lock(path):
        raw=path.read_bytes()
        return {'path':rel,'scope':scope,'content':raw.decode('utf-8'),'base_revision':hashlib.sha256(raw).hexdigest(),'format':path.suffix[1:].upper()}

def save(base,root,body):
    scope,rel=body.get('scope'),body.get('path')
    path,owner=target(base,root,scope,rel)
    text=body.get('content')
    if not isinstance(text,str) or len(text.encode())>500_000:raise ValueError('Contenido requerido, máximo 500 KB')
    with file_lock(path):
        current=read(base,root,scope,rel)
        if body.get('base_revision')!=current['base_revision']:raise RuntimeError('El archivo cambió en otra pestaña o editor. Tu borrador se conserva; cargá la versión guardada para comparar.')
        if path.suffix.lower()=='.json':
            value=json.loads(text,parse_constant=lambda v:(_ for _ in ()).throw(ValueError('JSON no finito: '+v)))
            prompt_config.safe(value)
            if path.parent==owner/'prompts' and path.stem in prompt_config.SPECS:
                result=prompt_config.save(base,root,{'key':path.stem,'scope':scope,'content':text,'base_revision':current['base_revision']})
                return {**read(base,root,scope,rel),'changed':result['changed']}
        else:prompt_config.safe(text)
        if text==current['content']:return {**current,'changed':False}
        backup=owner/'.meta/.backups/prompt-files'/hashlib.sha256(rel.encode()).hexdigest()/(current['base_revision']+path.suffix)
        atomic_bytes(backup,path.read_bytes())
        atomic_bytes(path,text.encode('utf-8'))
        return {**read(base,root,scope,rel),'changed':True}
