const $ = s => document.querySelector(s)
const icons = {
  folder:'M3 7V5q0-1 2-1h5l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V7Z',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  moon:'M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.2Q12 12.5 12 14M12 17h.01',
  link:'M10 13a5 5 0 0 0 7 .1l3-3a5 5 0 1 0-7-7L11 5M14 11a5 5 0 0 0-7-.1l-3 3a5 5 0 0 0 7 7l2-2',
  paste:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 2h6v5H9Z',
  close:'M6 6l12 12M6 18L18 6',
  video:'M4 6h9q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2Zm11 4 7-4v12l-7-4',
  audio:'M9 17V5l12-2v12M9 17.5a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15.5a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  bars:'M4 19v-3m5 3v-7m5 7V8m5 11V4',
  down:'m6 9 6 6 6-6',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
  load:'M21 12a9 9 0 1 1-9-9'
}
function icon(el,name){
  el.innerHTML='<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>'
}
document.querySelectorAll('i').forEach(el=>icon(el,el.dataset.icon))
document.querySelectorAll('[data-modal]').forEach(b=>b.onclick=()=>$('#'+b.dataset.modal).showModal())
document.querySelectorAll('dialog').forEach(d=>d.querySelector('button').onclick=()=>d.close())

const canvas=$('canvas'), ctx=canvas.getContext('2d')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let light=false,last=-100
const stars=Array.from({length:210},()=>[Math.random(),Math.random(),Math.random()])
function draw(ms){
  const w=innerWidth,h=innerHeight,r=Math.min(2,devicePixelRatio),t=ms/4800
  if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){
    canvas.width=Math.round(w*r);canvas.height=Math.round(h*r)
  }
  ctx.setTransform(r,0,0,r,0,0)
  ctx.clearRect(0,0,w,h)
  const glow=(x,y,radius,color)=>{
    const g=ctx.createRadialGradient(x,y,0,x,y,radius)
    g.addColorStop(0,color);g.addColorStop(1,'transparent')
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  }
  glow(w*.45,h*.43,w*.47,'#6334dc20')
  for(const [u,v,b] of stars){
    ctx.fillStyle=light?'#613bf758':'rgba(191,179,255,'+(.18+b*.48+.14*Math.sin(t*4+u*200))+')'
    ctx.beginPath();ctx.arc(w*u,h*v,.32+b*.85,0,7);ctx.fill()
  }
  ctx.globalCompositeOperation=light?'source-over':'lighter'
  for(let side=0;side<2;side++){
    ctx.save()
    if(side){ctx.translate(w,0);ctx.scale(-1,1)}
    const base=h*(side?.55:.57),amp=Math.min(h*.17,w*.14)
    glow(w*.08,base,w*.32,side?'#325fff32':'#8129ff41')
    const g=ctx.createLinearGradient(0,0,w*.48,0)
    g.addColorStop(0,side?'#3183ff':'#963cff')
    g.addColorStop(.32,side?'#5046ff':'#702afa')
    g.addColorStop(1,'transparent')
    ctx.strokeStyle=g
    for(let i=0;i<86;i++){
      let k=i/86
      ctx.globalAlpha=(light?.35:1)*(.055+.47*Math.pow(1-k,5))
      ctx.lineWidth=.6+1.25*Math.pow(1-k,8)
      ctx.beginPath()
      for(let x=0;x<=w*.49;x+=4){
        const u=x/w,phase=t+side*2
        const y=base+amp*(.57*Math.sin(15*u-1.36+k*2.1+side*1.6+.36*Math.sin(phase))+
          .27*Math.sin(23*u+phase+k*2)+1.15*k-.61+.42*Math.sin(9*u+side*3+k*3+t*.5))
        ctx.lineTo(x,y)
      }
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.globalCompositeOperation='source-over'
}
function animate(ms){
  if(ms-last>48){draw(ms);last=ms}
  if(!reduced.matches)requestAnimationFrame(animate)
}
function theme(value){
  light=value
  document.documentElement.classList.toggle('light',value)
  icon($('#theme i'),value?'moon':'sun')
  draw(last)
}
try{theme(localStorage.theme==='light')}catch{theme(false)}
$('#theme').onclick=()=>{theme(!light);try{localStorage.theme=light?'light':'dark'}catch{}}
window.onresize=()=>draw(last)
reduced.onchange=()=>requestAnimationFrame(animate)
requestAnimationFrame(animate)

const input=$('#url'),quality=$('#quality'),submit=$('#submit'),statusEl=$('#status')
let format='mp4',timer,controller,info,busy=false,pending,source,job
const smallDevice = navigator.deviceMemory <= 4 || matchMedia('(pointer:coarse)').matches
const limitMB = smallDevice ? 48 : 96
const clientLimit = window.Worker && window.WebAssembly ? limitMB * 1024 ** 2 : 0
function status(msg='',error=false){
  statusEl.hidden=!msg;statusEl.textContent=msg;statusEl.classList.toggle('error',error)
}
function update(){
  const mp3=format==='mp3'
  $('#mp4').setAttribute('aria-pressed',!mp3)
  $('#mp3').setAttribute('aria-pressed',mp3)
  quality.disabled=mp3||busy||!!source
  $('#choice').textContent=mp3?'320 kb/s':source?'Calidad original':quality.selectedOptions[0].text
  icon($('.quality i'),mp3?'audio':'bars')
}
quality.onchange=update
for(const id of ['mp3','mp4']) $('#'+id).onclick=()=>{
  format=id;update()
  if(info)status()
}
function valid(){
  try{
    const url=new URL(input.value.trim())
    return /^https?:$/.test(url.protocol)&&/^(?:(?:www|m|music|vm|vt)\.)?(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|fb\.watch)$/.test(url.host)&&url.pathname.length>1
  }catch{return false}
}
async function post(action,signal,client_limit=0){
  const res=await fetch('/api/index',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({url:input.value.trim(),action,client_limit,quality:Number(quality.value)}),signal})
  if(!res.ok){
    const error=await res.json().catch(()=>({}))
    throw Error(typeof error.detail==='string'?error.detail:'No se pudo procesar el enlace. Vuelve a intentarlo.')
  }
  return res
}
async function inspect(){
  controller=new AbortController()
  const signal=controller.signal
  status('Consultando calidades…')
  try{
    const data=await (await post('info',signal)).json()
    if(signal.aborted)return
    info=data
    $('#title').textContent=data.title;$('#title').hidden=false
    const options=data.qualities.filter(Boolean).map((n,i)=>new Option((n===-1?'HD':n===-2?'SD':n+'p')+(i?'':' · Máxima'),n))
    if(options.length)quality.replaceChildren(...options)
    if(!data.qualities.length)format='mp3'
    if(!data.audio)format='mp4'
    update();status(data.audio?'':'Video disponible sin audio.')
  }catch(e){if(!signal.aborted)status(e.message,true)}
}
input.oninput=()=>{
  source=null;input.readOnly=false
  icon($('.url i'),'link')
  clearTimeout(timer);controller?.abort();pending=null;info=null;status()
  $('#title').hidden=true
  $('#clear').hidden=!input.value;$('#paste').hidden=!!input.value
  quality.replaceChildren(new Option('Máxima calidad',0));update()
  if(valid())timer=setTimeout(()=>pending=inspect(),420)
}
$('#clear').onclick=()=>{input.value='';input.oninput();input.focus()}
$('#paste').onclick=async()=>{
  input.focus()
  try{
    input.value=(await navigator.clipboard.readText()).trim();input.oninput()
    if(!valid())status('Copia primero un enlace de video compatible.',true)
  }catch{status('Pega el enlace directamente en el campo con Ctrl + V o mantén pulsado.',true)}
}
$('#choose').onclick=()=>$('#file').click()
$('#file').onchange=()=>{
  const file=$('#file').files[0]
  $('#file').value=''
  if(!file||busy)return
  if(!clientLimit)return status('Tu navegador no admite la conversión local.',true)
  if(!file.size||file.size>clientLimit)return status('Elige un archivo de hasta '+limitMB+' MB para procesarlo en este dispositivo.',true)
  input.value=''
  input.oninput()
  source=file
  input.readOnly=true
  input.value=file.name
  icon($('.url i'),'folder')
  $('#paste').hidden=true
  $('#clear').hidden=false
  if(file.type.startsWith('audio/'))format='mp3'
  update()
  status('Este archivo se procesará aquí, sin subirlo a internet.')
}

function lock(value){
  busy=value
  for(const el of [input,$('#mp3'),$('#mp4'),$('#clear'),$('#paste'),submit])el.disabled=value
  $('#choose').hidden=value
  $('#cancel').hidden=!value
  icon($('#submit i'),value?'load':'download')
  $('#submit span').textContent=value?'Preparando archivo…':'Descargar'
  update()
}

function convertHere(tracks,aac,signal){
  signal.throwIfAborted()
  status('Cargando el conversor en este dispositivo…')
  return new Promise((resolve,reject)=>{
    const worker=new Worker('/ffmpeg/convert.js')
    const stop=()=>{
      worker.terminate()
      clearTimeout(timeout)
      signal.removeEventListener('abort',fail)
    }
    const fail=()=>{
      stop()
      reject(Error('No se pudo convertir el archivo aquí. Comprueba que incluya la pista elegida o prueba otro formato.'))
    }
    const timeout=setTimeout(fail,180000)
    signal.addEventListener('abort',fail,{once:true})
    worker.onerror=fail
    worker.onmessageerror=fail
    worker.onmessage=({data})=>{
      if(data.percent){
        status('Procesando en tu dispositivo · '+data.percent+' %')
        return
      }
      if(data.error||!data.bytes?.length)return fail()
      stop()
      const file=new Blob([data.bytes],{type:format==='mp3'?'audio/mpeg':'video/mp4'})
      resolve({file,muted:data.muted,local:true})
    }
    worker.postMessage({tracks,format,aac},tracks)
  })
}

async function fromLink(signal,limit){
  status(limit?'Obteniendo las pistas del enlace…':'Procesando el enlace en el servidor…')
  const res=await post(format,signal,limit)
  const name=decodeURIComponent(res.headers.get('Content-Disposition')?.split("UTF-8''")[1]||'Bájalo.'+format)
  const size=Number(res.headers.get('X-File-Size'))
  const raw=res.headers.get('X-Track-Sizes')
  if(!raw){
    const file=await res.blob()
    if(!file.size||(size&&file.size!==size)||file.type!==(format==='mp3'?'audio/mpeg':'video/mp4')){
      throw Error('Archivo incompleto. Prueba con otra calidad.')
    }
    return {file,name,muted:res.headers.get('X-Muted')==='1',local:false}
  }
  const sizes=raw.split(',').map(Number)
  if(!limit||sizes.length>2||sizes.some(n=>!Number.isSafeInteger(n)||n<=0)||
     sizes.reduce((a,b)=>a+b,0)!==size||size>limit)throw Error('El tamaño de las pistas no es válido.')
  const bytes=await res.arrayBuffer()
  if(bytes.byteLength!==size)throw Error('Transferencia incompleta. Vuelve a intentarlo.')
  const tracks=sizes.length===1?[bytes]:[bytes.slice(0,sizes[0]),bytes.slice(sizes[0])]
  try{
    const result=await convertHere(tracks,res.headers.get('X-Audio-Codec')==='aac',signal)
    return {...result,name}
  }catch(error){
    if(signal.aborted)throw error
    return fromLink(signal,0)
  }
}

$('#cancel').onclick=()=>{
  controller?.abort()
  job?.abort()
}
$('form').onsubmit=async event=>{
  event.preventDefault()
  if(busy)return
  if(!source&&!valid()){status('Pega un enlace de YouTube, TikTok, Instagram o Facebook.',true);input.focus();return}
  clearTimeout(timer)
  job=new AbortController()
  const {signal}=job
  let timedOut=false
  const timeout=setTimeout(()=>{timedOut=true;$('#cancel').click()},300000)
  lock(true)
  try{
    if(pending){await pending;pending=null;signal.throwIfAborted();if(!info)return}
    if(info&&((format==='mp3'&&!info.audio)||(format==='mp4'&&!info.qualities.length))){
      status('Este formato no está disponible para el enlace.',true);return
    }
    let result
    if(source){
      result=await convertHere([await source.arrayBuffer()],false,signal)
      result.name=(source.name.replace(/\.[^.]+$/,'')||'Bájalo')+'.'+format
    }else{
      result=await fromLink(signal,clientLimit)
    }
    signal.throwIfAborted()
    const a=document.createElement('a')
    a.href=URL.createObjectURL(result.file)
    a.download=result.name
    document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    const where=result.local?'en tu dispositivo':'en el servidor'
    status('Procesado '+where+'. '+(result.muted?'El video no incluye audio.':'Descarga iniciada.'))
  }catch(e){
    if(signal.aborted)status(timedOut?'Se agotó el tiempo. Prueba una calidad menor.':'Descarga cancelada.',timedOut)
    else status(e.message,true)
  }finally{clearTimeout(timeout);job=null;lock(false)}
}
