
const $=s=>document.querySelector(s)
const icon=k=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[k]||''}</svg>`
document.querySelectorAll('i[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const txt=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const money=n=>n==null?'Consultar precio':'$'+new Intl.NumberFormat('es-AR',{maximumFractionDigits:0}).format(n)
const plain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const read=(key)=>{try{return JSON.parse(localStorage.getItem('etio:v1:'+key))||[]}catch{return []}}
const save=(key,val)=>{try{localStorage.setItem('etio:v1:'+key,JSON.stringify(val))}catch{}}
let list=products.slice(), favorites=new Set(read('likes')), bag=read('bag').filter(l=>products[l.n]&&!products[l.n].hidden&&l.qty>0&&Array.isArray(l.opt)), slide=0,cat='Todo',favOnly=false,qty=1,timer
const dlg=$('#modal'), grid=$('#grid'), results=$('#results')
const nav=[['Todo','LayoutGrid'],['Tortas','Cake'],['Tartas','ChartPie'],['Porciones','CakeSlice'],['Boxes','Gift'],['Cuadrados','Grid2X2'],['Alfajores','Cookie'],['Budines','Sandwich'],['Clásicos','Croissant'],['Postres','IceCreamBowl']]
const highlights=[
[6,'Cheesecake<br>de frutos rojos','Para compartir','Sun'],
[27,'Box<br>desayuno','Para regalar','Coffee'],
[8,'Torta<br>Rogel','Solo por encargo','CakeSlice']]
const layout=[7,4,2,27,6,47,30,0,5,22,29,35,51,15,8,9,40,1,12,21,28]
list.sort((a,b)=>(layout.indexOf(a.n)<0?100:layout.indexOf(a.n))-(layout.indexOf(b.n)<0?100:layout.indexOf(b.n)))
const siblings={3:[3,33],5:[5,31],32:[34,32],37:[37,43],41:[41,44]}
const subIds=new Set([33,31,34,43,44])
const family=n=>Number(Object.keys(siblings).find(k=>siblings[k].includes(n))??n)
const vname=n=>({3:'16 cm',5:'16 cm',31:'Medida a consultar',33:'Medida a consultar',32:'Por encargo · medida a consultar',34:'Medida a consultar',37:'20D · por encargo',43:'Medida a consultar',41:'Por encargo · medida a consultar',44:'Medida a consultar'}[n]||products[n].format)
const picture=p=>`<img src="${p.img}" alt="${txt(p.title)}" loading="lazy" style="object-position:50% ${p.n===30?'48%':p.n===4?'67%':'58%'}">`
function renderSlide(){
 const [n,label,b,k]=highlights[slide],p=products[n]
 $('#heroart').innerHTML=`<img fetchpriority="high" src="${p.img}" alt="${p.title}" style="object-position:50% ${[69,56,62][slide]}%">`
 $('#heroart').dataset.do='item';$('#heroart').dataset.id=n
 $('#heroText').innerHTML=`<div class="eyebrow row">${icon(k)}${b}</div><h1>${edits[p.id]?.title&&p.title!==defaults[n].title?p.title:label}</h1><div class="row heroactions"><button class="pill" data-do="item" data-id="${n}">Ver producto</button><b>${p.hidden?'Pausado':money(p.price)}</b></div>`
 $('#dots').innerHTML=highlights.map(([n],i)=>`<button data-do="slide" data-id="${i}" aria-label="Ver ${products[n].title}" aria-current="${i===slide}"><span></span></button>`).join('')
}
function filterbar(){
 $('#cats').innerHTML=nav.map(([name,ic])=>`<button class="cat" aria-pressed="${cat===name}" data-do="filter" data-val="${name}">${icon(ic)}${name}</button>`).join('')
}
function showGrid(){
 let q=plain($('#q').value.trim())
 const match=list.filter(p=>!subIds.has(p.n)&&(!favOnly||favorites.has(p.n))&&(cat==='Todo'||cat===p.category)&&(siblings[p.n]||[p.n]).some(i=>{const v=products[i];return plain([v.title,v.category,v.desc,v.format,v.order?'por encargo':'',v.options.flat(2).join(' ')].join(' ')).includes(q)}))
 const order=$('#ordering').value
 $('#sortText').textContent=$('#ordering').selectedOptions[0].text
 const activeFor=p=>(siblings[p.n]||[p.n]).map(n=>products[n]).filter(v=>!v.hidden)
 const minPrice=p=>{const available=activeFor(p).map(v=>v.price).filter(v=>v!=null);return available.length?Math.min(...available):null}
 if(order==='alpha')match.sort((a,b)=>a.title.localeCompare(b.title,'es'))
 else if(order!=='popular')match.sort((a,b)=>minPrice(a)==null?(minPrice(b)==null?0:1):minPrice(b)==null?-1:(minPrice(a)-minPrice(b))*(order==='high'?-1:1))
 results.textContent=match.length+' productos'
 $('#heading').textContent=favOnly?'Mis favoritos':q?'Resultados':'Nuestro catálogo'
 $('#favdot').hidden=!favorites.size
 $('[data-do=favorites]').classList.toggle('liked',favOnly)
 grid.innerHTML=match.map(p=>`<article class="item"><div class="pict">${picture(p)}<button class="round ${favorites.has(p.n)?'liked':''}" data-do="like" data-id="${p.n}" aria-pressed="${favorites.has(p.n)}" aria-label="Favorito · ${p.title}">${icon('Heart')}</button>${!activeFor(p).length?'<span class="tag">Pausado</span>':p.order&&(!siblings[p.n]||siblings[p.n].every(i=>products[i].order))?`<span class="tag">${icon('Clock3')}Por encargo</span>`:''}</div><div class="cardinfo"><h3><button data-do="item" data-id="${p.n}">${p.title}</button></h3><small>${siblings[p.n]?'Ver opciones':p.format||p.category}</small><div class="cost">${siblings[p.n]&&minPrice(p)!=null?'Desde ':''}${activeFor(p).length?money(minPrice(p)):'Sin disponibilidad'}</div><button class="add" aria-label="Elegir ${p.title}" data-do="item" data-id="${p.n}">${icon('Plus')}</button></div></article>`).join('')||`<div class="empty">${icon(favOnly?'Heart':'Search')}<h3>${favOnly&&!favorites.size?'Todavía no guardaste favoritos':'No encontramos productos'}</h3><p>${favOnly&&!favorites.size?'Tocá el corazón en los productos que te gustan.':'Probá con otra categoría o buscá por sabor.'}</p><button class="pill" data-do="reset">Ver todo</button></div>`
}
function clearFilter(){cat='Todo';favOnly=false;$('#q').value='';$('#finder').hidden=true;filterbar();$('#cats').scrollLeft=0}
const go=()=>$('#catalog').scrollIntoView({block:'start'})
const closeBtn='<button type="button" class="round hide" aria-label="Cerrar" data-do="close">'+icon('X')+'</button>'
function show(html,sm=false){
 dlg.className=sm?'sheet':''
 dlg.innerHTML=closeBtn+html
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
}
function step(q,i=''){
 return `<div class="step ${i!==''?'mini':''}"><button type="button" aria-label="Quitar una unidad" data-do="less" data-line="${i}" ${q<=1?'disabled':''}>${icon('Minus')}</button><b>${q}</b><button type="button" data-do="more" aria-label="Sumar una unidad" data-line="${i}" ${q>=99?'disabled':''}>${icon('Plus')}</button></div>`
}
function product(n){
 const p=products[n], variants=siblings[family(n)]
 show(`<div class="detail"><div class="poster">${picture(p)}</div><form class="details" id="detail"><div class="row eyebrow">${p.category}${p.format&&!variants?' · '+p.format:''}</div><h2 id="title">${p.title}</h2>
 <div class="bigprice">${money(p.price)}</div>${p.order?`<span class="tag">${icon('Clock3')}Solo por encargo</span>`:''}
 ${p.desc?`<p class="desc">${txt(p.desc)}</p>`:''}
 ${variants?`<label><span class="label">Presentación</span><select id="variant" class="pick">${variants.map(i=>`<option value="${i}" ${i===n?'selected':''}>${vname(i)} · ${money(products[i].price)}</option>`).join('')}</select></label>`:''}
 ${p.options.map(([name,opts],j)=>`<label><span class="label">${name}</span><select required class="pick" name="opt${j}"><option value="">Elegí una opción</option>${opts.map(o=>`<option>${o}</option>`).join('')}</select></label>`).join('')}
 ${p.n===27?'<small>Variedades de alfajores sujetas a disponibilidad.</small>':''}
 ${p.hidden?'<div class="note">Esta presentación está pausada.</div>':''}<div class="row"><div id="qty">${step(qty)}</div><button class="pill buy" type="submit" ${p.hidden?"disabled":""}>${p.hidden?'Pausado':p.price?'Agregar al pedido':'Sumar consulta'}</button></div></form></div>`)
 if(variants)$('#variant').onchange=e=>product(+e.target.value)
 $('#detail').onsubmit=e=>{
  e.preventDefault()
  if(p.hidden)return; const f=new FormData(e.target), opt=p.options.map(([label],i)=>label+' · '+f.get('opt'+i))
  const prev=bag.find(l=>l.n===n&&JSON.stringify(l.opt)===JSON.stringify(opt))
  if(prev){if(prev.qty+qty>99){$('#qty').setAttribute('title','Máximo de 99 unidades');$('#detail .buy').textContent='Máximo 99 en total';return}prev.qty+=qty}else bag.push({n,qty,opt})
  updateCart();dlg.close();notice(p.title+' · agregado al pedido')
 }
}
const compute=()=>{
 let sum=0,n=0,ask=0;for(const l of bag){n+=l.qty;const p=products[l.n];if(p.price==null)ask+=l.qty;else sum+=l.qty*p.price}
 const off=pick.cash?Math.round(sum*.10):0
 return {sum,n,ask,off,total:sum-off}
}
const pick={date:'',time:'',cash:false,note:''}
function notice(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('show'),1900)}
function updateCart(){
 save('bag',bag)
 const {n,total,ask}=compute()
 $('#count').textContent=n;$('#floatcart').hidden=n===0
 $('#floatcart').innerHTML=icon('ShoppingBag')+`Ver pedido (${n}) <b>${ask?'Consultar':money(total)}</b>`
}
function totals(){
 const {sum,ask,off,total}=compute()
 return `${sum?`<div class="row"><span>Subtotal${ask?' con precio':''}</span><b>${money(sum)}</b></div>${off?`<div class="row saving"><span>10% en efectivo</span><b>−${money(off)}</b></div>`:''}<div class="row total"><b>${ask?'Parcial estimado':'Total estimado'}</b><b>${money(total)}</b></div>`:''}${ask?`<div class="note">${ask} ${ask===1?'unidad con precio pendiente':'unidades con precio pendiente'}. El local te confirmará el total.</div>`:''}`
}
function nowBA(){const d=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).reduce((m,v)=>({...m,[v.type]:v.value}),{});return [d.year+'-'+d.month+'-'+d.day,d.hour+':'+d.minute]}
const labelFor=n=>(edits[products[n].id]?.title||defaults[n].title)+(vname(n)?' · '+vname(n):'')
function cart(){
 if(!bag.length){show(`<div class="pad empty">${icon('ShoppingBag')}<h2 style="padding:0;margin-top:14px" id="title">Tu pedido está vacío</h2><p>Elegí algo rico para empezar.</p><button class="pill" data-do="reset">Explorar catálogo</button></div>`,true);return}
 const pos=dlg.scrollTop
 show(`<form class="pad" id="formcart"><h2 id="title">Mi pedido</h2>
 ${bag.map(({n,qty,opt},i)=>`<div class="cartline">${picture(products[n])}<div class="lineinfo"><div class="row"><b>${products[n].title}</b><button class="bare" type="button" aria-label="Quitar ${products[n].title}" data-do="remove" data-id="${i}">${icon('X')}</button></div><small>${[vname(n),...opt,products[n].order?'Solo por encargo':''].filter(Boolean).map(txt).join(' · ')}</small><div class="row">${step(qty,i)}<b>${products[n].price?money(products[n].price*qty):'A consultar'}</b></div></div></div>`).join('')}
 <h3>Retiro en el local</h3><small style="margin-bottom:14px">Argos 1780, Pinamar · Todos los días de 9 a 20 h</small>
 <div class="split"><label><span class="label">Fecha deseada</span><input aria-label="Fecha deseada" value="${pick.date}" min="${nowBA()[0]}" id="date" type="date" required></label><label><span class="label">Hora deseada</span><input aria-label="Hora deseada" type="time" min="09:00" max="20:00" value="${pick.time}" id="time" required></label></div>
 <label><span class="label">Aclaraciones (opcional)</span><input id="note" type="text" maxlength="180" placeholder="Algún detalle sobre tu pedido" value="${txt(pick.note)}"></label>
 <h3>Forma de pago</h3><div class="choices">${['A coordinar','Efectivo · 10% OFF'].map((k,i)=>`<label class="choice"><input type="radio" name="pay" value="${i}" ${!!i===pick.cash?'checked':''}><span>${k}</span></label>`).join('')}</div>
 <div class="totals" id="totals">${totals()}</div><button type="submit" class="pill wide">${icon('MessageCircle')} Pedir por WhatsApp</button><button type="button" class="pill subtle wide" data-do="close">Seguir eligiendo</button>
 <p class="muted">La fecha, los precios y la disponibilidad quedan sujetos a confirmación del local.</p></form>`,true)
 dlg.scrollTop=pos
 for(let k of ['date','time','note'])$('#'+k).oninput=e=>{pick[k]=e.target.value;$('#time').setCustomValidity('')}
 $('#formcart').onchange=e=>{if(e.target.name==='pay'){pick.cash=e.target.value==='1';$('#totals').innerHTML=totals();updateCart()}}
 $('#formcart').onsubmit=e=>{e.preventDefault();const [today,t]=nowBA()
 if(pick.date<today||pick.date===today&&pick.time<=t){$('#time').setCustomValidity('Elegí una fecha y hora futuras para el retiro en Pinamar.');$('#time').reportValidity();return}
 preview()}
}
function message(){
 const {sum,total,ask,off}=compute()
 return ['¡Hola, Etiopía! Quisiera consultar por este pedido para retirar en Argos 1780.','',
 ...bag.map(({n,qty,opt})=>`${qty} × ${labelFor(n)}${products[n].order?' (por encargo)':''} — ${products[n].price?money(products[n].price*qty):'precio a consultar'}${opt.length?'\n   '+opt.join('\n   '):''}`),'',
 'Retiro solicitado el '+pick.date.split('-').reverse().join('/')+' a las '+pick.time+' h.',
 'Pago '+(pick.cash?'en efectivo':'a coordinar')+'.',
 ...(off?['Subtotal con precio '+money(sum),'Descuento en efectivo (10%) −'+money(off)]:[]),
 ...(sum?[(ask?'Parcial estimado ':'Total estimado ')+money(total)]:[]),
 ...(ask?['Falta confirmar el importe de '+ask+(ask===1?' unidad.':' unidades.')]:[]),
 ...(pick.note?['Nota · '+pick.note]:[]),'','¿Me confirman disponibilidad y total?'].join('\n')
}
function preview(){
 show(`<div class="pad"><h2 id="title">Así llega tu consulta</h2><p class="muted">Vista previa de WhatsApp · Etiopía</p><div class="summary" id="msg">${txt(message())}</div><a class="pill wide" target="_blank" rel="noopener noreferrer" href="https://wa.me/5492254551534?text=${encodeURIComponent(message())}">${icon('MessageCircle')}Enviar por WhatsApp</a><button class="pill subtle wide" id="copy" data-do="copy">${icon('Copy')}Copiar mensaje</button><button class="pill subtle wide" data-do="cart">Editar pedido</button><p class="note">Se abre WhatsApp con tu mensaje listo. El local confirma disponibilidad y total.</p></div>`,true)
}
function storeview(){
 show(`<div class="pad"><img class="storelogo" alt="Etiopía" src="img/logo.webp"><div class="storeinfo"><h2 id="title">Nuestro local</h2><div class="row">${icon('MapPin')}<div><b>Argos 1780</b><small>Pinamar, Buenos Aires</small></div></div><div class="row">${icon('Clock3')}<div><b>Todos los días de 9 a 20 h</b><small>Horario de atención</small></div></div><div class="row">${icon('Coffee')}<div><b>Pastelería de autor y café</b><small>Para retirar en el local</small></div></div><div class="row">${icon('Banknote')}<div><b>10% de descuento en efectivo</b><small>Consultá las condiciones al confirmar.</small></div></div></div><a class="pill wide" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=Etiopia+Pasteleria+Pinamar&query_place_id=ChIJ3YbS2v2dnJURqoTfGtboX48">Ver en Google Maps</a><a class="pill subtle wide" target="_blank" rel="noopener noreferrer" href="https://www.instagram.com/etiopiapinamar/">@etiopiapinamar</a></div>`,true)
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-do]');if(!el)return
 const n=Number(el.dataset.id),op=el.dataset.do
 switch(op){
 case 'home':case 'reset':case 'favorites':case 'search':{
   if(dlg.open)dlg.close()
   const was=favOnly
   clearFilter();favOnly=op==='favorites'&&!was
   if(op==='search')$('#finder').hidden=false
   showGrid()
   if(op==='home')window.scrollTo(0,0);else go()
   if(op==='search')$('#q').focus({preventScroll:true})
   break}
 case 'filter':cat=el.dataset.val;$('#cats').querySelectorAll('button').forEach(t=>t.setAttribute('aria-pressed',String(t===el)));el.scrollIntoView({inline:'nearest',block:'nearest'});showGrid();break
 case 'clear':$('#q').value='';$('#finder').hidden=true;showGrid();break
 case 'like':favorites.has(n)?favorites.delete(n):favorites.add(n);save('likes',[...favorites]);showGrid();break
 case 'prev':case 'next':case 'slide':slide=op==='slide'?n:(slide+(op==='next'?1:2))%3;renderSlide();break
 case 'store':storeview();break
 case 'item':qty=1;product(n);break
 case 'cart':cart();break
 case 'close':dlg.close();break
 case 'remove':bag.splice(n,1);updateCart();cart();break
 case 'more':case 'less':{
   const i=el.dataset.line,delta=op==='more'?1:-1
   if(i===''){qty=Math.max(1,Math.min(99,qty+delta));$('#qty').innerHTML=step(qty)}
   else{bag[i].qty=Math.max(1,Math.min(99,bag[i].qty+delta));updateCart();cart()}break}
 case 'copy':{
   const content=message()
   try{await navigator.clipboard.writeText(content);$('#copy').textContent='Mensaje copiado'}
   catch{const range=document.createRange();range.selectNodeContents($('#msg'));const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);let ok=false;try{ok=document.execCommand('copy')}catch{}$('#copy').textContent=ok?'Mensaje copiado':'Seleccionado · copiá el texto'}
   break}
 }
})
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}})
$('#q').oninput=showGrid;$('#ordering').onchange=showGrid
if(panelView){adminDemo()}else{renderSlide();filterbar();showGrid();updateCart()}

