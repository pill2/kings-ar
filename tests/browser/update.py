# A newer version of the app: on the home screen it comes in by itself; in the middle of a job a bar offers one tap.
import os,re,sys
T=os.environ.get('KT','/tmp/kings-test'); S=T+'/site/sw.js'
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]; orig=open(S,encoding='utf-8').read()
def bump(tag): open(S,'w',encoding='utf-8').write(re.sub(r"kar-[0-9a-z]+",'kar-'+tag,orig,count=1))
ver="(async()=>(await caches.keys()).filter(k=>k.startsWith('kar-')).join(','))()"
ok=True
try:
    with sync_playwright() as p:
        b=p.chromium.launch(); c=b.new_context(); A=c.new_page()
        A.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
        A.goto(U); A.wait_for_function("!!navigator.serviceWorker.controller",timeout=60000); A.reload(); A.wait_for_function("!!navigator.serviceWorker.controller",timeout=60000); A.wait_for_timeout(1500)
        v0=A.evaluate(ver); print('1 first version held:',v0==re.search(r"kar-[0-9a-z]+",orig).group(0))
        bump('testnew1'); A.reload(); A.wait_for_function("sessionStorage.getItem('kupd')==='1'",timeout=60000); A.wait_for_load_state('load'); A.wait_for_timeout(2500)
        v1=A.evaluate(ver); print('2 on the home screen the new version came in by itself:',v1=='kar-testnew1','| no bar shown:',A.locator('#upd').count()==0); ok=ok and v1=='kar-testnew1'
        A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000); inJob=A.evaluate("document.getElementById('home').hidden")
        bump('testnew2'); A.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); A.wait_for_selector('#upd',timeout=60000)
        still=A.evaluate("document.getElementById('home').hidden"); print('3 in a job: bar shown, job left open:',inJob and still,'|',A.inner_text('#upd').replace('\n',' | '))
        A.click('#updb'); A.wait_for_load_state('load'); A.wait_for_timeout(2500); v2=A.evaluate(ver); print('4 after Update now:',v2=='kar-testnew2','| bar gone:',A.locator('#upd').count()==0); ok=ok and v2=='kar-testnew2' and inJob and still
        b.close()
finally:
    open(S,'w',encoding='utf-8').write(orig)
print('ERRORS',errs); sys.exit(1 if errs or not ok else 0)
