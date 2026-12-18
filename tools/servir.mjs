import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'

const root = new URL('../demo/',import.meta.url)
const types = {'.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.txt':'text/plain; charset=utf-8','.woff':'font/woff','.webp':'image/webp'}
const files = new Map()
for(const folder of ['', 'img/', 'type/']){
  for(const entry of await readdir(new URL(folder,root),{withFileTypes:true})){
    if(entry.isFile() && Object.hasOwn(types,extname(entry.name))){
      files.set('/'+folder+entry.name,new URL(folder+entry.name,root))
    }
  }
}
const port=Number(process.env.ELEVA_PORT||4173)
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
  try{
    const key=decodeURIComponent(new URL(req.url,'http://127.0.0.1/').pathname)
    const asset=files.get(key==='/'?'/index.html':key)
    if(!asset){res.writeHead(404);res.end('Archivo inexistente');return}
    const bytes=await readFile(asset)
    res.writeHead(200,{'Content-Type':types[extname(asset.pathname)],'Content-Length':bytes.byteLength})
    res.end(req.method==='HEAD'?undefined:bytes)
  }catch{res.writeHead(400);res.end('No se pudo servir el archivo')}
})
server.on('error',error=>{
  console.error(error.code==='EADDRINUSE'?'Puerto ocupado. Elegí otro mediante ELEVA_PORT.':error.message)
  process.exitCode=1
})
server.listen(port,'127.0.0.1',()=>{
  const home='http://127.0.0.1:'+server.address().port+'/'
  console.log('Carta  '+home+'\nPanel  '+home+'#panel\nPara detener usá Ctrl+C')
})
