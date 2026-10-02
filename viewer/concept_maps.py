"""Bounded diagram data, never model-produced HTML/SVG."""
def validate_map(value):
    if value is None:
        return None
    if not isinstance(value, dict) or set(value) != {'nodes', 'edges'}:
        raise ValueError('El mapa debe tener nodes y edges')
    nodes, edges = value['nodes'], value['edges']
    if not isinstance(nodes, list) or not 1 <= len(nodes) <= 7 or not isinstance(edges, list) or len(edges) > 10:
        raise ValueError('Mapa: máximo 7 nodos y 10 relaciones')
    ids = set()
    for node in nodes:
        if not isinstance(node, dict) or set(node) != {'id','label'} or not isinstance(node['id'],str) or not 1 <= len(node['id']) <= 40 or node['id'] in ids or not isinstance(node['label'],str) or not 1 <= len(node['label'].strip()) <= 80:
            raise ValueError('Nodo inválido o duplicado')
        ids.add(node['id'])
    for edge in edges:
        if not isinstance(edge,dict) or set(edge) != {'from','to','label'} or not isinstance(edge['from'],str) or not isinstance(edge['to'],str) or edge['from'] not in ids or edge['to'] not in ids or not isinstance(edge['label'],str) or not 1 <= len(edge['label'].strip()) <= 64:
            raise ValueError('Relación inválida o nodo inexistente')
    return value

MAP_SCHEMA = {'type':'object','additionalProperties':False,'required':['markdown','concept_map'],'properties':{
    'markdown':{'type':'string'},'concept_map':{'anyOf':[{'type':'null'}, {'type':'object','additionalProperties':False,'required':['nodes','edges'],'properties':{
        'nodes':{'type':'array','items':{'type':'object','additionalProperties':False,'required':['id','label'],'properties':{'id':{'type':'string'},'label':{'type':'string'}}}},
        'edges':{'type':'array','items':{'type':'object','additionalProperties':False,'required':['from','to','label'],'properties':{'from':{'type':'string'},'to':{'type':'string'},'label':{'type':'string'}}}}}}]}}}
