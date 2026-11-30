// Shared helpers for the showroom pages. Config + prices live in products.json.
var HEAD = ['Shop','Date','Month','Code','Product','Qty','Unit price TTC','Total TTC','Excl. TVA','TVA','Paid by Wave','Wave ID','Customer','Price changed?','Time','Sale ID','Owner','Sent to sheet'];
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function fmtN(n,cur){return Math.round(n).toLocaleString('fr-FR')+' '+(cur||'XOF')}
function splitTTC(t,tva,rate){if(!tva)return{ht:t,tva:0};var ht=Math.round(t/(1+rate));return{ht:ht,tva:t-ht}}
function pad(n){return String(n).padStart(2,'0')}
function store(){try{return JSON.parse(localStorage.getItem('etg_sales')||'[]')}catch(e){return[]}}
function saveStore(a){try{localStorage.setItem('etg_sales',JSON.stringify(a))}catch(e){}}
function getPin(){try{return localStorage.getItem('etg_pin')||''}catch(e){return''}}
function setPin(p){try{localStorage.setItem('etg_pin',p)}catch(e){}}
function loadConfig(){return fetch('products.json',{cache:'no-store'}).then(function(r){return r.json()})}
// Send one sale to the Google Sheet recorder (Apps Script web app) by JSONP. cb({ok, error})
var _jp=0;
function sendSale(cfg,sale,pin,cb){
  if(!cfg.recorderUrl){cb({ok:false,error:'NO_RECORDER'});return}
  var name='_etgcb'+(++_jp)+Date.now(),done=false,s=document.createElement('script');
  var t=setTimeout(function(){fin({ok:false,error:'NETWORK'})},15000);
  function fin(r){if(done)return;done=true;clearTimeout(t);try{delete window[name]}catch(e){}s.remove();cb(r)}
  window[name]=fin;
  var q={callback:name,pin:pin,id:sale.id,shop:sale.shop,date:sale.date,time:sale.time,code:sale.code,product:sale.product,qty:sale.qty,
    unit:sale.unit,total:sale.total,ht:sale.ht,tva:sale.tva,waveId:sale.waveId||'',owner:sale.owner};
  s.src=cfg.recorderUrl+'?'+Object.keys(q).map(function(k){return k+'='+encodeURIComponent(q[k])}).join('&');
  s.onerror=function(){fin({ok:false,error:'NETWORK'})};
  document.head.appendChild(s);
}
function saleRow(x){return[x.shop,x.date,x.date.slice(0,7),x.code,x.product,x.qty,x.unit,x.total,x.ht,x.tva,'YES',x.waveId||'','','NO',x.time,x.id,x.owner,x.sent?'YES':'NO']}
// Retry sales that were saved on the phone but not yet in the sheet.
function resendPending(cfg,done){
  var a=store(),pin=getPin(),todo=a.filter(function(x){return!x.sent});
  if(!cfg.recorderUrl||!pin||!todo.length){done&&done(0);return}
  var n=0,i=0;(function next(){if(i>=todo.length){saveStore(a);done&&done(n);return}
    var x=todo[i++];sendSale(cfg,x,pin,function(r){if(r.ok){x.sent=true;n++}next()})})();
}
