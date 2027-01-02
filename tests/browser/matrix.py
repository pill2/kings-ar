# Tender hours filled in from a priced matrix workbook. The workbooks are made up for the test.
import os,sys
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]; ok=True
def signin(q,email):
    q.fill('#kce',email); q.click('#kcs'); q.wait_for_selector('#kcc'); q.fill('#kcc','123456'); q.click('#kcv'); q.wait_for_load_state('load'); q.wait_for_timeout(3500)
flat=lambda t: t.replace('\n',' | ').replace('\t',' ')
VAL="()=>({ref:document.getElementById('tvr').value,tw:document.getElementById('tvt').value,sold:document.getElementById('tvs').value,ops:[...document.querySelectorAll('[data-tvo]')].map(i=>i.value).join(','),note:document.getElementById('tvn').value,msg:document.getElementById('tvxm').textContent})"
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':1100,'height':1000}); A=c.new_page()
    A.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); A.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
    A.goto(U); A.wait_for_timeout(2000); signin(A,'owner@test.co')
    A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000)
    A.click('#jt button[data-t=tv]'); A.wait_for_timeout(400); A.click('#tve'); A.wait_for_timeout(300)
    A.set_input_files('#tvx',T+'/Test matrix.xlsx'); A.wait_for_timeout(1500); v=A.evaluate(VAL)
    print('1 current matrix:',v); ok = ok and v['ref']=='KSS 1234 - Test frame P3' and v['tw']=='3.5' and v['sold']=='300' and 'Tender Snapshot shows 120' in v['note'] and v['ops']=='6,10,8,30,40,5,4,3,2' and 'Site 64' in v['note']
    A.click('#tvsv'); A.wait_for_timeout(600); t=flat(A.inner_text('#jp')); print('2 saved:',t[:330]); ok = ok and '300.0 | hours in the price' in t and 'Welding 40.00' in t
    A.click('#tve'); A.wait_for_timeout(300); A.set_input_files('#tvx',T+'/Test matrix old style.xlsx'); A.wait_for_timeout(1500); v=A.evaluate(VAL)
    print('3 older matrix, no snapshot sheet:',v); ok = ok and v['ref']=='KSS/TEST-2' and v['sold']=='300' and v['ops']==',,,,,,,,' and 'Site 72' in v['note'] and 'labour block' in v['note']
    A.set_input_files('#tvx',T+'/Test matrix ops on sheet.xlsx'); A.wait_for_timeout(1500); v=A.evaluate(VAL); print('3b operations listed on the Price Matrix itself:',v); ok = ok and v['sold']=='300' and v['ops']=='12,,,20,30,5,7,10,6' and 'workshop operations' in v['note']
    A.set_input_files('#tvx',T+'/Test matrix old style.xlsx'); A.wait_for_timeout(1200)
    A.set_input_files('#tvx',T+'/Not a matrix.xlsx'); A.wait_for_timeout(1200); v2=A.evaluate(VAL); print('4 wrong workbook:',v2['msg'],'| form left as it was:',v2['sold']=='300'); ok = ok and 'could not be read' in v2['msg'] and v2['sold']=='300'
    A.click('#tvcx'); A.wait_for_timeout(300); A.click('#back'); A.wait_for_timeout(600)
    # a model and its matrix added together on the home screen: the new job gets its tender hours with no typing
    A.set_input_files('#anyf',[T+'/AR test pieces.ifc',T+'/Test matrix.xlsx']); A.wait_for_timeout(10000)
    m=flat(A.inner_text('#shb')); d=A.evaluate("()=>{const k=__k.J&&__k.J.id;const t=k&&kstore.docs['jobs/'+k+'/tender/main'];return t?{sold:t.sold,tw:t.tw,ops:Object.keys(t.ops||{}).length,money:/£|rate|price/i.test(JSON.stringify(t).replace(/Price Matrix/g,''))}:null}")
    print('5 model and matrix added together:',m,'|',d); ok = ok and d and d['sold']==300 and d['ops']==9 and not d['money']
    b.close()
print('ERRORS',errs); sys.exit(1 if errs or not ok else 0)
