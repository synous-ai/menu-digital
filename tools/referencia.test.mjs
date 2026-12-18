import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {runInNewContext, Script} from 'node:vm'

const file=path=>new URL('../'+path,import.meta.url)
const read=path=>readFileSync(file(path),'utf8')
const demo=read('demo/data.js')
const js=read('demo/app.js')
const products=JSON.parse(demo.split('const products=')[1].split(';\nconst strokes=')[0])
const base=JSON.parse(read('datos/etiopia.normalizado.json'))
const other=JSON.parse(read('datos/negocio-prueba.json'))
const subset=(a,b)=>{
  const i=js.indexOf(a), f=js.indexOf(b,i+1)
  assert(i>=0 && f>i,'Revisar el recorte de la función original '+a)
  return js.slice(i,f)
}
// Solo se ejecutan funciones puras de la referencia local, nunca archivos de importación.
function calculate(lines,cash){
  const bag=lines.map(id=>({n:products.find(p=>p.id===id).n,qty:1,opt:[]}))
  const source=[
    subset('const money=','const plain='),
    subset('const siblings=','const picture='),
    subset('const compute=','const pick='),
    subset('const labelFor=','function cart()'),
    subset('function message()','function preview()'),
    'JSON.stringify({editor:compute(),msg:message()})'
  ].join('\n')
  return JSON.parse(runInNewContext(source,{
    products,defaults:products,edits:{},bag,
    pick:{cash,date:'2030-01-01',time:'15:30',note:'Prueba interna'}
  },{timeout:1500}))
}
test('Los scripts de la demo son válidos y mantienen el modo de consulta',()=>{
  for(const f of ['app.js','data.js','panel.js'])new Script(read('demo/'+f))
  assert.doesNotMatch(js+read('demo/index.html'),/https:\/\/(wa\.me|api\.whatsapp\.com)\//)
})
test('53 registros con 48 precios, 5 consultas, 9 por encargo y 48 tarjetas',()=>{
  assert.equal(products.length,53)
  assert.equal(new Set(products.map(p=>p.id)).size,53)
  assert.equal(products.filter(p=>p.price!==null).length,48)
  assert.equal(products.filter(p=>p.price===null).length,5)
  assert.equal(products.filter(p=>p.order).length,9)
  assert.equal(new Set(products.map(p=>p.category)).size,9)
  assert.equal(products.filter(p=>p.options.length).length,4)
  assert.equal(products.length-base.suggested_groups.reduce((s,g)=>s+g.length-1,0),48)
})
test('Las referencias, categorías, imágenes y centavos coinciden con el catálogo',()=>{
  assert.equal(base.items.length,products.length)
  for(const [i,p] of products.entries()){
    const row=base.items.find(x=>x.external_id===p.id)
    assert.equal(p.n,i)
    assert.equal(row.image,p.img)
    assert.equal(row.category,p.category)
    assert.equal(row.title,p.title)
    assert.equal(row.price_cents,p.price===null?null:p.price*100)
    assert.equal(row.price_mode,p.price===null?'quote':'fixed')
    assert.equal(row.by_request,p.order)
    assert.equal(readFileSync(file('demo/'+row.image)).subarray(8,12).toString(),'WEBP')
  }
  assert.equal(readdirSync(file('demo/img')).length,54)
  assert(readFileSync(file('demo/'+base.logo)).length>0)
})
test('Pavlova con efectivo e importe sin descuento',()=>{
  const a=calculate(['pavlova'],true)
  assert.equal(a.editor.total,51300)
  assert.equal(a.editor.off,5700)
  assert.equal(calculate(['pavlova'],false).editor.total,57000)
  assert.match(a.msg,/51\.300/)
})
test('Pavlova y Chajá conservan el parcial y el importe pendiente',()=>{
  const {editor,msg}=calculate(['pavlova','torta-chaja'],true)
  assert.equal(editor.ask,1)
  assert.equal(editor.total,51300)
  assert.match(msg,/Parcial estimado/)
  assert.doesNotMatch(msg,/Total estimado/)
})
test('Una cotización sin precios evita ofrecer un importe de cero',()=>{
  const {msg}=calculate(['torta-chaja'],true)
  assert.match(msg,/precio a consultar/)
  assert.doesNotMatch(msg,/\$|Total estimado|Parcial estimado/)
})
test('El segundo catálogo tiene claves compartidas para probar aislamiento y carece de canal activo',()=>{
  assert.notEqual(base.slug,other.slug)
  assert.equal(other.items.length,5)
  assert(other.items.some(r=>products.some(p=>p.id===r.external_id&&p.price*100!==r.price_cents)))
  for(const sample of [other,base]){
    assert.equal(sample.status,'draft')
    assert.equal(sample.business.ordering_enabled,false)
    assert.equal(sample.business.whatsapp_verified,false)
  }
})
