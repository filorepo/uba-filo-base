import json
import http.client
import tempfile
import threading
import unittest
from pathlib import Path
from http.server import ThreadingHTTPServer
from unittest.mock import patch
import resources
import serve

class ResourceOrderTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name).resolve();(self.root/'resumenes').mkdir()
        (self.root/'resumenes/README.md').write_text('# Recursos\n')
        for name in ('alpha','beta','gamma'):(self.root/f'resumenes/{name}.md').write_text('# '+name+'\n')
        self.initial=resources.catalog(self.root)
        self.ids=[i['id'] for i in self.initial['items']]
    def body(self,ids=None,revision=None):
        return {'repo':'test','action':'reorder','base_revision':revision or self.initial['revision'],'ids':ids if ids is not None else list(reversed(self.ids))}
    def test_order_persists_without_registering_or_rewriting_sources(self):
        before={p.name:p.read_bytes() for p in (self.root/'resumenes').iterdir()}
        result=resources.reorder(self.root,self.body())
        self.assertEqual(result['order'],list(reversed(self.ids)))
        self.assertEqual(resources.catalog(self.root)['order'],result['order'])
        self.assertEqual(resources.stored(self.root)['items'],[])
        self.assertEqual(before,{p.name:p.read_bytes() for p in (self.root/'resumenes').iterdir()})
        self.assertNotEqual(result['revision'],self.initial['revision'])
    def test_conflict_invalid_ids_and_changed_derived_inventory_do_not_write(self):
        for ids in (None,'invalid',[self.ids[0]]*3,[{},*self.ids],['unknown',*self.ids[1:]]):
            body=self.body();body['ids']=ids
            with self.assertRaises((ValueError,RuntimeError)):resources.reorder(self.root,body)
        self.assertFalse((self.root/resources.REL).exists())
        (self.root/'resumenes/new.md').write_text('# New')
        with self.assertRaises(RuntimeError):resources.reorder(self.root,self.body())
        (self.root/'resumenes/new.md').unlink()
        saved=resources.reorder(self.root,self.body())
        with self.assertRaises(RuntimeError):resources.reorder(self.root,self.body(self.ids))
        self.assertEqual(resources.catalog(self.root)['revision'],saved['revision'])
    def test_repeated_order_is_noop_and_changes_back_up_metadata(self):
        first=resources.reorder(self.root,self.body())
        same=resources.reorder(self.root,self.body(first['order'],first['revision']))
        self.assertEqual(first['revision'],same['revision'])
        resources.reorder(self.root,self.body(self.ids,first['revision']))
        backup=self.root/'.meta/.backups/resources'/(first['revision']+'.json')
        self.assertEqual(json.loads(backup.read_text())['order'],first['order'])
    def test_new_resources_and_deletions_preserve_order_metadata(self):
        saved=resources.reorder(self.root,self.body())
        new=resources.save(self.root,{'base_revision':saved['revision'],'mode':'markdown','item':{'title':'Nuevo','path':'resumenes/new.md'}})
        self.assertEqual(new['order'],saved['order'])
        item=new['items'][0]
        removed=resources.remove(self.root,{'id':item['id'],'base_revision':new['revision'],'files':item['deletion_files'],'confirm':True})
        self.assertEqual(removed['order'],saved['order'])
    def test_http_reorder_and_reload_use_revisioned_endpoint(self):
        repos={'test':{'id':'test','exists':True,'root':self.root}}
        with patch.object(serve,'repo_map',return_value=repos):
            server=ThreadingHTTPServer(('127.0.0.1',0),serve.ViewerHandler)
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            try:
                conn=http.client.HTTPConnection(*server.server_address)
                conn.request('POST','/api/resources',json.dumps(self.body()),{'Content-Type':'application/json'})
                response=conn.getresponse();self.assertEqual(response.status,200);saved=json.loads(response.read())
                conn.request('GET','/api/resources?repo=test');response=conn.getresponse()
                self.assertEqual(json.loads(response.read())['order'],saved['order'])
                conn.request('POST','/api/resources',json.dumps(self.body()),{'Content-Type':'application/json'})
                response=conn.getresponse();self.assertEqual(response.status,409);response.read();conn.close()
            finally:server.shutdown();server.server_close();thread.join()
