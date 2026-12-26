'use strict'
const get=id=>document.getElementById(id), page=get('page'),sheet=get('sheet'),form=get('editor')
const read=(k,f)=>JSON.parse(localStorage.getItem(k)||'null')??f,put=(k,v)=>localStorage.setItem(k,JSON.stringify(v))
const IK='poizon_items_v1',CK='poizon_clients_v1',SK='poizon_settings_v1',DK='poizon.quotes.1',AK='poizon_server_sync_config_v1'
let items=read(IK,[]),clients=read(CK,[]),settings=read(SK,{intlRate:680}),syncConfig=read(AK,null),archive=[],tab=0,dirty=read('v2dirty',false),rev=0,timer,sending=false
const uid=()=>crypto.randomUUID(),escapeHtml=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),e=escapeHtml
const rub=x=>Number(x.toFixed(2)).toLocaleString('ru')+' ₽',sum=(a,f)=>a.reduce((s,r)=>s+f(r),0),own=x=>x.kind==='self',person=x=>own(x)?(x.participant||x.name.trim().split(/\s+/).pop()).replace(/^Уля$/,'Ульяна'):x.client||'Без имени'
const yuan=x=>+x.priceYuan*(+x.qty||1)||0
const moneyRound=n=>Math.round((n+Number.EPSILON)*100)/100
const cardFee=x=>+x.priceYuan>200?moneyRound(+x.priceYuan*.03)*(+x.qty||1):0
const charge=x=>x.buyCharge!==undefined?+x.buyCharge:yuan(x)
const base=x=>x.buyRub!==undefined?+x.buyRub:charge(x)*x.rateCost||0
const shipping=x=>['deliveryIntl','deliveryRf','riskProtection','customsActual'].reduce((s,k)=>s+(+x[k]||0),0), cost=x=>base(x)+shipping(x),paid=x=>+x.received||0,net=x=>paid(x)-cost(x)
function blankItem(name,client,kind){return {id:uid(),name,client,kind,stage:'draft',qty:1,purchaseTag:'',deliveryIntl:'',deliveryRf:'',riskProtection:'',customsActual:'',weightKg:'',createdAt:Date.now()}}
const group=(a,f)=>Array.from(new Set(a.map(f)),k=>[k,a.filter(x=>f(x)===k)])
function status(t){get('status').textContent=t+' ›'}
const url=()=>syncConfig.url+'/workspaces/'+encodeURIComponent(syncConfig.workspace)
async function request(path,data){
 const r=await fetch(path,{method:data?'PUT':'GET',headers:{Authorization:'Bearer '+syncConfig.key,'Content-Type':'application/json'},body:data?JSON.stringify({data}):undefined,signal:AbortSignal.timeout(15000)})
 if(r.status===404&&!data)return null
 if(!r.ok)throw Error('Сервер '+r.status)
 return r.json()
}
const payload=()=>({items,clients,settings,drafts:read(DK,[])})
function backup(){put('poizon.restore.'+Date.now(),payload())}
function save(){
 put(IK,items);put(CK,clients);put(SK,settings);changed();render()
}
function changed(){
 rev++;dirty=true;put('v2dirty',true);clearTimeout(timer)
 if(syncConfig){status('Сохраняю');timer=setTimeout(()=>sync(),1300)}
}
function canon(o){return JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v)}
async function sync(manual=false){
 if(!syncConfig||sending)return
 sending=true
 const start=rev,path=url()
 try{
  const remote=await request(path),stamp=remote?.updated_at||'',last=read('v2stamp'+path,null)
  if(start!==rev||!syncConfig||path!==url())return
  const p=payload(),other=remote?.data
  if(other&&(!Array.isArray(other.items)||!Array.isArray(other.clients)))throw Error('Проверь данные сервера')
  let push=dirty||!remote
  if(!remote&&!manual)throw Error('Проверь код в настройках')
  if(other&&stamp!==last){
   const same=canon(other.items)===canon(items)&&canon(other.clients)===canon(clients)&&canon(other.settings)===canon(settings)
   const hasDrafts=p.drafts.some(x=>x.rows.length||x.client)
   if(same&&!other.drafts){push=hasDrafts}
   else if((dirty||last===null&&(items.length||hasDrafts))&&canon(other)!==canon(p)){
    if(!manual)throw Error('Нужна сверка в настройках')
    backup()
    if(confirm('Данные отличаются. Загрузить серверную версию? Локальная копия останется в резерве.'))push=false
    else if(confirm('Заменить серверную версию текущей?'))push=true
    else throw Error('Сверка отложена')
   }else push=false
   if(!push){
    if(sheet.open||get('quote').open)throw Error('Закрой форму и обнови')
    if(!same||hasDrafts)backup()
    items=other.items;clients=other.clients;settings=other.settings||settings
    put(IK,items);put(CK,clients);put(SK,settings)
    if(other.drafts){put(DK,other.drafts);window.reloadQuotes?.()}
    render()
   }
  }
  const response=push?await request(path,p):remote
  put('v2stamp'+path,response.updated_at)
  if(!syncConfig||url()!==path)return
  if(start===rev){dirty=false;put('v2dirty',false);status('Синхронизировано')}
 }catch(err){status(err.message);if(manual)alert(err.message)}
 finally{sending=false;if(start!==rev){clearTimeout(timer);timer=setTimeout(()=>sync(),1400)}}
}
async function historyLoad(){
 if(!syncConfig)return
 const path=url()
 try{const h=await request(path+'-history-v1');if(syncConfig&&path===url()){archive=h?.data?.groups||[];render()}}catch{status('Архив не загружен')}
}

const tabs=['Расчёт','Заказы','Наши','Итоги','Настройки']
const icons=['M5 2h14v20H5z M8 7h8 M8 12h2m4 0h2M8 17h2m4 0h2','M2 7l10-5 10 5v10l-10 5-10-5z M2 7l10 5 10-5M12 12v10','M3 21v-2a6 6 0 0 1 12 0v2M9 10a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 3q7 4 0 8M17 14q5 1 5 7','M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z']
let actions=[],filter=''
function btn(label,fn,cls=''){return '<button type="button" class="'+cls+'" data-fn="'+(actions.push(fn)-1)+'">'+label+'</button>'}
document.addEventListener('click',ev=>{let b=ev.target.closest('[data-fn]');if(b)actions[b.dataset.fn]?.()})
const list=(a,f)=>a.map(f).join(''),card=(title,body,right='')=>`<details><summary><span>${title}</span><em>${right}</em></summary>${body}</details>`,line=(name,value)=>`<div class=line><span>${name}</span><b>${value}</b></div>`
function go(i){tab=i;filter='';render();window.scrollTo(0,0)}
function render(){
 if(sheet.open)return
 actions=[]
 document.querySelector('nav').innerHTML=list(icons,(p,i)=>btn(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${p}"/></svg>${tabs[i]}`,()=>go(i),i===tab?'active':''))
 page.innerHTML='<h1>'+tabs[tab]+'</h1>'+[home,orders,personal,stats,prefs][tab]()
}
function home(){
 let drafts=read(DK,[]).map((x,i)=>({...x,i})).filter(x=>x.rows.length||x.client)
 return '<section class=hero><small>Курс ЦБ + 1 ₽ · 10% за корзину, от 500 ₽</small><strong>Сколько выйдет?</strong>'+btn('＋ Рассчитать заказ',()=>openQuote())+'</section><h3>Черновики · '+drafts.length+'</h3>'+
 (list(drafts.reverse(),x=>{
 let a=x.rows.filter(r=>r.on),y=sum(a,r=>Number(String(r.price).replace(',','.'))||0)
 return '<section>'+line(e(x.client||'Без имени'),y+' ¥')+'<small>'+e(a.map(r=>r.name||r.type).join(' · '))+'</small><div class=actions>'+btn('Продолжить',()=>openQuote(x.i))+btn('Удалить',()=>removeDraft(x.i))+'</div></section>'
 })||'<small>Добавь скриншоты или просто введи цены в юанях. Расчёт сохранится здесь.</small>')+
 '<h3>В работе</h3>'+btn('Открыть заказы · '+active().length+' поз.',()=>go(1))
}
const visibleItems=()=>items.filter(x=>!x.removed&&!x.removedOrder)
const active=()=>visibleItems().filter(x=>x.stage!=='delivered')
const nameOf=x=>x.name+(x.size?' · '+x.size:'')
const basket=x=>x.basket||x.client+' · '+x.purchaseTag
const orderName=x=>x.orderName||person(x)
const basketItems=id=>visibleItems().filter(x=>!own(x)&&basket(x)===id)
const steps={draft:'Ждёт оплаты',paid:'Выкупить',bought:'Добавить трек',shipping:'В пути на склад',customs:'На складе',rf:'В пути в СПб',spb:'Выдать',delivered:'Выдано'}
const label=x=>x.stage==='bought'&&x.track?'Занести в РАКЕТУ':steps[x.stage]||'Проверить'
const step=x=>own(x)&&x.stage==='draft'?'Выкупить':label(x)
const cash=a=>sum(a,paid)-sum(a,cost)
function entry(x){
 const purchaseNote=x.buyCharge!==undefined?' · списание '+charge(x)+' ¥':''
 return '<div class=row>'+line(e(nameOf(x)),btn('Изменить',()=>edit(x)))+'<small>'+e(person(x))+' · '+yuan(x)+' ¥'+purchaseNote+' · '+rub(cost(x))+(x.weightKg?' · '+x.weightKg+' кг':'')+'</small><small>'+e(x.returnPending?'Возврат ожидается':step(x))+' '+e(x.track)+'</small></div>'
}
function orderGroup(a,title,quickActions=false){
 let customers=a.filter(x=>!own(x)), personalOnly=!customers.length
 let content=list(group(a,x=>own(x)?person(x):basket(x)),([,g])=>{
  const personal=own(g[0]),id=basket(g[0]), all=personal?g:basketItems(id)
  const discount=personal?0:orderDiscount(all)
  const balance=moneyRound(sum(all,due)-sum(all,paid))
  const knownShipping=all.every(x=>x.deliveryIntl!==''&&x.deliveryIntl!=null&&x.deliveryRf!==''&&x.deliveryRf!=null)
  return '<h3>'+e(orderName(g[0]))+'</h3>'+line('Себестоимость позиций',rub(sum(g,cost)))+
   (personal?'':line('Согласовано за заказ',rub(sum(all,x=>+x.agreed||0)))+
    (discount?line('Скидка','−'+rub(discount))+line('После скидки',rub(sum(all,x=>+x.agreed||0)-discount)):'')+line('Получено',rub(sum(all,paid)))+
    line(balance<0?'Переплата':'Осталось получить',rub(Math.abs(balance)))+
    (!knownShipping?'<small>Фактическая доставка ещё не полностью внесена.</small>':'')+
    '<div class=actions>'+(!quickActions?btn('Состав',()=>composition(id))+btn('Выкуп картой',()=>purchase(id,'card')):'')+btn('Оплата клиента',()=>payment(all))+'</div>')+list(g,entry)
 })
 const open=a.filter(x=>x.stage!=='delivered')
 if(open.length){
 content+='<div class=actions>'+btn('Этап и трек',()=>stage(open))+btn('Доставка',()=>expenses(a))+(!personalOnly?btn('Сообщение',()=>message(a)):'')+'</div>'
 }
 const details=card(e(title)+'<small>'+e([...new Set(a.map(person))].join(' · '))+' · '+a.length+' поз.</small>',content,rub(sum(a,cost))+'<small>себес</small>')
 if(!quickActions||personalOnly)return details
 const id=basket(customers[0])
 return '<section class="order-with-actions">'+details+'<div class=actions>'+
  btn('Состав',()=>composition(id))+btn('Выкуп картой',()=>purchase(id,'card'))+btn('Удалить',()=>removeOrder(id),'danger')+'</div></section>'
}
function orders(){
 const a=active(),unassigned=a.filter(x=>!x.purchaseTag||x.purchaseTag.startsWith('Корзина '))
 const batches=group(visibleItems().filter(x=>x.purchaseTag&&!x.purchaseTag.startsWith('Корзина ')),x=>x.purchaseTag).filter(([,g])=>g.some(x=>a.includes(x)))
 return '<div class=actions>'+btn('＋ Объединить',()=>combine(unassigned),'primary')+btn('Курс выкупа',()=>exchange(a))+'</div>'+trash()+
 (a.length?'<section>'+list(group(a,step),([s,g])=>'<div class=row>'+line(btn(e(s),()=>stage(g)),g.length+' поз.')+'</div>')+'</section>':'<section>Все заказы закрыты</section>')+
 (unassigned.length?'<h3>До объединения</h3>'+list(group(unassigned,basket),([,g])=>orderGroup(g,orderName(g[0]),true)):'')+
 (batches.length?'<h3>Объединения РАКЕТЫ</h3>'+list(batches,([k,g])=>orderGroup(g,k)):'')+
 '<h3>Выдано клиентам</h3>'+list(group(visibleItems().filter(x=>!own(x)&&x.stage==='delivered'),basket),([,g])=>orderGroup(g,orderName(g[0])))+historyCards(false)
}
function historyCards(self){
 return '<h3>История из Excel</h3>'+list([...archive].reverse(),g=>{
 let a=g.rows.filter(x=>x.own===self&&(!self||!filter||x.person.startsWith(filter)))
 if(!a.length)return ''
 return card(e(g.title)+'<small>'+e([...new Set(a.map(x=>x.person))].join(' · '))+'</small>',list(group(a,x=>x.person),([p,rows])=>'<h3>'+e(p)+'</h3>'+line(rows.every(x=>x.delivery!=null)?'С доставкой':'Только выкуп',rub(sum(rows,x=>x.cost+(rows.every(y=>y.delivery!=null)?x.delivery:0))))+list(rows,x=>'<div class=row>'+e(nameOf(x))+'<small>'+[x.yuan?x.yuan+' ¥':'',x.kg?x.kg+' кг':'',rub(x.cost)+' выкуп',x.delivery!=null?rub(x.delivery)+' доставка':'',!self&&x.paid?rub(x.paid)+' получено':''].filter(Boolean).join(' · ')+'</small></div>'))+(!self?e(g.note):''),a.length+' поз.')
 })
}
function personal(){
 let a=items.filter(x=>own(x)&&(!filter||person(x).startsWith(filter)))
 return btn('＋ Добавить для нас',()=>openQuote(undefined,true),'primary')+'<div class=actions>'+list(['','Максим','Андрей','Ульяна'],p=>btn(p||'Все',()=>{filter=p;render()},filter===p?'primary':''))+'</div>'+
 '<section>'+line('В приложении',rub(sum(a,cost)))+list(group(a,person),([p,g])=>line(e(p),rub(sum(g,cost))))+'</section>'+
 list(group(a,x=>x.purchaseTag||'Пока без отправки'),([k,g])=>card(e(k),list(group(g,person),([p,r])=>'<h3>'+e(p)+' · '+rub(sum(r,cost))+'</h3>'+list(r,entry)),rub(sum(g,cost))))+historyCards(true)
}
function stats(){
 const a=visibleItems().filter(x=>!own(x)&&x.stage==='delivered'&&x.received!=null),old=sum(archive,g=>g.profit||0),total=old+cash(a),half=Math.floor(Math.round(total*100)/2)/100
 return '<section class=hero><small>Заработали вместе · включая архив</small><strong>'+rub(total)+'</strong>'+line('Максим',rub(half))+line('Андрей',rub(total-half))+'<small>Доли 50/50 до взаиморасчётов</small></section><section>'+line('Выдано · '+a.length+' поз.',rub(cash(a)))+line('Получено',rub(sum(a,paid)))+line('Выкуп',rub(sum(a,base)))+line('Доставка и сборы',rub(sum(a,shipping)))+'<small>Личные покупки исключены. Без записи оплаты прибыль не учитывается.</small></section>'+
 card('Архив · оценка',list(archive,g=>line(e(g.title),g.profit==null?'—':rub(g.profit))),rub(old))+
 '<h3>По клиентам</h3>'+list(group(a,person),([p,g])=>'<section>'+line(e(p),rub(cash(g)))+'</section>')
}

window.recognizer=async lang=>{
 if(!window.Tesseract)await new Promise((ok,fail)=>{let s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=ok;s.onerror=fail;document.head.append(s)})
 return Tesseract.createWorker(lang)
}
function prefs(){
 return '<section>'+line('Комиссия корзины','10% · от 500 ₽')+line('Курс','ЦБ + 1 ₽')+line('Китай → РФ',settings.intlRate+' ₽/кг')+line('РФ · ориентир',rub(settings.rfEstimate??500))+'<div class=actions>'+btn('Тарифы',()=>modal('Ориентиры доставки',field('intl','Международная, ₽/кг',settings.intlRate)+field('rf','РФ на корзину, ₽',settings.rfEstimate??500),f=>{settings.intlRate=+f.intl;settings.rfEstimate=+f.rf;save()}))+'</div><small>Для новых расчётов. По РФ можно изменить сумму для конкретного заказа.</small></section>'+
 '<section><h3>Синхронизация</h3>'+e(syncConfig?.workspace||'Только на устройстве')+'<div class=actions>'+(syncConfig?btn('Обновить',()=>sync(true))+btn('Отключить',()=>{if(!sending&&confirm('Отключить? Заказы останутся на устройстве.')){syncConfig=null;localStorage.removeItem(AK);archive=[];status('Локально');render()}}):btn('Подключить',connect))+'</div></section>'+
 btn('Скачать копию',()=>download({...payload(),archive}))+list(Object.keys(localStorage).filter(k=>k.startsWith('poizon.restore.')),k=>'<p>'+btn('Копия от '+new Date(+k.split('.').pop()).toLocaleString('ru'),()=>download(read(k,{})))+'</p>')
}
function download(p){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(p)],{type:'application/json'}));a.download='poizon-'+Date.now()+'.json';a.click()}
function connect(){modal('Сервер Poizon',field('key','Секретный ключ','','password')+field('workspace','Код пространства','','text'),f=>{
 if(!/^[a-zA-Z0-9_-]{3,64}$/.test(f.workspace))return false
 syncConfig={...f,url:'https://prvrt.ru/poizon-sync'};put(AK,syncConfig);render();sync(true);historyLoad()
})}
function field(key,l,v='',type='number',optional=false){return `<label>${l}<input name="${key}" type="${type}" value="${e(v)}" ${type==='number'?'min=0 step=any inputmode=decimal':''} ${optional?'':'required'}></label>`}
function modal(title,html,done){
 get('title').textContent=title
 form.oninput=null;form.innerHTML=html+'<button class=primary>Сохранить</button>'
 form.onsubmit=ev=>{ev.preventDefault();const f=Object.fromEntries(new FormData(form));if(done(f)!==false){sheet.close();render()}}
 sheet.showModal()
}
function choose(a,checked=true){
 return list(a,(x,i)=>`<label class="line row"><input type=checkbox name="pick${i}" ${checked?'checked':''}><span style="flex:1">${e(person(x))} · ${e(nameOf(x))}</span>${yuan(x)} ¥</label>`)
}
function picked(a,f){return a.filter((x,i)=>f['pick'+i])}
function edit(x){
 modal('Вещь',field('name','Название',x.name,'text')+field('size','Размер',x.size,'text',true)+field('priceYuan','Цена за единицу, ¥',x.priceYuan)+field('rateCost','Курс выкупа, ₽',x.rateCost)+field('weightKg','Вес со склада, кг',x.weightKg,'number',true)+field('track','Трек Poizon',x.track,'text',true)+(own(x)?field('participant','Чья вещь',person(x),'text'):'')+
 '<small>Изменения не пересчитывают уже распределённую доставку.</small>',f=>{Object.assign(x,f);save()})
}
function allocate(a,key,value,weight){
 let total=sum(a,weight),acc=0,used=0
 a.forEach((x,i)=>{acc+=weight(x);let end=Math.round(value*100*(total?acc/total:(i+1)/a.length));x[key]=(end-used)/100;used=end})
}
function trash(){
 const deleted=group(items.filter(x=>x.removedOrder),basket)
 const positions=items.filter(x=>x.removed&&!x.removedOrder)
 const body=list(deleted,([id,rows])=>'<p>'+line(e(orderName(rows[0]))+' · '+rows.filter(x=>!x.removed).length+' поз.',btn('Восстановить',()=>{
  items.filter(x=>!own(x)&&basket(x)===id).forEach(x=>delete x.removedOrder)
  save()
 }))+'</p>')+list(positions,x=>'<p>'+line(e(orderName(x)+' · '+nameOf(x)),btn('Вернуть вещь',()=>restorePosition(x)))+'</p>')
 return card('Корзина удалённых · '+(deleted.length+positions.length),body||'<small>Пока пусто.</small>')
}
function restorePosition(x){
 const remaining=basketItems(basket(x))
 if(remaining.length){
  x.orderName=remaining[0].orderName
  x.orderDiscount=remaining[0].orderDiscount
 }
 delete x.removed
 save()
}
function composition(id){
 const a=basketItems(id)
 if(!a.length)return
 const first=a[0]
 const lines=list(a,(x,i)=>'<div class=row>'+field('name'+i,'Название вещи',x.name,'text')+
  '<label class=line><input type=checkbox name="remove'+i+'">'+
  (['draft','paid'].includes(x.stage)&&x.buyCharge===undefined?'Убрать из состава':'Отметить возврат · расход останется')+'</label>'+
  (x.returnPending?'<small>Возврат ожидается</small>':'')+'</div>')
 modal('Состав заказа',field('orderName','Название заказа',orderName(first),'text')+lines+
  '<details><summary>＋ Добавить вещь</summary>'+field('newName','Название','','text',true)+
  field('newSize','Размер','','text',true)+field('newPrice','Цена Poizon, ¥','','number',true)+
  field('newAgreed','Доплата клиента, ₽ · если согласована','','number',true)+'</details>'+
  '<p><button id="removeOrder" type="button">Удалить заказ целиком</button></p>',f=>{
  const name=f.orderName.trim()
  if(!name||a.some((x,i)=>!f['name'+i].trim()))return false
  const hasNew=!!f.newName.trim()
  if(hasNew?!(+f.newPrice>0):[f.newPrice,f.newSize,f.newAgreed].some(Boolean)){
   alert('Для новой вещи укажи название и цену в юанях.');return false
  }
  const remove=a.filter((x,i)=>f['remove'+i]&&['draft','paid'].includes(x.stage)&&x.buyCharge===undefined)
  if(remove.length===a.length&&!hasNew){alert('Чтобы убрать весь заказ, нажми «Удалить заказ целиком».');return false}
  const retained=a.filter(x=>!remove.includes(x))
  const received=sum(a,paid)
  if(remove.length&&!confirm('Убрать '+remove.length+' поз.? Их согласованная стоимость будет вычтена, а полученная оплата сохранится.'))return false
  if(remove.length)backup()
  a.forEach((x,i)=>{
   x.basket=id
   x.orderName=name
   x.name=f['name'+i].trim()
   if(remove.includes(x)){x.removed=true;delete x.received}
   else if(f['remove'+i])x.returnPending=true
  })
  if(hasNew){
   const added={...blankItem(f.newName.trim(),first.client,'order'),basket:id,orderName:name,
    orderDiscount:first.orderDiscount||0,size:f.newSize.trim(),priceYuan:+f.newPrice,rateCost:first.quoteRate||first.rateCost,
    agreed:+f.newAgreed||0,later:first.later}
   items.unshift(added);retained.push(added)
  }
  if(remove.length&&received)allocate(retained,'received',received,x=>+x.agreed||0)
  save()
 })
 get('removeOrder').onclick=()=>removeOrder(id)
}
function removeOrder(id){
 const current=basketItems(id)
 if(!current.length||!confirm('Переместить «'+orderName(current[0])+'» · '+current.length+' поз. в корзину? Его можно восстановить.'))return
 backup()
 items.filter(x=>!own(x)&&basket(x)===id).forEach(x=>{x.basket=id;x.removedOrder=true})
 if(sheet.open)sheet.close()
 save()
}
function purchase(id,defaultMethod='standard'){
 const a=basketItems(id)
 if(!a.length)return
 const method=a.find(x=>x.buyMethod)?.buyMethod||defaultMethod
 const gross=sum(a,x=>+x.agreed||0)
 const priceFields=list(a,(x,i)=>'<div class=row><b>'+e(nameOf(x))+'</b><small id="buyLine'+i+'"></small>'+
  field('charge'+i,'Списание по чеку, ¥ · пусто для расчёта',x.buyChargeExact??'','number',true)+'</div>')
 modal('Выкуп · '+orderName(a[0]),
  '<label>Способ оплаты<select name="method"><option value="standard">Баланс Alipay</option><option value="card" '+(method==='card'?'selected':'')+'>Карта через Alipay (RedotPay)</option></select></label>'+
  '<small>Для карты считаем 3% на всю цену позиции дороже 200 ¥ за единицу. Списание из чека имеет приоритет.</small>'+
  priceFields+field('rate','Фактический курс, ₽/¥ · пусто сохраняет текущий','','number',true)+
  field('rub','Фактически списано за все вещи, ₽','','number',true)+
  '<div class=line>'+field('usd','Либо списано, $','','number',true)+field('usdRate','Твой курс, ₽/$','','number',true)+'</div>'+
  field('discount','Скидка клиенту, ₽',orderDiscount(a))+ '<p id="buySummary"></p>'+
  '<label class=line><input name="bought" type=checkbox> Отметить ожидающие позиции как выкупленные</label>'+
  '<small>Пустые поля расходов сохраняют ранее записанную себестоимость, если сумма в юанях и курс остались прежними.</small>',f=>{
  const charges=a.map((x,i)=>purchaseCharge(x,f,i))
  if(charges.some(x=>x<=0)){alert('Для каждой вещи нужна положительная цена или сумма из чека.');return false}
  if(+f.discount>gross){alert('Скидка больше согласованной суммы.');return false}
  if((f.usd==='' )!==(f.usdRate==='')||f.rub!==''&&f.usd!==''){
   alert('Введи либо рубли, либо доллары и их курс.');return false
  }
  const actual=f.rub!==''?+f.rub:f.usd!==''?+f.usd*+f.usdRate:null
  if(actual!==null&&actual<=0||f.rate!==''&&+f.rate<=0){alert('Списание и курс должны быть больше нуля.');return false}
  if(actual===null&&a.some((x,i)=>x.buyRub!==undefined&&(charge(x)!==charges[i]||f.rate!==''))){
   alert('При изменении списания или курса укажи новую фактическую сумму в ₽ или $.');return false
  }
  a.forEach((x,i)=>{
   x.buyMethod=f.method;x.buyCharge=charges[i];x.buyChargeExact=f['charge'+i]
   x.orderDiscount=+f.discount
   if(f.rate!=='')x.rateCost=+f.rate
   if(f.bought&&['draft','paid'].includes(x.stage))x.stage='bought'
  })
  if(actual!==null)allocate(a,'buyRub',actual,charge)
  save()
 })
 function preview(){
  const f=Object.fromEntries(new FormData(form))
  a.forEach((x,i)=>{
   const amount=purchaseCharge(x,f,i)
   get('buyLine'+i).textContent=yuan(x)+' ¥ · '+(f['charge'+i]!==''?'по чеку':'+ '+moneyRound(amount-yuan(x))+' ¥ комиссия')+' · к оплате '+amount+' ¥'
  })
  get('buySummary').textContent='К списанию '+moneyRound(sum(a,(x)=>purchaseCharge(x,f,a.indexOf(x))))+' ¥ · клиенту после скидки '+rub(gross-(+f.discount||0))
 }
 form.oninput=preview
 preview()
}
function purchaseCharge(x,f,i){
 const exact=f['charge'+i]
 return exact!==''?+exact:moneyRound(yuan(x)+(f.method==='card'?cardFee(x):0))
}
const orderDiscount=a=>Math.min(sum(a,x=>+x.agreed||0),Math.max(0,+a[0]?.orderDiscount||0))
function due(x){
 const a=basketItems(basket(x)),subtotal=sum(a,r=>+r.agreed||0),price=+x.agreed||0
 const i=a.indexOf(x),before=sum(a.slice(0,Math.max(0,i)),r=>+r.agreed||0)
 const discount=orderDiscount(a)
 const share=subtotal?moneyRound(discount*(before+price)/subtotal)-moneyRound(discount*before/subtotal):0
 return moneyRound(price-share+(x.later?shipping(x):0))
}
function payment(a){modal('Деньги от клиента',choose(a)+field('amount','Всего получено, ₽ · заменит прежнюю сумму',Number((sum(a,due)||sum(a,paid)).toFixed(2))),f=>{
 let g=picked(a,f);if(!g.length)return false
 allocate(g,'received',+f.amount,x=>due(x)||base(x));g.forEach(x=>{if(x.stage==='draft'&&+f.amount)x.stage='paid'});save()
})}
function exchange(a){
 modal('Пополнение Alipay',field('rub','Андрей потратил, ₽ с комиссией')+field('usd','Передал тебе, $ · можно пропустить','','number',true)+field('cny','Зачислено в Alipay, ¥')+'<p id=calc></p>Выбери вещи для этого курса'+choose(a,false),f=>{
 let g=picked(a,f);if(!g.length||!(+f.rub&&+f.cny))return false
 if(g.some(x=>x.buyRub!==undefined)){alert('Точная сумма выкупа уже внесена. Для её изменения открой «Выкуп».');return false}
 if(sum(g,yuan)>+f.cny&&!confirm('Покупки больше пополнения. Применить этот курс ко всем выбранным?'))return false
 let id=uid();g.forEach(x=>{x.rateCost=f.rub/f.cny;x.exchange={id,rub:f.rub,usd:f.usd,cny:f.cny}});save()
 })
 form.oninput=()=>{let f=Object.fromEntries(new FormData(form));if(get('calc'))get('calc').textContent=+f.cny?(f.rub/f.cny).toFixed(4)+' ₽/¥ · остаток '+(f.cny-sum(picked(a,f),yuan)).toFixed(2)+' ¥':''}
}
function combine(a){
 let k=1;while(items.some(x=>x.purchaseTag==='Ракета №'+k))k++
 const tags=[...new Set(active().map(x=>x.purchaseTag).filter(t=>t&&!t.startsWith('Корзина ')&&!items.some(x=>x.purchaseTag===t&&(+shipping(x)||x.stage==='delivered'))))]
 if(!a.length)return alert('Все вещи уже объединены')
 modal('Собрать отправление','<select name=tag>'+list(['Ракета №'+k,...tags],t=>'<option>'+e(t)+'</option>')+'</select>'+choose(a,false),f=>{
 let g=picked(a,f);if(!g.length)return false
 g.forEach(x=>{x.basket=basket(x);x.purchaseTag=f.tag});save()
 })
}
function stage(a){
 const stages={...steps,bought:'Выкуплено · жду трек',shipping:'Трек зарегистрирован в РАКЕТЕ',customs:'На складе РАКЕТЫ',delivered:'Выдано'}
 modal('Обновить выбранные вещи','<a href="https://raketacn.ru/" target="_blank" rel=noopener>Открыть РАКЕТУ ↗</a>'+'<label>Скрин трека<input type=file id=trackPic accept="image/*"></label><small id=trackNote></small>'+field('track','Общий трек Poizon · пусто сохраняет прежний','','text',true)+'<select name=stage><option value="">Оставить этап</option>'+list(Object.entries(stages),([k,v])=>'<option value="'+k+'">'+v+'</option>')+'</select>'+choose(a,a.length===1),f=>{
 let g=picked(a,f);if(!g.length){alert('Отметь вещи');return false}
 if(f.stage==='delivered'&&g.some(x=>!own(x)&&(x.received==null||x.deliveryIntl===''))&&!confirm('Не все расходы или оплаты внесены. Всё равно закрыть?'))return false
 g.forEach(x=>{if(f.track)x.track=f.track;if(f.stage)x.stage=f.stage});save()
 })
 const pic=get('trackPic'),note=get('trackNote')
 pic.onchange=async()=>{
  let worker;note.textContent='Ищу трек…'
  try{
   worker=await window.recognizer('eng')
   let candidates=[...new Set((await worker.recognize(pic.files[0])).data.text.match(/\b[A-Z]{0,4}\d{9,20}[A-Z]{0,2}\b/g)||[])]
   note.textContent='Выбери и проверь трек · найдено '+candidates.length
   for(let c of candidates){let b=document.createElement('button');b.type='button';b.textContent=c;b.onclick=()=>form.elements.track.value=c;note.append(b)}
  }catch{note.textContent='Вставь трек вручную'}finally{worker?.terminate()}
 }

}
function expenses(a){
 const fields={deliveryIntl:'Китай → РФ',deliveryRf:'По России',riskProtection:'Защита',customsActual:'Пошлина'}
 modal('Счёт РАКЕТЫ','<label>Скрин счёта РАКЕТЫ<input type=file accept="image/*" id=invoice></label><small id=ocrInfo></small><small>Суммы за отправление в рублях. Доставка по весу, защита по цене. По РФ можно указать объёмный вес.</small>'+list(Object.keys(fields),k=>field(k,fields[k],+sum(a,x=>+x[k]||0).toFixed(2)))+
 '<label>Пошлина относится к<select name=target><option value="">Всей группе по стоимости</option>'+list(a,(x,i)=>'<option value="'+i+'">'+e(x.track||x.name)+'</option>')+'</select></label>'+
 list(a,(x,i)=>'<b>'+e(person(x)+' · '+x.name)+'</b><div class=line>'+field('w'+i,'Вес, кг',x.weightKg)+field('v'+i,'Объёмный, кг',x.volume,'number',true)+'</div>'),f=>{
 if(a.some((x,i)=>!(+f['w'+i]>0))){alert('Нужен фактический вес каждой вещи');return false}
 a.forEach((x,i)=>{x.weightKg=+f['w'+i];x.volume=+f['v'+i]})
 allocate(a,'deliveryIntl',+f.deliveryIntl,x=>x.weightKg)
 allocate(a,'deliveryRf',+f.deliveryRf,x=>Math.max(x.volume,x.weightKg))
 allocate(a,'riskProtection',+f.riskProtection,base)
 let t=a[f.target];a.forEach(x=>x.customsActual=0)
 allocate(t?a.filter(x=>x===t||t.track&&x.track===t.track):a,'customsActual',+f.customsActual,base)
 save()
 })
 const file=get('invoice'),info=get('ocrInfo')
 file.onchange=async()=>{
  if(!file.files.length)return
  let worker
  info.textContent='Читаю счёт…'
  try{
   worker=await window.recognizer('rus')
   const text=(await worker.recognize(file.files[0])).data.text
   if(!file.isConnected)return
   let count=0
   for(const [key,re] of Object.entries({riskProtection:/защит/i,deliveryIntl:/междун/i,deliveryRf:/по\s*рф/i,customsActual:/пошлин/i})){
    let found=text.split('\n').find(l=>re.test(l))?.match(/\d[\d ]*[,.]\d{2}/)
    if(found){form.elements[key].value=found[0].replaceAll(' ','').replace(',','.');count++}
   }
   info.textContent='Найдено '+count+' из 4. Сверь суммы перед сохранением.'
  }catch{info.textContent='Не удалось прочитать. Введи суммы вручную.'}finally{worker?.terminate()}
 }

}
function message(a){
 const groups=group(a.filter(x=>!own(x)),person)
 modal('Сообщение',list(groups,([p,g],i)=>{
 let msg=p+', по заказу\n'+g.map(x=>nameOf(x)+' — '+({paid:'оплата получена',bought:'выкуплено',shipping:'в пути на склад',customs:'на складе',spb:'можно забирать в СПб'}[x.stage]||step(x))).join('\n')
 return '<textarea id="msg'+i+'">'+e(msg)+'</textarea><button type="button" class="copyMsg">Скопировать</button>'
 }),()=>{})
 form.querySelectorAll('.copyMsg').forEach(b=>b.onclick=async()=>{let t=b.previousElementSibling;try{await navigator.clipboard.writeText(t.value);b.textContent='Готово'}catch{t.select()}})

}
status(syncConfig?'Обновить':'На устройстве')
if(location.hash==='#orders')go(1)
else render()
window.addEventListener('load',()=>{if(syncConfig){sync();historyLoad()}})
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&!dirty&&!sheet.open&&!get('quote').open)sync()
})
