
const $=s=>document.querySelector(s)
const icon=k=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[k]||''}</svg>`
document.querySelectorAll('i[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const txt=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const money=n=>n==null?'Consultar precio':'$'+new Intl.NumberFormat('es-AR',{maximumFractionDigits:0}).format(n)
const plain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const read=(key)=>{try{return JSON.parse(localStorage.getItem('etio:v1:'+key))||[]}catch{return []}}
const save=(key,val)=>{try{localStorage.setItem('etio:v1:'+key,JSON.stringify(val))}catch{}}
let list=products.slice(), favorites=new Set(read('likes')), bag=read('bag').filter(l=>products[l.n]&&!products[l.n].hidden&&l.qty>0&&Array.isArray(l.opt)), slide=0,cat='Todo',favOnly=false,qty=1,timer,order='popular',shown=12,matched=[],lastCount=0
const dlg=$('#modal'), grid=$('#grid'), results=$('#results')
const PAGE=12,MAPS='https://www.google.com/maps/search/?api=1&query=Etiopia+Pasteleria+Pinamar&query_place_id=ChIJ3YbS2v2dnJURqoTfGtboX48',IG='https://www.instagram.com/etiopiapinamar/',WA='https://wa.me/5492254551534',HOURS='09:00 a 20:00 hs'
const SORTS=[['popular','Destacados'],['low','Menor precio'],['high','Mayor precio'],['alpha','Alfabético']]
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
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
function renderSlide(dir=0){
 const [n,label,b,k]=highlights[slide],p=products[n]
 $('#heroart').innerHTML=`<img fetchpriority="high" src="${p.img}" alt="${p.title}" style="object-position:50% ${[69,56,62][slide]}%">`
 $('#heroart').dataset.do='item';$('#heroart').dataset.id=n
 $('#heroText').innerHTML=`<div class="eyebrow row">${icon(k)}${b}</div><h1>${edits[p.id]?.title&&p.title!==defaults[n].title?p.title:label}</h1><div class="row heroactions"><button class="pill" data-do="item" data-id="${n}">Ver producto</button><b>${p.hidden?'Pausado':money(p.price)}</b></div>`
 $('#dots').innerHTML=highlights.map(([n],i)=>`<button data-do="slide" data-id="${i}" aria-label="Ver ${products[n].title}" aria-current="${i===slide}"><span></span></button>`).join('')
 if(dir&&!calm())for(const el of [$('#heroart img'),$('#heroText')])el.animate([{opacity:0,transform:`translateX(${dir*26}px)`},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.23,1,.32,1)'})
}
const goSlide=(i,dir)=>{slide=(i+highlights.length)%highlights.length;renderSlide(dir)}
function filterbar(){
 $('#cats').innerHTML=nav.map(([name,ic])=>`<button class="cat" aria-pressed="${cat===name}" data-do="filter" data-val="${name}">${icon(ic)}${name}</button>`).join('')
 catState()
}
// Show/hide the category arrows and edge fades depending on scroll position
function catState(){
 const c=$('#cats'),w=$('#catwrap'),max=c.scrollWidth-c.clientWidth
 w.classList.toggle('can-l',c.scrollLeft>2);w.classList.toggle('can-r',c.scrollLeft<max-2)
}
const activeFor=p=>(siblings[p.n]||[p.n]).map(n=>products[n]).filter(v=>!v.hidden)
const minPrice=p=>{const available=activeFor(p).map(v=>v.price).filter(v=>v!=null);return available.length?Math.min(...available):null}
const card=p=>`<article class="item" data-card="${p.n}"><div class="pict">${picture(p)}<button class="round ${favorites.has(p.n)?'liked':''}" data-do="like" data-id="${p.n}" aria-pressed="${favorites.has(p.n)}" aria-label="Favorito · ${p.title}">${icon('Heart')}</button>${!activeFor(p).length?'<span class="tag">Pausado</span>':p.order&&(!siblings[p.n]||siblings[p.n].every(i=>products[i].order))?`<span class="tag">${icon('Clock3')}Por encargo</span>`:''}</div><div class="cardinfo"><h3><button data-do="item" data-id="${p.n}">${p.title}</button></h3><small>${siblings[p.n]?'Ver opciones':p.format||p.category}</small><div class="cost">${siblings[p.n]&&minPrice(p)!=null?'Desde ':''}${activeFor(p).length?money(minPrice(p)):'Sin disponibilidad'}</div><button class="add" aria-label="Elegir ${p.title}" data-do="item" data-id="${p.n}">${icon('Plus')}</button></div></article>`
function moreBar(){
 const t=matched.length;$('#more').hidden=t<=shown;$('#moreinfo').textContent='Mostrando '+Math.min(shown,t)+' de '+t+' productos'
}
// keep=true preserves the "load more" count (e.g. when toggling a like)
// Mobile filters: the "Filtros" button folds categories and sorting into a panel
const filtersMQ=matchMedia('(max-width:760px)')
function setFilters(open){
 const p=$('#filterpanel');p.classList.toggle('open',open);$('#filterbtn').setAttribute('aria-expanded',String(open))
 p.inert=filtersMQ.matches&&!open
}
function syncFilters(){
 const n=(cat!=='Todo')+(order!=='popular'),c=$('#fcount')
 c.textContent=n;c.hidden=!n
 $('#filterbtn').setAttribute('aria-label',n?`Filtros: ${n} ${n===1?'activo':'activos'}`:'Filtros')
 $('#sortchips').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.val===order)))
}
function showGrid(keep){
 if(!keep)shown=PAGE
 syncFilters()
 let q=plain($('#q').value.trim())
 const match=list.filter(p=>!subIds.has(p.n)&&(!favOnly||favorites.has(p.n))&&(cat==='Todo'||cat===p.category)&&(siblings[p.n]||[p.n]).some(i=>{const v=products[i];return plain([v.title,v.category,v.desc,v.format,v.order?'por encargo':'',v.options.flat(2).join(' ')].join(' ')).includes(q)}))
 if(order==='alpha')match.sort((a,b)=>a.title.localeCompare(b.title,'es'))
 else if(order!=='popular')match.sort((a,b)=>minPrice(a)==null?(minPrice(b)==null?0:1):minPrice(b)==null?-1:(minPrice(a)-minPrice(b))*(order==='high'?-1:1))
 results.textContent=match.length+' productos'
 $('#heading').textContent=favOnly?'Mis favoritos':q?'Resultados':'Nuestro catálogo'
 $('#favdot').hidden=!favorites.size
 $('[data-do=favorites]').classList.toggle('liked',favOnly)
 matched=match;grid.innerHTML=match.slice(0,shown).map(card).join('')||`<div class="empty">${icon(favOnly?'Heart':'Search')}<h3>${favOnly&&!favorites.size?'Todavía no guardaste favoritos':'No encontramos productos'}</h3><p>${favOnly&&!favorites.size?'Tocá el corazón en los productos que te gustan.':'Probá con otra categoría o buscá por sabor.'}</p><button class="pill" data-do="reset">Ver todo</button></div>`
 moreBar()
}
function clearFilter(){cat='Todo';favOnly=false;$('#q').value='';$('#finder').hidden=true;filterbar();$('#cats').scrollLeft=0}
const go=()=>$('#catalog').scrollIntoView({block:'start'})
const closeBtn='<button type="button" class="round hide" aria-label="Cerrar" data-do="close">'+icon('X')+'</button>'
// Animated close: play the exit animation, then call the native close()
const nativeClose=dlg.close.bind(dlg);let closeTok=0
dlg.close=()=>{
 if(!dlg.open||dlg.classList.contains('closing'))return
 if(calm()){nativeClose();return}
 const tok=++closeTok,done=()=>{if(tok!==closeTok||!dlg.classList.contains('closing'))return;dlg.classList.remove('closing');nativeClose()}
 dlg.classList.add('closing')
 dlg.addEventListener('animationend',e=>{if(e.target===dlg&&!e.pseudoElement)done()},{once:true})
 setTimeout(done,420)
}
dlg.addEventListener('cancel',e=>{e.preventDefault();if(ddOpen)ddToggle(ddOpen,false,true);else dlg.close()})
function show(html,sm=false){
 closeTok++;dlg.classList.remove('closing');ddOpen=null
 dlg.className=sm?'sheet':''
 dlg.innerHTML=closeBtn+html
 if(!dlg.open)dlg.showModal()
 dlg.focus({preventScroll:true})
 dlg.scrollTop=0
}
// Custom dropdown (button + listbox popover), used by the sort control and the pickup time
let ddOpen=null
function ddHTML(id,label,items,val,{ic='',ph='Elegí una opción'}={}){
 const cur=items.find(i=>i.v===val)
 return `<div class="dd" data-dd="${id}" data-label="${txt(label)}"><button type="button" class="ddbtn" aria-haspopup="listbox" aria-expanded="false" aria-label="${txt(label)}${cur?': '+txt(cur.t):''}">${ic?icon(ic):''}<span class="ddv${cur?'':' ph'}">${txt(cur?cur.t:ph)}</span>${icon('ChevronDown')}</button><ul class="pop ddlist" role="listbox" tabindex="-1" aria-label="${txt(label)}">${items.map((i,k)=>`<li role="option" id="${id}-o${k}" data-v="${i.v}" aria-selected="${i.v===val}"${i.off?' aria-disabled="true"':''}>${txt(i.t)}${icon('Check')}</li>`).join('')}</ul></div>`
}
function ddSet(d,v){
 let t='';d.querySelectorAll('[role=option]').forEach(o=>{const on=o.dataset.v===v;o.setAttribute('aria-selected',String(on));if(on)t=o.firstChild.textContent})
 const b=d.querySelector('.ddbtn'),s=b.querySelector('.ddv');s.textContent=t;s.classList.remove('ph');b.setAttribute('aria-label',d.dataset.label+': '+t)
}
function ddAct(d,li){
 const l=d.querySelector('.ddlist');l.querySelectorAll('.act').forEach(o=>o.classList.remove('act'))
 if(!li)return
 li.classList.add('act');l.setAttribute('aria-activedescendant',li.id)
 if(li.offsetTop<l.scrollTop)l.scrollTop=li.offsetTop;else if(li.offsetTop+li.offsetHeight>l.scrollTop+l.clientHeight)l.scrollTop=li.offsetTop+li.offsetHeight-l.clientHeight
}
function ddToggle(d,open,refocus){
 if(open&&ddOpen&&ddOpen!==d)ddToggle(ddOpen,false)
 const b=d.querySelector('.ddbtn'),l=d.querySelector('.ddlist')
 d.classList.toggle('open',open);b.setAttribute('aria-expanded',String(open));ddOpen=open?d:null
 if(open){ddAct(d,l.querySelector('[aria-selected=true]:not([aria-disabled])')||l.querySelector('[role=option]:not([aria-disabled])'));l.focus({preventScroll:true})}
 else if(refocus)b.focus({preventScroll:true})
}
function ddPick(d,li){
 const v=li.dataset.v;ddSet(d,v);ddToggle(d,false,true)
 if(d.dataset.dd==='sort'){order=v;showGrid()}
 else if(d.dataset.dd==='time'){pick.time=v;const c=$('#cerr');if(c)c.hidden=true}
 else if(d.dataset.dd==='variant')product(+v)
 else if(d.dataset.dd.startsWith('opt')){d.nextElementSibling.value=li.firstChild.textContent;const c=$('#oerr');if(c)c.hidden=true}
}
document.addEventListener('keydown',e=>{
 const d=e.target.closest?.('.dd');if(!d)return
 const k=e.key,open=d.classList.contains('open'),opts=[...d.querySelectorAll('[role=option]:not([aria-disabled])')],cur=d.querySelector('.act'),i=opts.indexOf(cur)
 if(!open){if(['ArrowDown','ArrowUp','Enter',' '].includes(k)&&e.target.closest('.ddbtn')){e.preventDefault();ddToggle(d,true)}return}
 if(k==='Escape'){e.preventDefault();e.stopPropagation();ddToggle(d,false,true)}
 else if(k==='ArrowDown'){e.preventDefault();ddAct(d,opts[Math.min(opts.length-1,i+1)])}
 else if(k==='ArrowUp'){e.preventDefault();ddAct(d,opts[Math.max(0,i-1)])}
 else if(k==='Home'){e.preventDefault();ddAct(d,opts[0])}
 else if(k==='End'){e.preventDefault();ddAct(d,opts[opts.length-1])}
 else if(k==='Enter'||k===' '){e.preventDefault();if(cur)ddPick(d,cur)}
 else if(k==='Tab')ddToggle(d,false)
})
function step(q,i=''){
 return `<div class="step ${i!==''?'mini':''}"><button type="button" aria-label="Quitar una unidad" data-do="less" data-line="${i}" ${q<=1?'disabled':''}>${icon('Minus')}</button><b>${q}</b><button type="button" data-do="more" aria-label="Sumar una unidad" data-line="${i}" ${q>=99?'disabled':''}>${icon('Plus')}</button></div>`
}
function product(n){
 const p=products[n], variants=siblings[family(n)]
 show(`<div class="detail"><div class="poster">${picture(p)}</div><form class="details" id="detail"><div class="row eyebrow">${p.category}${p.format&&!variants?' · '+p.format:''}</div><h2 id="title">${p.title}</h2>
 <div class="bigprice">${money(p.price)}</div>${p.order?`<span class="tag">${icon('Clock3')}Solo por encargo</span>`:''}
 ${p.desc?`<p class="desc">${txt(p.desc)}</p>`:''}
 ${variants?`<div class="field"><span class="label">Presentación</span>${ddHTML('variant','Presentación',variants.map(i=>({v:String(i),t:vname(i)+' · '+money(products[i].price)})),String(n))}</div>`:''}
 ${p.options.map(([name,opts],j)=>`<div class="field"><span class="label">${txt(name)}</span>${ddHTML('opt'+j,name,opts.map((o,k)=>({v:String(k),t:o})),'')}<input type="hidden" name="opt${j}" value=""></div>`).join('')}${p.options.length?'<p class="cerr" id="oerr" role="alert" hidden></p>':''}
 ${p.n===27?'<small>Variedades de alfajores sujetas a disponibilidad.</small>':''}
 ${p.hidden?'<div class="note">Esta presentación está pausada.</div>':''}<div class="row"><div id="qty">${step(qty)}</div><button class="pill buy" type="submit" ${p.hidden?"disabled":""}>${p.hidden?'Pausado':p.price?'Agregar al pedido':'Sumar consulta'}</button></div></form></div>`)
 $('#detail').onsubmit=e=>{
  e.preventDefault()
  if(p.hidden)return
  const miss=p.options.findIndex((_,i)=>!e.target.elements['opt'+i].value)
  if(miss>=0){const c=$('#oerr');c.textContent='Elegí una opción de «'+p.options[miss][0]+'».';c.hidden=false;e.target.querySelector('[data-dd=opt'+miss+'] .ddbtn').focus();return}
  const f=new FormData(e.target), opt=p.options.map(([label],i)=>label+' · '+f.get('opt'+i))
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
function notice(t){const el=$('#toast');el.innerHTML=icon('CircleCheck')+'<span>'+txt(t)+'</span>';el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),2200)}
function updateCart(){
 save('bag',bag)
 const {n,total,ask}=compute()
 const badge=$('#count');badge.textContent=n;badge.hidden=n===0
 if(n!==lastCount&&n&&!calm()){badge.classList.remove('bump');void badge.offsetWidth;badge.classList.add('bump')}
 lastCount=n;$('#floatcart').hidden=n===0
 $('#floatcart').innerHTML=`<span class="bagwrap">${icon('ShoppingBag')}<strong class="badge">${n}</strong></span>Ver pedido <b>${ask?'Consultar':money(total)}</b>`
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
 ${bag.map(({n,qty,opt},i)=>`<div class="cartline">${picture(products[n])}<div class="lineinfo"><div class="row"><b>${products[n].title}</b><button class="bare trash" type="button" aria-label="Quitar ${products[n].title} del pedido" data-do="remove" data-id="${i}">${icon('Trash2')}</button></div><small>${[vname(n),...opt,products[n].order?'Solo por encargo':''].filter(Boolean).map(txt).join(' · ')}</small><div class="row">${step(qty,i)}<b>${products[n].price?money(products[n].price*qty):'A consultar'}</b></div></div></div>`).join('')}
 <h3>Retiro en el local</h3><small style="margin-bottom:14px">Argos 1780, Pinamar · Todos los días de ${HOURS}</small>
 <div class="label" id="datelabel">Fecha deseada</div><div class="dates" id="dates" role="radiogroup" aria-labelledby="datelabel">${dateChips()}</div><div class="calwrap" id="calwrap" role="group" aria-label="Elegir otra fecha" hidden></div>
 <div class="label timelabel">Hora deseada</div><div id="timebox">${timeDD()}</div><p class="cerr" id="cerr" role="alert" hidden></p>
 <label><span class="label">Aclaraciones (opcional)</span><input id="note" type="text" maxlength="180" placeholder="Algún detalle sobre tu pedido" value="${txt(pick.note)}"></label>
 <h3>Forma de pago</h3><div class="choices">${['A coordinar','Efectivo · 10% OFF'].map((k,i)=>`<label class="choice"><input type="radio" name="pay" value="${i}" ${!!i===pick.cash?'checked':''}><span>${k}</span></label>`).join('')}</div>
 <div class="totals" id="totals">${totals()}</div><button type="submit" class="pill wide">${icon('WhatsApp')} Enviar pedido por WhatsApp</button><button type="button" class="pill subtle wide" data-do="close">Seguir eligiendo</button>
 <p class="muted">La fecha, los precios y la disponibilidad quedan sujetos a confirmación del local.</p></form>`,true)
 dlg.scrollTop=pos
 $('#note').oninput=e=>{pick.note=e.target.value}
 $('#dates').onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return
  const r=[...$('#dates').querySelectorAll('[role=radio]:not(:disabled)')],i=r.indexOf(document.activeElement);if(i<0)return
  e.preventDefault();const k=e.key,j=k==='Home'?0:k==='End'?r.length-1:Math.max(0,Math.min(r.length-1,i+(k==='ArrowLeft'||k==='ArrowUp'?-1:1)))
  r[j].focus();r[j].click()}
 $('#dates').scrollLeft=0;$('#dates [aria-checked=true]')?.scrollIntoView({inline:'center',block:'nearest'})
 $('#formcart').onchange=e=>{if(e.target.name==='pay'){pick.cash=e.target.value==='1';$('#totals').innerHTML=totals();updateCart()}}
 $('#formcart').onsubmit=e=>{e.preventDefault();const [today,t]=nowBA();let err=''
 if(!pick.date)err='Elegí la fecha de retiro.';else if(!pick.time)err='Elegí el horario de retiro.'
 else if(pick.date<today||pick.date===today&&pick.time<=t)err='Elegí una fecha y hora futuras para el retiro en Pinamar.'
 if(err){const c=$('#cerr');c.textContent=err;c.hidden=false;(pick.date?$('[data-dd=time] .ddbtn'):$('#dates [tabindex="0"]'))?.focus();return}
 // Opened synchronously inside the submit gesture so mobile browsers allow it; fall back to same-tab navigation if blocked
 const url=WA+'?text='+encodeURIComponent(message()),w=window.open(url,'_blank')
 if(w)w.opener=null;else location.href=url
 preview()}
}
const slots=(()=>{const a=[];for(let m=540;m<=1200;m+=30)a.push(String(m/60|0).padStart(2,'0')+':'+(m%60?'30':'00'));return a})()
function timeDD(){
 const [today,t]=nowBA()
 return ddHTML('time','Hora deseada',slots.map(s=>({v:s,t:s+' hs',off:pick.date===today&&s<=t})),pick.time,{ic:'Clock3',ph:'Elegí un horario'})
}
function dateList(){
 const [today,t]=nowBA(),[y,m,d]=today.split('-').map(Number),open=slots.some(s=>s>t)
 return Array.from({length:14},(_,i)=>{
  const dt=new Date(Date.UTC(y,m-1,d+i)),wd=dt.toLocaleDateString('es-AR',{weekday:'short',timeZone:'UTC'}).replace('.','')
  return {v:dt.toISOString().slice(0,10),top:i===0?'Hoy':i===1?'Mañana':wd[0].toUpperCase()+wd.slice(1),day:dt.getUTCDate(),long:dt.toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}),off:i===0&&!open}
 })
}
function dateChips(){
 const l=dateList(),{max}=calRange()
 if(pick.date&&!l.some(o=>o.v===pick.date)&&(pick.date<l[0].v||pick.date>max))pick.date=''
 const extra=pick.date&&!l.some(o=>o.v===pick.date)?pick.date:''
 const first=extra||(l.find(o=>o.v===pick.date)||l.find(o=>!o.off)).v
 let html=l.map(o=>`<button type="button" role="radio" class="day" data-do="date" data-date="${o.v}" aria-checked="${o.v===pick.date}" tabindex="${o.v===first?0:-1}" aria-label="${txt(o.long)}" ${o.off?'disabled':''}><span>${o.top}</span><b>${o.day}</b></button>`).join('')
 if(extra){const dt=new Date(extra+'T00:00:00Z'),f=o=>dt.toLocaleDateString('es-AR',{...o,timeZone:'UTC'}).replace('.',''),wd=f({weekday:'short'})
  html+=`<button type="button" role="radio" class="day custom" data-do="date" data-date="${extra}" aria-checked="true" tabindex="0" aria-label="${txt(f({weekday:'long',day:'numeric',month:'long'}))}"><span>${wd[0].toUpperCase()+wd.slice(1)}</span><b>${dt.getUTCDate()}<small> ${f({month:'short'})}</small></b></button>`}
 return html+`<button type="button" class="day other" data-do="cal" aria-expanded="false" aria-controls="calwrap">${icon('CalendarDays')}<span>Otra fecha</span></button>`
}
// Inline month calendar for pickup dates beyond the 14 quick chips
const CAL_MAX=180;let calYM=[0,0]
const isoUTC=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10)
const addDays=(v,n)=>{const [y,m,d]=v.split('-').map(Number);return isoUTC(y,m-1,d+n)}
function calRange(){const [today,t]=nowBA();return {today,min:slots.some(s=>s>t)?today:addDays(today,1),max:addDays(today,CAL_MAX)}}
function calHTML(){
 const {today,min,max}=calRange(),[y,m]=calYM,start=new Date(Date.UTC(y,m,1)),lead=(start.getUTCDay()+6)%7,dim=new Date(Date.UTC(y,m+1,0)).getUTCDate()
 const mon=start.toLocaleDateString('es-AR',{month:'long',timeZone:'UTC'}),title=mon[0].toUpperCase()+mon.slice(1)+' '+y,prevOk=isoUTC(y,m,0)>=min,nextOk=isoUTC(y,m+1,1)<=max
 let cells='<span></span>'.repeat(lead)
 for(let d=1;d<=dim;d++){const v=isoUTC(y,m,d),off=v<min||v>max,long=new Date(Date.UTC(y,m,d)).toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})
  cells+=`<button type="button" class="calday" data-do="calpick" data-date="${v}" aria-label="${long}" aria-pressed="${v===pick.date}"${v===today?' data-today':''}${off?' disabled':''}>${d}</button>`}
 return `<div class="calhead"><button type="button" class="round" data-do="calprev" aria-label="Mes anterior"${prevOk?'':' disabled'}>${icon('ChevronLeft')}</button><b aria-live="polite">${title}</b><button type="button" class="round" data-do="calnext" aria-label="Mes siguiente"${nextOk?'':' disabled'}>${icon('ChevronRight')}</button></div><div class="calgrid">${['L','M','M','J','V','S','D'].map(d=>`<span class="calwd" aria-hidden="true">${d}</span>`).join('')}${cells}</div>`
}
function calFocus(v){($(`#calwrap [data-date="${v}"]:not(:disabled)`)||$('#calwrap .calday:not(:disabled)'))?.focus({preventScroll:true})}
function openCal(kb){
 const w=$('#calwrap'),{min}=calRange(),base=pick.date||min,[y,m]=base.split('-').map(Number);calYM=[y,m-1]
 w.innerHTML=calHTML();w.hidden=false;$('#dates .other').setAttribute('aria-expanded','true')
 requestAnimationFrame(()=>w.classList.add('open'));w.scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});if(kb)calFocus(base)
}
function closeCal(refocus){
 const w=$('#calwrap');if(!w||w.hidden)return
 w.classList.remove('open');$('#dates .other')?.setAttribute('aria-expanded','false')
 const done=()=>{if(!w.classList.contains('open'))w.hidden=true};calm()?done():setTimeout(done,200)
 if(refocus)$('#dates .other')?.focus()
}
document.addEventListener('keydown',e=>{
 const w=e.target.closest?.('#calwrap');if(!w)return
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeCal(true);return}
 const b=e.target.closest('.calday'),step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];if(!b||!step)return
 e.preventDefault();const v=addDays(b.dataset.date,step),{min,max}=calRange();if(v<min||v>max)return
 const [y,m]=v.split('-').map(Number);if(y!==calYM[0]||m-1!==calYM[1]){calYM=[y,m-1];w.innerHTML=calHTML()}
 calFocus(v)
})
function message(){
 const {sum,total,ask,off}=compute()
 return ['¡Hola, Etiopía! Quisiera consultar por este pedido para retirar en Argos 1780.','',
 ...bag.map(({n,qty,opt})=>`${qty} × ${labelFor(n)}${products[n].order?' (por encargo)':''} — ${products[n].price?money(products[n].price*qty):'precio a consultar'}${opt.length?'\n   '+opt.join('\n   '):''}`),'',
 'Retiro solicitado el '+pick.date.split('-').reverse().join('/')+' a las '+pick.time+' hs.',
 'Pago '+(pick.cash?'en efectivo':'a coordinar')+'.',
 ...(off?['Subtotal con precio '+money(sum),'Descuento en efectivo (10%) −'+money(off)]:[]),
 ...(sum?[(ask?'Parcial estimado ':'Total estimado ')+money(total)]:[]),
 ...(ask?['Falta confirmar el importe de '+ask+(ask===1?' unidad.':' unidades.')]:[]),
 ...(pick.note?['Nota · '+pick.note]:[]),'','¿Me confirman disponibilidad y total?'].join('\n')
}
function preview(){
 show(`<div class="pad"><h2 id="title">Te llevamos a WhatsApp con tu pedido</h2><p class="muted">Este es el mensaje que le enviamos al local. Si WhatsApp no se abrió, tocá el botón.</p><div class="summary" id="msg">${txt(message())}</div><a class="pill wide" target="_blank" rel="noopener noreferrer" href="${WA}?text=${encodeURIComponent(message())}">${icon('WhatsApp')}Abrir WhatsApp</a><button class="pill subtle wide" id="copy" data-do="copy">${icon('Copy')}Copiar mensaje</button><button class="pill subtle wide" data-do="cart">Editar pedido</button><p class="note">El local confirma disponibilidad y total.</p></div>`,true)
}
function storeview(){
 show(`<div class="pad"><img class="storelogo" alt="Etiopía" src="img/logo.webp"><div class="storeinfo"><h2 id="title">Nuestro local</h2><div class="row">${icon('MapPin')}<div><b>Argos 1780</b><small>Pinamar, Buenos Aires</small></div></div><div class="row">${icon('Clock3')}<div><b>Todos los días de ${HOURS}</b><small>Horario de atención</small></div></div><div class="row">${icon('Coffee')}<div><b>Pastelería de autor y café</b><small>Para retirar en el local</small></div></div><div class="row">${icon('Banknote')}<div><b>10% de descuento en efectivo</b><small>Consultá las condiciones al confirmar.</small></div></div></div><a class="pill wide" target="_blank" rel="noopener noreferrer" href="${MAPS}">${icon('MapPin')}Ver en Google Maps</a><a class="pill subtle wide" target="_blank" rel="noopener noreferrer" href="${IG}">${icon('Instagram')}@etiopiapinamar</a></div>`,true)
}
document.addEventListener('click',async e=>{
 const o=e.target.closest('.dd [role=option]')
 if(o){if(!o.hasAttribute('aria-disabled'))ddPick(o.closest('.dd'),o);return}
 const db=e.target.closest('.ddbtn')
 if(db){const d=db.closest('.dd');ddToggle(d,!d.classList.contains('open'));return}
 if(ddOpen&&!e.target.closest('.dd'))ddToggle(ddOpen,false)
 const el=e.target.closest('[data-do]')
 if(!el){const c=e.target.closest('.item[data-card]');if(c){qty=1;product(+c.dataset.card)}return}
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
 case 'catprev':case 'catnext':{const c=$('#cats');c.scrollBy({left:(op==='catnext'?1:-1)*c.clientWidth*.7,behavior:calm()?'auto':'smooth'});break}
 case 'moreitems':{const from=shown;shown+=PAGE;grid.insertAdjacentHTML('beforeend',matched.slice(from,shown).map(card).join(''));moreBar();grid.children[from]?.querySelector('h3 button')?.focus({preventScroll:true});break}
 case 'date':{pick.date=el.dataset.date;const [today,t]=nowBA()
   $('#dates').querySelectorAll('[role=radio]').forEach(b=>{const on=b===el;b.setAttribute('aria-checked',String(on));b.tabIndex=on?0:-1})
   if(pick.time&&pick.date===today&&pick.time<=t)pick.time=''
   $('#timebox').innerHTML=timeDD();$('#cerr').hidden=true;closeCal();el.scrollIntoView({inline:'nearest',block:'nearest'});break}
 case 'cal':$('#calwrap').hidden?openCal(e.detail===0):closeCal();break
 case 'calprev':case 'calnext':{const d=new Date(Date.UTC(calYM[0],calYM[1]+(op==='calnext'?1:-1),1));calYM=[d.getUTCFullYear(),d.getUTCMonth()];$('#calwrap').innerHTML=calHTML();($('#calwrap [data-do='+op+']:not(:disabled)')||$('#calwrap .calday:not(:disabled)'))?.focus({preventScroll:true});break}
 case 'calpick':{pick.date=el.dataset.date;const [today,t]=nowBA();if(pick.time&&pick.date===today&&pick.time<=t)pick.time=''
   $('#dates').innerHTML=dateChips();closeCal();$('#timebox').innerHTML=timeDD();$('#cerr').hidden=true
   const s=$('#dates [aria-checked=true]');s?.scrollIntoView({inline:'center',block:'nearest'});if(e.detail===0)s?.focus({preventScroll:true});break}
 case 'filters':setFilters($('#filterbtn').getAttribute('aria-expanded')!=='true');break
 case 'sortby':order=el.dataset.val;ddSet($('[data-dd=sort]'),order);showGrid();break
 case 'filter':cat=el.dataset.val;$('#cats').querySelectorAll('button').forEach(t=>t.setAttribute('aria-pressed',String(t===el)));el.scrollIntoView({inline:'nearest',block:'nearest'});showGrid();break
 case 'clear':$('#q').value='';$('#finder').hidden=true;showGrid();break
 case 'like':{const on=!favorites.has(n);on?favorites.add(n):favorites.delete(n);save('likes',[...favorites])
   if(favOnly)showGrid(true);else{el.classList.toggle('liked',on);el.classList.toggle('just',on);el.setAttribute('aria-pressed',String(on));$('#favdot').hidden=!favorites.size}
   notice((on?'Agregaste «':'Quitaste «')+products[n].title+(on?'» a favoritos':'» de favoritos'));break}
 case 'prev':case 'next':case 'slide':{const to=op==='slide'?n:slide+(op==='next'?1:-1);goSlide(to,to>=slide?1:-1);break}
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
$('#q').oninput=()=>showGrid()
function boot(){
 // sort dropdown
 $('#sort').innerHTML=ddHTML('sort','Ordenar productos',SORTS.map(([v,t])=>({v,t})),order,{ic:'ArrowUpDown'})
 $('#sortchips').innerHTML=SORTS.map(([v,t])=>`<button type="button" class="cat" data-do="sortby" data-val="${v}" aria-pressed="${order===v}">${txt(t)}</button>`).join('')
 setFilters(false);filtersMQ.addEventListener('change',()=>setFilters($('#filterpanel').classList.contains('open')))
 // category arrows + fades
 const cats=$('#cats');cats.addEventListener('scroll',catState,{passive:true})
 if('ResizeObserver'in window)new ResizeObserver(catState).observe(cats);else addEventListener('resize',catState)
 // swipeable hero (touch/pen only; vertical scrolling stays native thanks to touch-action:pan-y)
 const hero=$('.hero');let sx=0,sy=0,sid=null,swiped=0
 hero.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||!e.isPrimary)return;sx=e.clientX;sy=e.clientY;sid=e.pointerId})
 hero.addEventListener('pointerup',e=>{
  if(e.pointerId!==sid)return;sid=null;const dx=e.clientX-sx,dy=e.clientY-sy
  if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.4){swiped=Date.now();goSlide(slide+(dx<0?1:-1),dx<0?1:-1)}})
 hero.addEventListener('pointercancel',()=>{sid=null})
 hero.addEventListener('click',e=>{if(Date.now()-swiped<350){e.stopPropagation();e.preventDefault()}},true)
 // announcement ticker
 const items=[...document.querySelectorAll('#ticker span')],tk=$('#ticker');let cur=0,paused=false
 items.forEach((s,i)=>s.setAttribute('aria-hidden',String(i!==0)))
 const advance=()=>{
  if(paused||calm()||document.hidden)return
  const a=items[cur];cur=(cur+1)%items.length;const b=items[cur]
  a.classList.remove('on');a.classList.add('out');b.classList.add('on');a.setAttribute('aria-hidden','true');b.setAttribute('aria-hidden','false')
  setTimeout(()=>{a.classList.add('reset');a.classList.remove('out');void a.offsetWidth;a.classList.remove('reset')},520)}
 setInterval(advance,3500)
 const hold=v=>()=>{paused=v};tk.parentElement.addEventListener('mouseenter',hold(true));tk.parentElement.addEventListener('mouseleave',hold(false))
 renderSlide();filterbar();showGrid();updateCart()
}
if(panelView){adminDemo()}else boot()

