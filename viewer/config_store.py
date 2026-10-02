"""Shared byte revisions and reversible writes for prompt and audio settings."""
import hashlib,json
from storage import atomic_bytes,atomic_json,file_lock

def revision(path,absent=b'prompt:absent'):
    return hashlib.sha256(path.read_bytes() if path.is_file() else absent).hexdigest()

def write(path,root,key,value,base_revision,absent=b'prompt:absent'):
    with file_lock(path):
        expected=revision(path,absent)
        if expected!=base_revision:raise RuntimeError('La configuración cambió; recargá conservando el borrador')
        before=json.loads(path.read_text()) if path.is_file() else None
        comparable=lambda v:{k:x for k,x in (v or {}).items() if k!='config_version'}
        if before is not None and comparable(before)==comparable(value):return False
        if path.is_file():atomic_bytes(root/'.meta/.backups/prompt-config'/key/(expected+'.json'),path.read_bytes())
        value={**value,'config_version':(before or {}).get('config_version',0)+1}
        atomic_json(path,value);return True
