"""One-off batch: canonical viewer persistence, OpenAI transport provided by sk."""
import sys, json, hashlib
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
sys.path.insert(0, "/Users/jcancela/Documents/education/uba-filo-base/viewer")
from sk.openai_client import responses_create
import concepts

ROOT = Path("/Users/jcancela/Documents/education/uba-12001-historia-filo-antigua")
PATHS = ["bibliografia/teorico-practico/kahn_acerca_de_la_lectura_de_heraclito.md","bibliografia/teorico/unidad_3/ficha_de_clase_gorgias_1_2026.md","bibliografia/teorico/unidad_3/ficha_de_clase_introduccion_a_la_sofistica_2026.md","bibliografia/teorico/unidad_3/ficha_de_clase_protagoras_i_2026.md","bibliografia/teorico/unidad_3/ficha_de_clase_protagoras_ii_2026.md","bibliografia/teorico/unidad_3/ficha_de_clase_gorgias_2_2026.md","bibliografia/teorico/unidad_2/seleccion_de_textos_preplatonicos_2_2026.md","bibliografia/teorico/unidad_4/canto_sperber_platon.md"]
def sk_json(system, user, *, schema_name, schema, timeout=240, max_output_tokens=5000, reasoning_effort=None):
    # sk supports JSON mode; validate the canonical schema locally as well.
    for attempt in range(3):
        try:
            raw = responses_create(system=system, user=user + "\n\nDevolvé únicamente un objeto JSON que cumpla este esquema: " + json.dumps(schema, ensure_ascii=False), json_object=True, timeout=timeout, max_output_tokens=max_output_tokens)
            data = json.loads(raw)
            expected=set(schema['properties']['concepts']['required'])
            if not isinstance(data,dict) or set(data)!={'concepts'} or not isinstance(data['concepts'],dict) or set(data['concepts'])!=expected or not all(isinstance(v,str) and v.strip() for v in data['concepts'].values()):
                raise ValueError('Respuesta incompatible con el esquema de conceptos')
            return data
        except (Exception, SystemExit) as exc:
            print("Reintentando lote; tipo de error: " + type(exc).__name__, flush=True)
            if attempt == 2:
                raise RuntimeError("Falló un lote después de tres intentos; checkpoint conservado.") from None
concepts.call_openai_json = sk_json
def run(rel):
    source=ROOT/rel
    before=hashlib.sha256(source.read_bytes()).hexdigest()
    side=concepts.annotation_path(ROOT,rel)
    existing=concepts.load_sidecar(side,rel)["annotations"]
    cfg,_=concepts.load_config(ROOT)
    print("INICIO "+rel,flush=True)
    result=concepts.generate_concepts(ROOT,rel,cfg)
    after=concepts.load_sidecar(side,rel)["annotations"]
    assert all(a in after for a in existing), "Anotación previa alterada"
    assert hashlib.sha256(source.read_bytes()).hexdigest()==before, "Fuente alterada"
    check=concepts.generate_concepts(ROOT,rel,cfg,dry_run=True)
    assert check["pending"]==0, "Cobertura incompleta"
    print("COMPLETO "+json.dumps(result,ensure_ascii=False),flush=True)
    return result
if __name__=="__main__":
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs={pool.submit(run,p):p for p in PATHS}
        failed=[]
        for job in as_completed(jobs):
            try: job.result()
            except Exception as exc:
                failed.append(jobs[job])
                print("FALLO "+jobs[job]+" "+type(exc).__name__,flush=True)
    print("FALLOS "+json.dumps(failed),flush=True)
    sys.exit(bool(failed))
