import json, os, tempfile, unittest, zipfile
from pathlib import Path
from preparar_catalogo import prepare,price_cents

class TestImport(unittest.TestCase):
    def test_money(self):
        self.assertEqual(price_cents('$ 57.000,00'),5700000)
        self.assertEqual(price_cents('ARS 1.200,5'),120050)
        self.assertEqual(price_cents(210),21000)
        self.assertIsNone(price_cents(None))
    def test_invalid(self):
        for x in ['USD 5','-1','0','1.21','1,234.50',1.2,False]:
            with self.assertRaises(ValueError): price_cents(x)
    def scenario(self,items,extra=None,slug='prueba'):
        with tempfile.TemporaryDirectory() as t:
            zf=Path(t)/'in.zip'
            with zipfile.ZipFile(zf,'w') as z:
                z.writestr('demo/items.json',json.dumps({'items':items}))
                if extra:z.writestr(extra,'test')
            out=Path(t)/'out'
            stat=prepare(zf,out,slug)
            doc=json.loads((out/'catalogo.json').read_text('utf-8'))
            with self.assertRaises(ValueError): prepare(zf,out,slug)
            return stat,doc
    def test_review(self):
        s,d=self.scenario([{'id':'x','title':'Torta','price':'$ 57.000,00','description':'SOLO POR PEDIDO'},
                           {'id':'y','title':'Torta','price':'-1'}])
        self.assertEqual((s['fixed'],s['quote'],s['by_request'],s['photos']),(1,1,1,0))
        self.assertIn('possible_variant',d['items'][0]['review'])
        self.assertIn('price_invalid',d['items'][1]['review'])
        self.assertEqual(d['status'],'draft')
        self.assertFalse(d['business']['ordering_enabled'])
    def test_repeat(self):
        with self.assertRaises(ValueError):self.scenario([{'id':'x'},{'id':'x'}])
    def test_unsafe_paths(self):
        # On Windows zipfile rewrites os.sep ('\\') to '/' when writing and reading,
        # so a backslash name can never reach prepare() there; only test it elsewhere.
        names=['../abc','/abc','a/../../b','D:/abc']+([] if os.sep=='\\' else ['a\\b'])
        for name in names:
            with self.assertRaises(ValueError):self.scenario([{'id':'x'}],extra=name)
            with self.assertRaises(ValueError):self.scenario([{'id':'x','image':name}])
    def test_invalid_slug(self):
        with self.assertRaises(ValueError): self.scenario([{'id':'x'}],slug='../abc')
    def test_photo_rejected(self):
        s,d=self.scenario([{'id':'x','image':'xx.jpg'}],extra='demo/xx.jpg')
        self.assertIsNone(d['items'][0]['image'])
        self.assertEqual(s['photos'],0)
if __name__=='__main__': unittest.main()
