(()=>{
const box=document.getElementById('quote'), $=id=>box.querySelector('#'+id), key='poizon.quotes.1'
const weights={'Кроссовки':1.4,'Туфли':1.3,'Сумка':1,'Шапка':.15,'Ушанка':.4,'Футболка':.35,'Худи':1,'Джинсы':.7,'Куртка':1.2,'Другое':.5}
let drafts=JSON.parse(localStorage.getItem(key)||'[]'), d, busy=false
const esc=x=>escapeHtml(String(x)), rub=x=>Math.round(x).toLocaleString('ru')+' ₽'
function persist(){try{localStorage.setItem(key,JSON.stringify(drafts,(k,v)=>['photo','second','pending'].includes(k)?undefined:v))}catch{ $('statusQ').textContent='Нет места для сохранения черновика'}}
function fresh(){return {client:'',rate:'',rf:settings.rfEstimate??500,tariff:settings.intlRate,rows:[]}}
function row(name='',price='',type='Другое',size=''){return {name,price,type,size,kg:weights[type],on:true}}
function field(k,v,placeholder,n=false){return `<input data-k="${k}" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(v)}" ${n?'inputmode="decimal"':''}>`}
box.innerHTML=`<style>
#quote{width:min(96vw,580px);max-width:96vw;margin:auto;border:none;border-radius:20px;padding:15px;color:#192838;max-height:92dvh}
#quote::backdrop{background:#10243877}
#quote :is(button,input,select){border:none;border-radius:10px;background:#eff3f7;padding:10px 6px;font:inherit;font-size:16px;min-width:0;width:100%;color:inherit}
#quote button{cursor:pointer;font-weight:600}
#quote .line{display:flex;align-items:center;gap:6px;margin:7px 0}
#quote article{border-bottom:1px solid #ddd;padding:6px 0}
#quote .mainQ{background:#1365d9;color:white}
#quote input[type=checkbox]{width:22px;flex:none;height:22px}
#quote small{color:#576777;display:block;margin:6px 0}
#quote summary{cursor:pointer;padding:7px 0}
#quote footer{position:sticky;bottom:-15px;background:white;padding:10px 0;border-top:1px solid #ddd}
#quote button:disabled{opacity:.5}
</style><div class=line><b style="flex:1;font-size:20px">Быстрый расчёт</b><button id=endQ style="width:44px">✕</button></div>
<div class=line><select id=chooseQ></select><button style="width:110px" id=newQ>＋ Новый</button></div>
<div id=inputsQ></div><div id=optionsQ></div>
<button id=scanQ class=mainQ>Загрузить скриншоты</button><input hidden type=file multiple accept="image/*" id=filesQ>
<small id=statusQ>Скрины обрабатываются на устройстве. Сверь цену, размер и вес. Фото доступны до перезагрузки.</small>
<div id=rowsQ></div><button id=addQ>＋ Вещь</button>
<details id=paramsQ><summary id=summaryQ></summary><div id=ratesQ></div><button id=refreshQ>Обновить курс ЦБ + 1 ₽</button></details>
<small id=infoQ></small><footer><b id=totalQ></b><div class=line><button class=mainQ id=copyQ>Клиенту</button><button id=sendQ>В заказы</button></div></footer><textarea hidden readonly style="width:100%;height:180px" id=messageQ></textarea>`
function draw(){
$('optionsQ').innerHTML=d.own?'<small>Наши · без комиссии</small>':'<label>Цена клиенту, ₽ · пусто для авто'+field('fixed',d.fixed||'','Автоматически',true)+'</label><label class=line><input type=checkbox data-k=later '+(d.later?'checked':'')+'> Доставка по факту</label>'

$('chooseQ').innerHTML=drafts.map((x,i)=>`<option value="${i}" ${x===d?'selected':''}>${esc(x.client||'Черновик')} · №${i+1}</option>`).join('')
$('inputsQ').innerHTML=field('client',d.client,d.own?'Максим, Андрей или Ульяна':'Имя клиента').replace('<input','<input list=qClients')+'<datalist id=qClients>'+(d.own?['Максим','Андрей','Ульяна']:clients).map(c=>'<option>'+esc(c)+'</option>').join('')+'</datalist>'
$('ratesQ').innerHTML=['Курс выкупа ₽/¥','Международная ₽/кг','По России ₽ за корзину'].map((l,i)=>{let k=['rate','tariff','rf'][i];return '<label class=line><span style="flex:none">'+l+'</span>'+field(k,d[k],i===2?'Отдельно':'Укажи',true)+'</label>'}).join('')
$('rowsQ').innerHTML=d.rows.map((r,i)=>`<article data-i="${i}">${[r.photo,r.second].filter(Boolean).map(url=>'<a target="_blank" rel="noopener" href="'+esc(url)+'"><img width="42" height="62" style="object-fit:cover;margin-right:5px" src="'+esc(url)+'"></a>').join('')}<div class=line><input type=checkbox data-k=on ${r.on?'checked':''}>${field('name',r.name,'Вещь')}<span style="width:85px;flex:none">${field('price',r.price,'Цена',true)}</span>¥</div>
<div class=line><select data-k=type>${Object.keys(weights).map(t=>'<option '+(t===r.type?'selected':'')+'>'+t+'</option>').join('')}</select>${field('size',r.size,'Размер')}<span style="width:64px;flex:none">${field('kg',r.kg,'Вес',true)}</span>кг</div>${r.note?'<small>'+esc(r.note)+'</small>':''}</article>`).join('')
update()
}
const num=x=>/^\d+([.,]\d+)?$/.test(String(x))?Number(String(x).replace(',','.')):NaN
function update(){
persist()
let a=d.rows.filter(r=>r.on),y=a.reduce((s,r)=>s+num(r.price),0),kg=a.reduce((s,r)=>s+num(r.kg),0),c=y*num(d.rate),fee=d.own?0:Math.max(500,Math.round(c*.1)),ship=Math.round(kg*num(d.tariff)+num(d.rf||'0')),total=d.fixed?Math.round(num(d.fixed)):Math.round(c)+fee+(d.later?0:ship)
let ok=!busy&&Number.isSafeInteger(total)&&total>0&&Number.isFinite(ship)&&c>0&&a.every(r=>num(r.price)>0&&num(r.kg)>0)
$('summaryQ').textContent=(d.rate?'Курс '+d.rate+' ₽ '+(d.date?'· ЦБ + 1 от '+d.date:'· вручную'):'Укажи курс')+' · Доставка РФ '+(d.rf?d.rf+' ₽':'отдельно')
$('infoQ').textContent=ok?y+' ¥ · Себестоимость '+rub(c)+(d.own?'':' · Заработок ≈ '+rub(total-c-(d.later?0:ship))+' · На каждого ≈ '+rub((total-c-(d.later?0:ship))/2))+' · Доставка ≈ '+rub(ship)+' за '+kg.toFixed(2)+' кг':'Проверь цену, курс и вес выбранных вещей'
$('totalQ').textContent=ok?(d.own?'Себес ≈ ':d.later?'Сейчас ≈ ':'Клиенту ≈ ')+rub(total)+(d.later?' + доставка':String(d.rf)?'':' + РФ'):'Выбрано вещей · '+a.length
$('copyQ').disabled=$('sendQ').disabled=!ok
$('messageQ').hidden=true
$('copyQ').textContent='Скопировать'
$('sendQ').textContent=d.own?'В «Наши»':'В заказы'
$('copyQ').hidden=!!d.own
$('messageQ').value='Предварительный расчёт\\n'.replace('\\n','\n')+a.map(r=>'• '+(r.name||r.type)+' '+r.size).join('\n')+'\n'+(d.later?'К выкупу ≈ '+rub(total)+'\nДоставка по факту, ориентир '+rub(ship):'Итого с доставкой ≈ '+rub(total))+(String(d.rf)?'':' + доставка по РФ')+'\nЦены уточню перед выкупом. Возможная пошлина и защита отдельно.'
return {a,fee,y,total,ship}
}
box.oninput=e=>{
let k=e.target.dataset.k;if(!k)return
let article=e.target.closest('article'),r=article?d.rows[article.dataset.i]:d
r[k]=['on','later'].includes(k)?e.target.checked:e.target.value
if(k==='client')$('chooseQ').selectedOptions[0].textContent=r.client||'Черновик'
if(k==='rate')d.date=''
if(k==='kg')r.manualKg=true
if(k==='type')r.manualKg=false
if(['size','type'].includes(k)&&!r.manualKg){
let size=parseFloat(r.size)
r.kg=r.type==='Кроссовки'&&size?(size<40?1.3:size<44?1.5:1.6):weights[r.type]
article.querySelector('[data-k=kg]').value=r.kg
}
update();changed()
}
async function rate(){
let target=d,old=d.rate;target.pending=true
try{
let j=await (await fetch('https://www.cbr-xml-daily.ru/daily_json.js',{cache:'no-store',signal:AbortSignal.timeout(9000)})).json()
let v=j.Valute.CNY.Value/j.Valute.CNY.Nominal
if(!(v>0&&Math.abs(Date.now()-Date.parse(j.Date))<6*86400000))throw Error()
target.pending=false;if(target.rate!==old||!drafts.includes(target))return
target.rate=(v+1).toFixed(4);target.date=j.Date.slice(0,10)
if(target===d){draw();changed()}
}catch{target.pending=false;if(target===d){$('paramsQ').open=true;$('statusQ').textContent='Курс не обновился. Проверь или введи курс выкупа вручную.'}}
}
function start(own=false){drafts=drafts.filter(x=>x.rows.length||x.client);d={...fresh(),own:!!own};drafts.push(d);draw();rate()}
$('refreshQ').onclick=rate
$('endQ').onclick=()=>box.close()
$('newQ').onclick=()=>start(d.own)
$('chooseQ').onchange=e=>{d=drafts[e.target.value];draw();if(!d.rate)rate()}
$('addQ').onclick=()=>{d.rows.push(row());draw();changed();$('rowsQ').lastChild.querySelector('[data-k=price]').focus()}
$('copyQ').onclick=async()=>{try{await navigator.clipboard.writeText($('messageQ').value);$('copyQ').textContent='Скопировано'}catch{let m=$('messageQ');m.hidden=false;m.select();m.scrollIntoView()}}
$('sendQ').onclick=()=>{
let {a,fee,y,total,ship}=update(),client=d.client.trim()
if(!client){$('inputsQ').firstChild.focus();return}
if(/[<>"&]/.test(client)||a.some(r=>/[<>"&]/.test(r.name+r.size)))return alert('Убери специальные символы из названий')
if(!confirm('Добавить '+a.length+' поз. для '+client+'? Проверь размеры и цены. Взвешивание и оплата отмечаются отдельно. Защита и пошлина считаются отдельно.'))return
let used=0,sum=0
const basket=uid()
let added=a.map((r,i)=>{
sum+=num(r.price)
let amount=i===a.length-1?fee:Math.round(fee*sum/y),commissionOverride=amount-used;used=amount
return {...blankItem(r.name||r.type,d.own?'Себе':client,d.own?'self':'order'),basket,participant:d.own?client:'',estimatedKg:r.kg,estimatedShip:ship*num(r.price)/y,quoteRate:d.rate,later:d.later,agreed:0,type:['Кроссовки','Туфли'].includes(r.type)?'shoes':'clothing',size:r.size,priceYuan:num(r.price),rateCost:num(d.rate),commissionOverride}
})
allocate(added,'agreed',total,yuan)
items.unshift(...added);if(!d.own&&!clients.includes(client))clients.push(client)
d.rows=d.rows.filter(r=>!r.on);d.fixed=''
let self=d.own
if(!d.rows.length){drafts=drafts.filter(x=>x!==d);d=drafts.at(-1)||fresh();if(!drafts.length)drafts.push(d)}
draw();box.close();save();go(self?2:1)
}
$('scanQ').onclick=()=>$('filesQ').click()
async function scan(file,worker){
const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
canvas.width=800;canvas.height=Math.round(800*bitmap.height/bitmap.width)
ctx.drawImage(bitmap,0,0,800,canvas.height);bitmap.close()
const H=canvas.height
function cyan(x,y){let i=(Math.floor(y*H)*800+x)*4;return pixels[i]<90&&pixels[i+1]>140&&pixels[i+2]>140}
let pixels=ctx.getImageData(0,0,800,H).data
const panel=cyan(100,.92)&&cyan(680,.92)
async function read(x,y,w,h,mode=6){
await worker.setParameters({tessedit_pageseg_mode:String(mode)})
if(mode===7&&x>30&&x!==218){
let crop=document.createElement('canvas');crop.width=w*2;crop.height=Math.floor(h*H)*2
crop.getContext('2d').drawImage(canvas,x,Math.round(y*H),w,Math.floor(h*H),0,0,crop.width,crop.height)
return (await worker.recognize(crop,{rectangle:{left:0,top:0,width:crop.width,height:crop.height}})).data.text.trim()
}
return (await worker.recognize(canvas,{rectangle:{left:x,top:Math.floor(y*H),width:w,height:Math.floor(h*H)}})).data.text.trim()
}
let text=await read(26,.47,748,.18,11)
let name=(text.match(/^[A-Za-z][A-Za-z0-9 .-]{2,}/m)||[''])[0].trim()
let type=/jordan|nike|adidas/i.test(text)?'Кроссовки':/dickies/i.test(text)&&/28.6/i.test(text)?'Сумка':/fabricate/i.test(text)?'Туфли':'Другое'
let price='',size=''
let title=panel?'':await read(32,.58,355,.021,7)
if(!panel)text+=' '+title
let brand=text.match(/(?:Jordan|Nike|Dickies|TH FABRICATE|IOTS|CJJVJJ)[ A-Za-z0-9.]*/i)
name=brand?brand[0].trim():''
if(/IOTS/i.test(text)){name='Ушанка IOTS';type='Ушанка'}
if(/CJJ/i.test(text)){name='Шапка '+name;type='Шапка'}
if(type==='Сумка')name='Сумка Dickies'
if(type==='Туфли')name='Туфли TH Fabricate'
if(/Torch/i.test(text))name='Nike Air Max Torch 4'
if(/Jordan/i.test(text))name=text.match(/Jordan.*?Plus/i)?.[0]||name
function dark(x,y){return pixels[(y*800+x)*4]<195}

if(panel){
let bottom=await read(218,.899,162,.036,7)
price=(bottom.match(/\d{2,5}/)||[''])[0]
for(let y=Math.floor(H*.34);y<H*.84;y++){
for(let x of [19,212,405,598]){
if(!dark(x+30,y)||!dark(x+145,y)||!dark(x+90,y))continue
if(![x-2,x-1,x,x+1,x+2].some(z=>dark(z,y+30)&&dark(z,y+115)))continue
size=((await read(x+40,(y+38)/H,100,45/H,7)).match(/\\d{2}(?:\\.5)?/)||[''])[0]
if(size)break
}
if(size)break
}
}else{
for(let y=Math.floor(H*.36);y<H*.87;y++){
if(!cyan(732,y/H)||!cyan(730,(y+7)/H)||cyan(680,y/H))continue
let val=await read(638,(y-9)/H,69,46/H,7)
let sz=await read(34,(y-9)/H,68,46/H,7)
price=(val.match(/\\d{2,5}/)||[''])[0]
size=(sz.match(/\\d{2}(?:\\.5)?/)||[''])[0]+'?'
if(!price)return {...row('','', 'Другое',size),panel:true,list:true}
return {...row('',price,'Другое',size),panel:true,list:true,note:'Проверь размер по сердечку'}
}
for(let y of [.54,.482]){
let raw=await read(25,y,120,.037,7)
let match=raw.match(/\d{2,5}/)
if(match){price=match[0];break}
}

}
return {...row(panel?'':name,price,type,size),panel,note:'Проверь цену, размер и вес'}
}
$('filesQ').onchange=async e=>{
let files=[...e.target.files];e.target.value='';if(!files.length)return
busy=true;$('endQ').disabled=true;let worker
$('newQ').disabled=$('chooseQ').disabled=$('scanQ').disabled=true;update()
try{
$('statusQ').textContent='Загружаю распознавание…'
if(!window.Tesseract)await new Promise((resolve,reject)=>{let s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=resolve;s.onerror=reject;document.head.append(s)})
worker=await Tesseract.createWorker('eng')
let batch=[]
for(let f of files){
$('statusQ').textContent='Разбираю '+(batch.length+1)+' / '+files.length
try{batch.push({...await scan(f,worker),photo:URL.createObjectURL(f)})}catch{batch.push({...row(),note:f.name+' · введи вручную'})}
}
for(let r of batch.filter(r=>!r.panel)){
let pairs=batch.filter(p=>p.panel&&p.price&&p.price===r.price)
if(!pairs.length&&r.type==='Кроссовки'&&batch.filter(x=>!x.panel&&x.type==='Кроссовки'&&!batch.some(p=>p.panel&&p.price===x.price)).length===1)pairs=batch.filter(p=>p.list&&!p.price)
if(pairs.length===1&&batch.filter(p=>!p.panel&&p.price===r.price).length===1){
let p=pairs[0];r.size=p.size||r.size;r.note+=' · два скрина с одной ценой';r.second=p.photo;p.merged=true
}}
d.rows.push(...batch.filter(r=>!r.merged));for(const r of batch)if(r.type==='Кроссовки'&&parseFloat(r.size))r.kg=parseFloat(r.size)<40?1.3:parseFloat(r.size)<44?1.5:1.6
$('statusQ').textContent='Проверь строки перед отправкой. Совпадающие цены могут относиться к разным вещам.'
}catch{$('statusQ').textContent='Распознавание недоступно. Проверь интернет или добавь строки вручную.'}
finally{busy=false;$('endQ').disabled=false;$('newQ').disabled=$('chooseQ').disabled=$('scanQ').disabled=false;draw();changed();worker?.terminate()}
}
document.addEventListener('paste',ev=>{
 if(!box.open||busy)return
 const files=Array.from(ev.clipboardData.files).filter(f=>f.type.startsWith('image/'))
 if(files.length){ev.preventDefault();$('filesQ').onchange({target:{files}})}
})
window.reloadQuotes=()=>{drafts=read(key,[]);d=drafts.at(-1)||fresh();if(!drafts.length)drafts.push(d)}
window.reloadQuotes()
window.openQuote=(i,self=false)=>{if(i==null)start(self);else{d=drafts[i];draw()}box.showModal()}
window.removeDraft=i=>{if(confirm('Удалить этот черновик?')){backup();drafts.splice(i,1);persist();changed();render()}}
box.oncancel=ev=>{if(busy)ev.preventDefault()};box.onclose=()=>{render()}
new MutationObserver(()=>{if(box.open&&!d.rate&&!d.pending)rate()}).observe(box,{attributes:true,attributeFilter:['open']})
})()
