import os,sys
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
import json
U='http://localhost:8766/'
errs=[]
def page(b,tag):
    c=b.new_context(); q=c.new_page()
    q.on('console',lambda m: errs.append(tag+': '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append(tag+' PAGEERR '+str(e)))
    return c,q
def signin(q,email):
    q.fill('#kce',email); q.click('#kcs'); q.wait_for_selector('#kcc'); q.fill('#kcc','123456'); q.click('#kcv'); q.wait_for_load_state('load'); q.wait_for_timeout(3500)
panel=lambda q: q.inner_text('#cloud').replace('\n',' | ')[:230]
docs=lambda q: q.evaluate("Object.keys(kstore.docs).sort()")
with sync_playwright() as p:
    b=p.chromium.launch()
    ca,A=page(b,'A'); A.goto(U); A.wait_for_timeout(2500)
    print('1 A signed out panel:',panel(A)[:90])
    A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000)
    A.goto(U); A.wait_for_timeout(2000)
    print('2 A local docs before sign-in:',docs(A), '| files:',A.evaluate("kstore.tx('files','readonly',s=>s.getAllKeys())"))
    signin(A,'owner@test.co'); A.wait_for_timeout(3000)
    print('3 A after sign-in:',panel(A))
    cb,B=page(b,'B'); B.goto(U); B.wait_for_timeout(2000); signin(B,'fitter@test.co')
    print('4 B:',panel(B)[:120],'| B docs:',docs(B))
    A.reload(); A.wait_for_timeout(3500); print('5 A people:',panel(A)[-200:])
    A.click('button[data-a=edit]'); A.wait_for_timeout(1500)
    B.click('#kcr'); B.wait_for_load_state('load'); B.wait_for_timeout(7000)
    print('6 B approved:',panel(B)[:140]); print('  B docs:',docs(B),'| files:',B.evaluate("kstore.tx('files','readonly',s=>s.getAllKeys())"))
    B.reload(); B.wait_for_timeout(3000); B.click('[data-j]'); B.wait_for_timeout(6000)
    print('7 B opened job:',B.evaluate("document.getElementById('title').textContent"),'| pieces:',B.evaluate("window.__k?.J?.job?.pieces?.length"))
    B.evaluate("kings.use('db').then(d=>d.doc('probe/one').set({v:1,by:'B'}))"); A.wait_for_timeout(3500)
    print('8 live B->A:',A.evaluate("JSON.stringify(kstore.docs['probe/one'])"))
    cb.set_offline(True); B.evaluate("kings.use('db').then(d=>d.doc('probe/two').set({v:2,by:'B offline'}))"); B.wait_for_timeout(1500)
    print('9 offline: A has it?',A.evaluate("!!kstore.docs['probe/two']"),'| B waiting:',B.evaluate("Object.keys(JSON.parse(localStorage.getItem('kc-dirty')))"))
    cb.set_offline(False); B.evaluate("window.dispatchEvent(new Event('online'))"); A.wait_for_timeout(4000)
    print('10 back online: A has it?',A.evaluate("JSON.stringify(kstore.docs['probe/two'])"),'| B waiting:',B.evaluate("Object.keys(JSON.parse(localStorage.getItem('kc-dirty')))"))
    A.evaluate("kings.use('db').then(d=>d.doc('probe/one').delete())"); B.wait_for_timeout(3500)
    print('11 delete A->B: B still has it?',B.evaluate("!!kstore.docs['probe/one']"))
    A.goto(U+'planner.html'); A.wait_for_timeout(3000); A.fill('#prefLab','47.5'); A.click('#apply'); A.wait_for_timeout(2500)
    B.goto(U+'planner.html'); B.wait_for_timeout(5000); B.evaluate("localStorage.removeItem('kss-erection-planner-v2.1')"); B.reload(); B.wait_for_timeout(5000)
    print('12 planner A->B labour rate on B:',repr(B.input_value('#prefLab')))
    A.goto(U); A.wait_for_timeout(3500); A.click('button[data-a=view]'); A.wait_for_timeout(1500)
    B.goto(U); B.wait_for_timeout(4000); print('13 B view only:',panel(B)[:90],'| net:',B.inner_text('#net'))
    A.click('button[data-a=off]'); A.wait_for_timeout(1500); B.reload(); B.wait_for_timeout(3500)
    print('14 B removed:',panel(B)[:60],'| still holds docs:',len(docs(B)))
    cx,X=page(b,'X'); X.goto(U); X.wait_for_timeout(2000); signin(X,'stranger@test.co'); print('15 stranger:',panel(X)[:50],'| docs:',docs(X))
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs else 0)
