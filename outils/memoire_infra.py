"""Sonde (21/12) : répartition de la mémoire du processus de la page (memory-infra de Chrome) : vide, /alertes, accueil (carte animée)."""
import subprocess, os, sys
os.makedirs('/tmp/pp', exist_ok=True)
subprocess.run('cd /tmp/pp && npm init -y >/dev/null && npm i -s puppeteer-core@23 >/dev/null 2>&1', shell=True)
JS = r'''
const p=require('/tmp/pp/node_modules/puppeteer-core'); const url=process.argv[2];
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}); const pg=await b.newPage();
await pg.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
await pg.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
await pg.goto(url,{waitUntil:'domcontentloaded',timeout:90000}).catch(e=>console.log('goto',e.message)); await new Promise(r=>setTimeout(r,25000));
const c=await b.target().createCDPSession(); const ev=[]; c.on('Tracing.dataCollected',e=>ev.push(...e.value)); 
await c.send('Tracing.start',{traceConfig:{includedCategories:['disabled-by-default-memory-infra'],excludedCategories:['*'],memoryDumpConfig:{triggers:[]}},transferMode:'ReportEvents'});
await new Promise(r=>setTimeout(r,500)); await c.send('Tracing.requestMemoryDump',{levelOfDetail:'detailed'}).catch(e=>console.log('dump',e.message)); 
const fin=new Promise(r=>c.once('Tracing.tracingComplete',r)); await c.send('Tracing.end'); await fin;
const procs={}; for(const e of ev){ if(e.ph==='M'&&e.name==='process_name') procs[e.pid]=e.args.name; }
for(const e of ev){ if(e.ph!=='v'||!e.args||!e.args.dumps) continue; const d=e.args.dumps, nm=procs[e.pid]||e.pid; if(!/Renderer|GPU/i.test(nm)) continue;
 const tot=d.process_totals?parseInt(d.process_totals.resident_set_bytes,16)/1e6:0; const ad=d.allocators||{}; const top={};
 for(const k in ad){ const parts=k.split('/'); if(parts.length>2) continue; const s=ad[k].attrs&&ad[k].attrs.size; if(!s) continue; top[k]=parseInt(s.value,16)/1e6; }
 console.log('--',nm,'RSS',tot.toFixed(0),'Mo'); Object.entries(top).sort((a,b)=>b[1]-a[1]).slice(0,22).forEach(([k,v])=>console.log('   ',v.toFixed(1),'Mo',k)); }
await b.close();})();
'''
open('/tmp/pp/i.js', 'w').write(JS)
for u in sys.argv[1:]:
    print('=====', u, flush=True)
    subprocess.run(['node', '/tmp/pp/i.js', u], timeout=200)
