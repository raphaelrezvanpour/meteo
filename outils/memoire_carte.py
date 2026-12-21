"""Sonde (21/12) : mémoire de la page ville d'embelliemeteo.com pendant l'animation de la carte (iPhone qui recharge).
Chrome du runner, taille iPhone : mémoire des processus (page, GPU), textures WebGL vivantes, images décodées, heure affichée."""
import subprocess, os, json, time, sys
os.makedirs('/tmp/pp', exist_ok=True)
subprocess.run('cd /tmp/pp && npm init -y >/dev/null && npm i -s puppeteer-core@23 >/dev/null 2>&1', shell=True)
JS = r'''
const p=require('/tmp/pp/node_modules/puppeteer-core'); const {execSync}=require('child_process');
const url=process.argv[2];
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}); const pg=await b.newPage();
await pg.evaluateOnNewDocument(()=>{const S=window.__S={live:new Map(),ib:0,ibLive:0,ibMax:0,gl:0};
 const W=WebGL2RenderingContext.prototype; const sz=(f,w,h)=>w*h*(f===0x8229?1:4);
 const ts=W.texStorage2D; W.texStorage2D=function(t,l,f,w,h){S.live.set(this.getParameter(this.TEXTURE_BINDING_2D),sz(f,w,h)); return ts.apply(this,arguments)};
 const ti=W.texImage2D; W.texImage2D=function(...a){let w,h,f=a[2]; if(a.length>=8&&typeof a[3]==='number'){w=a[3];h=a[4]}else{const s=a[a.length-1];w=s.width;h=s.height} S.live.set(this.getParameter(this.TEXTURE_BINDING_2D),sz(f,w,h)); return ti.apply(this,a)};
 const dt=W.deleteTexture; W.deleteTexture=function(t){S.live.delete(t); return dt.apply(this,arguments)};
 const cib=window.createImageBitmap; window.createImageBitmap=function(...a){return cib.apply(this,a).then(bm=>{S.ib++;S.ibLive+=bm.width*bm.height*4;S.ibMax=Math.max(S.ibMax,S.ibLive); const c=bm.close.bind(bm); bm.close=()=>{S.ibLive-=bm.width*bm.height*4;c()}; return bm;})};
});
await pg.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
await pg.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
await pg.goto(url,{waitUntil:'domcontentloaded',timeout:90000}).catch(e=>console.log('goto',e.message));
const rss=()=>{try{return execSync("ps -eo rss,args | grep -i chrome | grep -v grep").toString().split('\n').filter(Boolean).map(l=>{const m=l.trim().split(/\s+/);const t=(l.match(/--type=([a-z-]+)/)||[,'browser'])[1];return [t,+m[0]]}).reduce((o,[t,r])=>(o[t]=(o[t]||0)+Math.round(r/1024),o),{})}catch(e){return {}}};
const NB=+(process.env.NB||8); for(let k=0;k<NB;k++){await new Promise(r=>setTimeout(r,5000)); const m=await pg.metrics();
 const x=await pg.evaluate(()=>{const S=window.__S;let t=0;S.live.forEach(v=>t+=v);const c=document.querySelector('.clk strong');return {tex:S.live.size,texMo:+(t/1e6).toFixed(1),bitmaps:S.ib,bitmapsMo:+(S.ibLive/1e6).toFixed(1),bitmapsMaxMo:+(S.ibMax/1e6).toFixed(1),heure:c&&c.textContent,canvas:[...document.querySelectorAll('canvas')].map(c=>c.width+'x'+c.height).join(' ')}});
 console.log(JSON.stringify({s:(k+1)*5,tasJS:+(m.JSHeapUsedSize/1e6).toFixed(1),...x,rssMo:rss()}));}
const c=await pg.target().createCDPSession(); let chunks=[]; c.on('HeapProfiler.addHeapSnapshotChunk',e=>chunks.push(e.chunk)); await c.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
const S=JSON.parse(chunks.join('')); const m=S.snapshot.meta, F=m.node_fields, nf=F.length, types=m.node_types[0], it=F.indexOf('type'), ii=F.indexOf('name'), is=F.indexOf('self_size'); const agg={}; let tot=0;
for(let i=0;i<S.nodes.length;i+=nf){const t=types[S.nodes[i+it]], n=S.strings[S.nodes[i+ii]], z=S.nodes[i+is]; tot+=z; const k=t+' | '+(t==='native'||t==='hidden'||t==='array'||t==='code'?n.slice(0,60):n.slice(0,40)); agg[k]=(agg[k]||0)+z;}
console.log('INSTANTANE total Mo', (tot/1e6).toFixed(1)); Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0,25).forEach(([k,v])=>console.log('  ',(v/1e6).toFixed(1),'Mo',k));
await b.close();})();
'''
open('/tmp/pp/m.js', 'w').write(JS)
for u in (sys.argv[1:] or ['https://embelliemeteo.com/?nocache=1']):
    print('=====', u, flush=True)
    subprocess.run(['node', '/tmp/pp/m.js', u], timeout=200)
