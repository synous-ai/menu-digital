const editsKey='etio:v1:menu'
const defaults=JSON.parse(JSON.stringify(products))
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let edits={}
function applyChanges(){
 try{edits=JSON.parse(localStorage.getItem(editsKey)||'{}')||{}}catch{edits={}}
 for (const p of products){
  const edit=edits[p.id]||{}
  Object.assign(p,defaults[p.n])
  p.hidden=edit.hidden===true
  if(edit.title)p.title=esc(edit.title)
  if(typeof edit.desc==='string')p.desc=edit.desc
  if(edit.price===null||Number.isSafeInteger(edit.price))p.price=edit.price
  if(/^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(edit.img))p.img=edit.img
 }
}
applyChanges()
const panelView=location.hash==='#panel'
window.addEventListener('hashchange',()=>{if(panelView!==(location.hash==='#panel'))location.reload()})
window.addEventListener('storage',e=>{if(e.key===editsKey)location.reload()})
function adminDemo(){
 const panel=document.createElement('section')
 panel.className='panel wrap'
 for (const child of document.body.children)if(child.tagName!=='DIALOG'&&child.id!=='toast')child.hidden=true
 document.body.prepend(panel)
 panel.innerHTML='<div class="row head"><div class="brand"><span class="mark"><img src="img/logo.webp" alt=""></span>Etiopía</div><a href="#catalog" class="pill">Ver carta</a></div><h1>Administrá tu carta</h1><p class="muted">Etiopía Pinamar · Productos y presentaciones</p><p class="note"><b>Panel de prueba.</b> Los cambios se guardan en este navegador y solo afectan a esta demo. Podés restaurar cada producto desde su ficha.</p><label class="row find">'+icon('Search')+'<input type="search" id="filteredit" aria-label="Filtrar artículos" placeholder="Buscá un producto para editar"></label><div id="edlist"></div>'
 const showEd=()=>{
  const matches=products.filter(p=>plain(p.title+' '+p.category+' '+defaults[p.n].title).includes(plain($('#filteredit').value.trim())))
  $('#edlist').innerHTML=matches.map(p=>'<button class="row editline" data-product="'+p.n+'">'+picture(p)+'<div><b>'+p.title+'</b><small>'+[p.category,vname(p.n),p.hidden?'Pausado':'',edits[p.id]?'Modificado':''].filter(Boolean).join(' · ')+'</small></div><strong>'+money(p.price)+'</strong>'+icon('ChevronRight')+'</button>').join('')||'<p>Sin coincidencias. Probá con otro nombre.</p>'
 }
 $('#filteredit').oninput=showEd
 showEd()
 $('#edlist').onclick=e=>{
  const b=e.target.closest('button[data-product]');if(!b)return
  const p=products[Number(b.dataset.product)], prev=edits[p.id]||{}
  show('<form class="pad edform"><h2 id="title">Editar producto</h2><small>'+p.category+' · '+(vname(p.n)||'Presentación del catálogo')+'</small><div class="row"><img class="edpic" src="'+p.img+'" alt="Imagen del producto"><label><span class="label">Cambiar foto</span><input id="photo" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG o WebP · hasta 1 MB</small></label></div><label><span class="label">Nombre</span><input id="ename" type="text" required maxlength="70" value="'+p.title+'"></label><label><span class="label">Precio en pesos argentinos</span><input id="eprice" class="pick" type="number" min="1" max="20000000" step="1" inputmode="numeric" value="'+(p.price??'')+'" placeholder="A consultar"><small>Dejá el importe vacío para solicitar una consulta.</small></label><label><span class="label">Descripción</span><textarea id="edesc" rows="3" maxlength="600">'+esc(p.desc)+'</textarea></label><label class="switch"><input type="checkbox" id="eactive" '+(p.hidden?'':'checked')+'>Permitir pedidos de esta opción</label><small role="alert" id="err"></small><button type="submit" class="pill wide">Guardar cambios</button><button type="button" class="pill subtle wide" id="restore">Restaurar original</button></form>',true)
  let photo=prev.img
  const err=$('#err'),f=$('.edform')
  $('#photo').onchange=async e=>{
   const image=e.target.files[0];if(!image)return
   if(!['image/jpeg','image/png','image/webp'].includes(image.type)||image.size>1000000){err.textContent='Elegí una foto JPG, PNG o WebP de hasta 1 MB.';e.target.value='';return}
   f.querySelector('[type=submit]').disabled=true
   try{const reader=new FileReader();const url=await new Promise((ok,fail)=>{reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(image)})
    const probe=new Image();probe.src=url;await probe.decode();photo=url;$('.edpic').src=photo;err.textContent=''
   }catch{err.textContent='No se pudo leer esa imagen.'}finally{f.querySelector('[type=submit]').disabled=false}
  }
  const write=(draft)=>{
   const fresh={...edits};if(!draft)delete fresh[p.id];else fresh[p.id]=draft
   try{localStorage.setItem(editsKey,JSON.stringify(fresh))}catch{err.textContent='El almacenamiento del navegador no está disponible o está lleno. Probá con una foto más chica.';return}
   applyChanges();showEd();dlg.close();notice(draft?'Cambios guardados en la demo':'Producto restaurado')
  }
  f.onsubmit=e=>{
   e.preventDefault()
   const name=$('#ename').value.trim()
   if(!name){err.textContent='Ingresá un nombre.';return}
   write({title:name,price:$('#eprice').value?Number($('#eprice').value):null,desc:$('#edesc').value.trim(),hidden:!$('#eactive').checked,img:photo})
  }
  $('#restore').onclick=()=>write(null)
 }
}
