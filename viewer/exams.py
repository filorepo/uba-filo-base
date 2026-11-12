"""Exam navigation derives from existing tags, manifests and dates."""
from pathlib import Path
import json
from datetime import date as CalendarDate
from content_tags import load_store
from home import load_exams,load_example_exams
import reading_list
import academic_grades

def catalog(root):
    tags=load_store(root).get('tags',[]);ids={i['id'] for i in tags if i.get('examen')}
    folder=root/'examenes'
    if folder.is_dir():ids.update(p.parent.name for p in folder.glob('*/lecturas.json'))
    dates=load_exams(root);examples=load_example_exams(root)
    ids.update(i.get('category') for i in examples if i.get('category') and i['category']!='otros')
    items=[]
    grades=academic_grades.load(root)['items']
    for ident in sorted(ids):
        tag=next((t for t in tags if t['id']==ident),{})
        reading=reading_list.catalog(root,ident)
        date=next((d for d in dates if any(label and label.lower()==str(d.get('instance','')).lower() for label in (ident.replace('_',' '),tag.get('label'),tag.get('name'),tag.get('examen')))),{})
        result=academic_grades.match_evaluation(grades,[date.get('instance'),ident.replace('_',' '),tag.get('label'),tag.get('name'),tag.get('examen')],date.get('kind'))
        items.append({'id':ident,'label':tag.get('label') or tag.get('name') or ident.replace('_',' ').title(),'reading':reading,'has_tag':bool(tag),'date':date,'academic_result':result})
    dated=sorted((i for i in items if i.get('date',{}).get('date')),key=lambda i:i['date']['date'])
    ungraded=[i for i in items if not (i.get('academic_result') or {}).get('graded')]
    upcoming=[i for i in dated if i in ungraded and i['date']['date']>=CalendarDate.today().isoformat()]
    undated=[i for i in ungraded if not i.get('date',{}).get('date')]
    active=(upcoming[0] if upcoming else undated[0] if undated else dated[-1] if dated else items[0] if items else {}).get('id')
    return {'items':items,'examples':examples,'default_exam_id':active}
