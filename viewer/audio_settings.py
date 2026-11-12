"""Versioned future-generation preferences. Saving never contacts a provider."""
from __future__ import annotations
import hashlib
import json
import math
import os
from pathlib import Path
from storage import atomic_json, atomic_bytes, file_lock

CONFIG_REL=Path('prompts/read_aloud.json')
MODEL='gpt-4o-mini-tts-2025-12-15'
VOICES=['alloy','ash','ballad','coral','echo','fable','nova','onyx','sage','shimmer','verse','marin','cedar']
ACADEMIC='Read the supplied text faithfully in its original language. Use a clear, natural, unhurried academic narration. Do not add, summarize, or omit content. Pronounce names, Greek terms, and technical vocabulary carefully.'
PROFILES={
 'academic':{'label':'Académico actual','version':1,'instructions':ACADEMIC},
 'narrative':{'label':'Narrativo sobrio','version':1,'instructions':'Leé fielmente el texto suministrado en su idioma original, con una narración académica cercana y serena. Marcá mediante entonación los contrastes y los pasos de un argumento. Usá pausas naturales entre párrafos y ante distinciones importantes. Pronunciá cuidadosamente nombres propios y términos griegos. No agregues explicaciones, ejemplos, música, efectos ni palabras de enlace. No resumas ni omitas contenido: el texto ya fue preparado para la escucha.'},
 'low':{'label':'Grave pausado','version':1,'instructions':'Leé fielmente el texto en su idioma original. Usá un registro cómodo, bajo y sereno, con pausas naturales y articulación clara. No fuerces un timbre artificial. Conservá las negaciones y pronunciá cuidadosamente nombres y términos técnicos. No agregues, resumas ni omitas contenido.'},
 'warm_lecturer':{'label':'Docente cálido','version':1,'instructions':'Leé fielmente el texto suministrado en su idioma original, con español latinoamericano natural y una voz masculina de registro medio grave, cálida y resonante. Mantené un ritmo moderado y parejo, sin prisa. Explicá con serenidad y energía medida: hacé pausas breves entre ideas, marcá suavemente los contrastes y elevá apenas la entonación en preguntas retóricas. Articulá con claridad nombres y términos técnicos. Evitá la cadencia de locutor, la monotonía y la teatralidad. No agregues, resumas ni omitas contenido.'},
}
DEFAULT={'version':2,'model':MODEL,'voice':'cedar','speed':1.0,'profile':'academic','instructions':ACADEMIC,'extraction_version':2,'omissions':{'tables':True,'footnotes':True,'image_descriptions':False}}

def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,ensure_ascii=False).encode()).hexdigest()

def validate(value):
    if not isinstance(value,dict) or type(value.get('version')) is not int or value['version'] not in (1,2):raise ValueError('Configuración de audio inválida o versión no compatible')
    result={**DEFAULT,**value}
    if result['model'] not in (MODEL,'gpt-4o-mini-tts'):raise ValueError('Modelo TTS no habilitado para estos perfiles')
    if result['voice'] not in VOICES:raise ValueError('Voz inválida')
    if isinstance(result['speed'],bool) or not isinstance(result['speed'],(int,float)) or not math.isfinite(result['speed']) or not .25<=result['speed']<=4:raise ValueError('Velocidad de generación: 0.25 a 4')
    if not isinstance(result['profile'],str) or result['profile'] not in PROFILES:raise ValueError('Perfil inválido')
    if not isinstance(result['instructions'],str) or not result['instructions'].strip() or len(result['instructions'])>4000:raise ValueError('Instrucciones inválidas')
    if result['extraction_version']!=2:raise ValueError('Versión de extracción inválida para audios nuevos')
    omission=result['omissions']
    if not isinstance(omission,dict) or set(omission)!={'tables','footnotes','image_descriptions'} or any(type(v) is not bool for v in omission.values()):raise ValueError('Política de omisiones inválida')
    return result

def load(root):
    path=root/CONFIG_REL
    raw=path.read_bytes() if path.is_file() else None
    value=validate(json.loads(raw)) if raw is not None else dict(DEFAULT)
    return value,hashlib.sha256(raw if raw is not None else b'audio:absent').hexdigest()

def snapshot(value):return {key:value[key] for key in ('model','voice','speed','instructions','extraction_version','omissions')}

def effective_config(saved):
    effective=dict(saved);overrides={}
    for key,env in [('model','VIEWER_TTS_MODEL'),('voice','VIEWER_TTS_VOICE'),('speed','VIEWER_TTS_SPEED')]:
        raw=os.environ.get(env)
        if raw:
            try:value=float(raw) if key=='speed' else raw.strip()
            except ValueError:raise ValueError('Override de velocidad inválido')
            effective[key]=value;overrides[key]=env
    effective=validate(effective)
    return effective,overrides

def read(root):
    saved,revision=load(root);effective,overrides=effective_config(saved)
    return {'saved':saved,'effective':effective,'revision':revision,'config_hash':digest(snapshot(effective)),'overrides':overrides,'voices':VOICES,'profiles':PROFILES}

def save(root,body,revision):
    path=root/CONFIG_REL
    with file_lock(path):
        current,expected=load(root)
        if revision!=expected:raise RuntimeError('audio_settings_conflict')
        overrides=read(root)['overrides']
        if overrides:raise ValueError('Hay overrides de entorno activos; quitarlos antes de guardar ajustes efectivos')
        if not isinstance(body,dict):raise ValueError('Ajustes inválidos')
        chosen={**current,**body,'version':2}
        if not isinstance(chosen.get('profile'),str) or chosen.get('profile') not in PROFILES:raise ValueError('Perfil inválido')
        chosen['instructions']=PROFILES[chosen['profile']]['instructions']
        chosen['profile_version']=PROFILES[chosen['profile']]['version']
        chosen=validate(chosen)
        if path.exists():
            backup=root/'.meta/.backups/audio-settings'/(expected+'.json')
            if not backup.exists():atomic_bytes(backup,path.read_bytes())
        from config_store import write
        write(path,root,"read_aloud",chosen,expected,b"audio:absent")
        return read(root)
