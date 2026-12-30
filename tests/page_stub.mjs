// A page that is just enough for the modules in web/ to run in Node (tests/test_pages_run.py). fetch goes to the test server.
export const log = [];
let nextId = 0;
export class El {
  constructor(sel='') { this.sel=sel; this.n=nextId++; this.kids=new Map(); this._h=''; this.dataset={}; this.style={}; this.value=''; this.hidden=false; this.disabled=false; this.checked=false; this.isConnected=true; this.children=[]; this.content={children:[]}; this.ls={};
    const c=new Set(); this.classList={add:(...x)=>x.forEach(y=>c.add(y)),remove:(...x)=>x.forEach(y=>c.delete(y)),toggle:(x,v)=>{(v??!c.has(x))?c.add(x):c.delete(x)},contains:x=>c.has(x)}; }
  set innerHTML(v){ this._h=String(v); this.kids.forEach(k=>{k.isConnected=false}); this.kids=new Map(); this.sets=(this.sets||0)+1; this.onset?.(this._h); }
  get innerHTML(){ return this._h; }
  get childNodes(){ return []; } replaceChildren(...k){ this.innerHTML=k.map(x=>x.innerHTML??'').join(''); }
  querySelector(s){ if (this.missing?.(s)) return null; if(!this.kids.has(s)) this.kids.set(s,new El(s)); return this.kids.get(s); }
  querySelectorAll(){ return []; }
  addEventListener(t,f,o){ (this.ls[t]||=[]).push(f); o?.signal?.addEventListener('abort',()=>this.removeEventListener(t,f)); } removeEventListener(t,f){ this.ls[t]=(this.ls[t]||[]).filter(x=>x!==f); }
  setAttribute(){} getAttribute(){return null} removeAttribute(){} focus(){} blur(){} append(){} after(){} remove(){} insertAdjacentHTML(p,h){ this._h+=h; } scrollIntoView(){} closest(){return null} matches(){return false} getContext(){return null} showModal(){} show(){} before(){} close(){} click(){} contains(){return true}
}
const doc=new El('document'); doc.documentElement=new El('html'); doc.body=new El('body'); doc.head=new El('head'); doc.createElement=t=>new El(t); doc.getElementById=()=>null; doc.activeElement=null; doc.hidden=false;
const own=doc.querySelector.bind(doc);
doc.missing=s=>/dialog\[open\]|\.modal:not|^#grid$|evhead|\[data-tab="/.test(s)||(globalThis.gone&&globalThis.gone(s));
globalThis.document=doc; globalThis.window=globalThis; globalThis.addEventListener=()=>{}; globalThis.location={reload(){}}; globalThis.ResizeObserver=class{observe(){}disconnect(){}}; globalThis.MutationObserver=class{observe(){}disconnect(){}};
globalThis.matchMedia=()=>({matches:true,addEventListener(){}}); globalThis.requestAnimationFrame=f=>setTimeout(f,5); globalThis.cancelAnimationFrame=clearTimeout;
const real=fetch, base=process.env.BASE;
export const hooks=[];                       // (url, options) => a promise to wait for, or a throw
globalThis.fetch=async(u,o)=>{ log.push(`${o?.method||'GET'} ${u}${o?.body?' '+String(o.body).slice(0,120):''}`); for(const h of hooks) await h(u,o); return real(base+u,o); };
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export const web=process.env.WEB+'/';
export const btn=(data={},id='')=>{ const t={dataset:data,id,closest:s=>s==='button'?t:null,blur(){},focus(){}}; return t; };
process.on('unhandledRejection',e=>console.log('  UNHANDLED:',e?.stack?.split('\n').slice(0,6).join(' | ')||e));
