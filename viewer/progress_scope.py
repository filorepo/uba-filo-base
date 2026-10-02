"""Pure, conservative reading coverage. Personal state never certifies learning."""
from collections import Counter
READ={'Leído','Aprendido','Incorporado'}
def coverage(manifest,progress,scopes=None):
    items=(manifest or {}).get('items',[]);scopes=scopes or {};seen=set();distribution=Counter();required=read=missing=omitted=optional=unknown=unverified=0
    for i,item in enumerate(items):
        ident=item.get('item_id') or ((item.get('path'),item.get('scope_ref')) if item.get('path') else ('missing',i))
        if ident in seen:continue
        seen.add(ident)
        scoped=bool(item.get('scope_ref'))
        saved=scopes.get(item.get('item_id'),{}) if scoped else progress.get(item.get('path'),{})
        state=saved.get('state','Sin registrar' if scoped else 'Por leer');distribution[state]+=1
        requirement=item.get('requirement','unknown')
        confirmed=item.get('scope_confirmed',manifest.get('scope_confirmed',False) if manifest else False) is True
        provenance=item.get('provenance') or (manifest or {}).get('provenance')
        if requirement=='optional':optional+=1;continue
        if requirement!='required' or not confirmed or not provenance:unknown+=1;continue
        required+=1;missing+=not bool(item.get('path'));omitted+=state=='Omitido'
        if scoped and not saved:unverified+=1
        if item.get('path') and state in READ:read+=1
    return {'required':required,'read':read,'missing':missing,'omitted':omitted,'optional':optional,'unknown':unknown,'unverified_scopes':unverified,'percent':100*read/required if required and not unverified else None,'distribution':dict(distribution),'note':'Estados personales. Los recortes sin estado propio no heredan el del documento completo.'}
