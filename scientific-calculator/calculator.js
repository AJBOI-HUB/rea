/* Orbit's small recursive-descent parser: no eval, Function constructor, or runtime dependency. */
import { evaluate } from './math-engine.js';

(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const exprInput = $('expression');
  const resultOutput = $('result');
  const errorOutput = $('errorMessage');
  const angleLabel = $('angleMode');
  const historyPanel = $('historyPanel');
  const historyList = $('historyList');
  const emptyHistory = $('emptyHistory');
  const HISTORY_KEY = 'orbit-calculator-history-v1';
  const SETTINGS_KEY = 'orbit-calculator-settings-v1';
  const MEMORY_KEY = 'orbit-calculator-memory-v1';
  let settings = readJson(SETTINGS_KEY, { angle: 'deg', digits: 10 });
  let history = readJson(HISTORY_KEY, []);
  let memory = Number(localStorage.getItem(MEMORY_KEY) || 0);
  let previousAnswer = null;
  let lastValue = null;
  let toastTimer;

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function showToast(text) {
    const toast = $('toast'); toast.textContent = text; toast.classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('visible'), 1900);
  }
  function format(value) {
    if (!Number.isFinite(value)) return String(value);
    if (Object.is(value, -0) || Math.abs(value) < 1e-15) value = 0;
    const digits = Math.min(15, Math.max(1, Number(settings.digits) || 10));
    return Number(value.toPrecision(digits)).toString().replace('e+', 'e');
  }
  function refresh(){const source=exprInput.value.trim();errorOutput.textContent='';errorOutput.classList.remove('visible');if(!source){resultOutput.textContent='0';$('previewLabel').textContent='LIVE PREVIEW';lastValue=null;return;}
    try{const value=evaluate(source,{angle:settings.angle,ans:previousAnswer??0});resultOutput.textContent=format(value);lastValue=value;$('previewLabel').textContent='LIVE PREVIEW';}
    catch(error){resultOutput.textContent='—';lastValue=null;if(!(error.message.startsWith('Complete')||error.message.startsWith('Add a closing'))) {errorOutput.textContent=error.message;errorOutput.classList.add('visible');}}
  }
  function insert(text){const start=exprInput.selectionStart??exprInput.value.length,end=exprInput.selectionEnd??start;const before=exprInput.value.slice(0,start),after=exprInput.value.slice(end);let inserted=text;
    if(text==='!')inserted='!';exprInput.value=before+inserted+after;const cursor=start+inserted.length;exprInput.focus({preventScroll:true});exprInput.setSelectionRange(cursor,cursor);refresh();}
  function renderHistory(){historyList.replaceChildren();emptyHistory.style.display=history.length?'none':'flex';for(const item of history){const row=document.createElement('div');row.className='history-item';row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label',`${item.expression} equals ${item.result}. Reuse calculation`);
      const expression=document.createElement('span');expression.className='history-expression';expression.textContent=item.expression;const result=document.createElement('span');result.className='history-result';result.textContent=`= ${item.result}`;const del=document.createElement('button');del.className='history-delete';del.type='button';del.textContent='×';del.setAttribute('aria-label','Delete calculation');
      const reuse=()=>{exprInput.value=item.expression;previousAnswer=Number(item.value);refresh();historyPanel.classList.remove('open');};row.addEventListener('click',(e)=>{if(e.target!==del)reuse();});row.addEventListener('keydown',(e)=>{if((e.key==='Enter'||e.key===' ')&&e.target===row){e.preventDefault();reuse();}});del.addEventListener('click',(e)=>{e.stopPropagation();history=history.filter((h)=>h.id!==item.id);persistHistory();renderHistory();});row.append(expression,result,del);historyList.append(row);}}
  function persistHistory(){localStorage.setItem(HISTORY_KEY,JSON.stringify(history));}
  function calculate(){try{const value=evaluate(exprInput.value,{angle:settings.angle,ans:previousAnswer??0});previousAnswer=value;lastValue=value;resultOutput.textContent=format(value);errorOutput.classList.remove('visible');const item={id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,expression:exprInput.value,result:format(value),value};history.unshift(item);history=history.slice(0,100);persistHistory();renderHistory();$('statusNote').textContent='Calculated just now';showToast('Result saved to history');return value;}catch(error){errorOutput.textContent=error.message;errorOutput.classList.add('visible');showToast(error.message);return null;}}
  function updateAngle(angle){settings.angle=angle;localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));angleLabel.textContent=angle.toUpperCase();$('degBtn').classList.toggle('selected',angle==='deg');$('radBtn').classList.toggle('selected',angle==='rad');$('angleSelect').value=angle;refresh();}
  $('keypad').addEventListener('click',(event)=>{const key=event.target.closest('button');if(!key)return;const action=key.dataset.action;if(key.dataset.insert!==undefined){insert(key.dataset.insert);return;}
    switch(action){case'equals':calculate();break;case'clear':exprInput.value='';refresh();$('statusNote').textContent='Ready when you are';exprInput.focus();break;case'backspace':{const a=exprInput.selectionStart??exprInput.value.length,b=exprInput.selectionEnd??a;if(a===b&&a>0){exprInput.value=exprInput.value.slice(0,a-1)+exprInput.value.slice(b);exprInput.setSelectionRange(a-1,a-1);}else{exprInput.value=exprInput.value.slice(0,a)+exprInput.value.slice(b);exprInput.setSelectionRange(a,a);}refresh();exprInput.focus();break;}
      case'sign':if(exprInput.value)insert('×−1');else insert('−');break;case'ans':insert('ans');break;case'mc':memory=0;localStorage.setItem(MEMORY_KEY,'0');showToast('Memory cleared');break;case'mr':insert(format(memory));break;case'mplus':case'mminus':{const v=lastValue??(exprInput.value?(()=>{try{return evaluate(exprInput.value,{angle:settings.angle,ans:previousAnswer??0});}catch{return 0;}})():0);memory+=action==='mplus'?v:-v;localStorage.setItem(MEMORY_KEY,String(memory));showToast(`Memory ${action==='mplus'?'updated':'reduced'}`);break;}case'paste':navigator.clipboard?.readText().then((text)=>{exprInput.value+=text;refresh();}).catch(()=>showToast('Clipboard access is not available'));break;}
  });
  exprInput.addEventListener('input',refresh);exprInput.addEventListener('keydown',(event)=>{if(event.key==='Enter'||event.key==='='){event.preventDefault();calculate();}if(event.key==='Escape'){exprInput.value='';refresh();}});
  $('degBtn').addEventListener('click',()=>updateAngle('deg'));$('radBtn').addEventListener('click',()=>updateAngle('rad'));
  $('precisionBtn').addEventListener('click',()=>{const options=[6,10,12,15];const idx=options.indexOf(Number(settings.digits));settings.digits=options[(idx+1)%options.length];$('precisionValue').textContent=settings.digits;localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));refresh();showToast(`Precision: ${settings.digits} significant digits`);});
  $('copyBtn').addEventListener('click',async()=>{const value=lastValue??(exprInput.value?(()=>{try{return evaluate(exprInput.value,{angle:settings.angle,ans:previousAnswer??0});}catch{return null;}})():null);if(value===null){showToast('There is no result to copy');return;}try{await navigator.clipboard.writeText(format(value));showToast('Result copied');}catch{showToast('Clipboard access is not available');}});
  $('clearInput').addEventListener('click',()=>{exprInput.value='';refresh();exprInput.focus();});$('clearHistory').addEventListener('click',()=>{history=[];persistHistory();renderHistory();});
  $('historyToggle').addEventListener('click',()=>historyPanel.classList.toggle('open'));$('settingsToggle').addEventListener('click',()=>$('settingsDialog').showModal());
  $('digitsSelect').addEventListener('change',(e)=>{settings.digits=Number(e.target.value);localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));$('precisionValue').textContent=settings.digits;refresh();});$('angleSelect').addEventListener('change',(e)=>updateAngle(e.target.value));
  $('settingsDialog').addEventListener('click',(e)=>{if(e.target===$('settingsDialog'))$('settingsDialog').close();});
  document.addEventListener('keydown',(e)=>{if(e.key==='Escape'&&historyPanel.classList.contains('open'))historyPanel.classList.remove('open');});
  let installPrompt=null;window.addEventListener('beforeinstallprompt',(e)=>{e.preventDefault();installPrompt=e;$('installBtn').hidden=false;});$('installBtn').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('installBtn').hidden=true;});
  if('serviceWorker'in navigator&&location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
  settings=Object.assign({angle:'deg',digits:10},settings);if(![6,10,12,15].includes(Number(settings.digits)))settings.digits=10;$('precisionValue').textContent=settings.digits;updateAngle(settings.angle==='rad'?'rad':'deg');$('digitsSelect').value=String(settings.digits);renderHistory();refresh();
})();
