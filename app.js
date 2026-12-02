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
var PAGE_VERSION=5;
// If the phone shows an old cached page, reload it once with a fresh address so staff always get the newest version.
function loadConfig(){return fetch('products.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){
  var u=new URL(location.href);
  if((d.pageVersion||0)>PAGE_VERSION&&u.searchParams.get('r')!==String(d.pageVersion)){u.searchParams.set('r',d.pageVersion);location.replace(u.toString());return new Promise(function(){})}
  return d})}
// Send one sale to the Google Sheet recorder (Apps Script web app). cb({ok, error})
// 1st try: plain fetch WITHOUT cookies (phones signed in to Google accounts otherwise get redirected to a sign-in page).
// 2nd try: JSONP script tag. Generous timeouts for slow mobile networks.
var _jp=0;
function _q(sale,pin){return{pin:pin,id:sale.id||'',shop:sale.shop||'',date:sale.date||'',time:sale.time||'',code:sale.code||'',product:sale.product||'',qty:sale.qty||0,
    unit:sale.unit||0,total:sale.total||0,ht:sale.ht||0,tva:sale.tva||0,waveId:sale.waveId||'',owner:sale.owner||'',
    category:sale.category||'',auom:sale.auom||'',packConv:sale.packConv||1,stdSize:sale.stdSize||'',client:sale.client||'',action:sale.action||''}}
function _qs(q){return Object.keys(q).map(function(k){return k+'='+encodeURIComponent(q[k])}).join('&')}
function _jsonp(url,q,cb){
  var name='_etgcb'+(++_jp)+Date.now(),done=false,s=document.createElement('script');
  var t=setTimeout(function(){fin({ok:false,error:'NETWORK'})},30000);
  function fin(r){if(done)return;done=true;clearTimeout(t);try{delete window[name]}catch(e){}s.remove();cb(r)}
  window[name]=fin;q.callback=name;
  s.src=url+'?'+_qs(q);s.onerror=function(){fin({ok:false,error:'NETWORK'})};
  document.head.appendChild(s);
}
function sendSale(cfg,sale,pin,cb){
  if(!cfg.recorderUrl){cb({ok:false,error:'NO_RECORDER'});return}
  var q=_q(sale,pin),done=false,ctl=window.AbortController?new AbortController():null;
  var t=setTimeout(function(){ctl&&ctl.abort()},30000);
  fetch(cfg.recorderUrl+'?'+_qs(q),{credentials:'omit',redirect:'follow',cache:'no-store',signal:ctl?ctl.signal:undefined})
    .then(function(r){return r.text()})
    .then(function(x){clearTimeout(t);var j=JSON.parse(x);if(!done){done=true;cb(j)}})
    .catch(function(){clearTimeout(t);if(!done){done=true;_jsonp(cfg.recorderUrl,_q(sale,pin),cb)}});
}
function saleRow(x){return[x.shop,x.date,x.date.slice(0,7),x.code,x.product,x.qty,x.unit,x.total,x.ht,x.tva,'YES',x.waveId||'','','NO',x.time,x.id,x.owner,x.sent?'YES':'NO']}
// Retry sales that were saved on the phone but not yet in the sheet.
function resendPending(cfg,done){
  var a=store(),todo=a.filter(function(x){return!x.sent});
  if(!cfg.recorderUrl||!todo.length||!getPin()){done&&done(0);return}
  var n=0,i=0;(function next(){if(i>=todo.length){saveStore(a);done&&done(n);return}
    var x=todo[i++];sendSale(cfg,x,getPin(),function(r){if(r.ok){x.sent=true;n++}next()})})();
}

// SAP file in the same columns as the "Sales Physical" sheet (SAP_UPLOAD tab of the Excel template):
// one line per shop + product for the day. Rate and Price are excl. TVA, like SAP Amount in LC.
var SAP_HEAD=['Product Category : ','ClientName:','Date','Month','ProductName:','ProductCode:','No.Bages/Boxes','PackSizeConversion:','Product Standard Size: ','QtyInKg/LT/EA/MT:','AUOM','QtyInMt','VEHICLE NO.','BonDSortie:','DeliveryNote:GRN','Sales order','Depot','Rate','Price','SalesInvoiceNumber','Remarks','IVC Remarks '];
var MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
function sapLines(sales,cfg){
  var g={},order=[];
  sales.forEach(function(x){var k=x.shop+'|'+x.code;if(!g[k]){g[k]={x:x,qty:0,ht:0,tva:0,ttc:0};order.push(k)}g[k].qty+=x.qty;g[k].ht+=x.ht;g[k].tva+=x.tva;g[k].ttc+=x.total});
  return order.map(function(k){var a=g[k],x=a.x,conv=Number(x.packConv)||1,au=String(x.auom||'EA').toUpperCase(),q=a.qty*conv;
    var shop=(cfg&&cfg.shops&&cfg.shops[x.shop])||{};
    var mt=au==='MT'?q:(au==='KG'||au==='L'?q/1000:q);
    return[x.category||'',x.client||shop.sapName||x.shop,x.date,MONTHS[+x.date.slice(5,7)-1],x.product,x.code,a.qty,conv,x.stdSize||'',q,au,mt,'','','','',(shop.name||x.shop),
      q?Math.round(a.ht/q*100)/100:0,a.ht,'','Showroom daily consolidated sale',''];});
}
function csvDownload(head,rows,name){
  var lines=[head].concat(rows).map(function(a){return a.map(function(v){v=String(v==null?'':v);return/[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(';')});
  var blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();
}
