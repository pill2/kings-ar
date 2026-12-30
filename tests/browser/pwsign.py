# Password sign-in: set one after a link sign-in, then sign in with it on another device with no email.
import os,sys
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]; PW='test-only-pass-91'
def page(b,tag):
    c=b.new_context(viewport={'width':1100,'height':1000}); q=c.new_page()
    q.on('console',lambda m: errs.append(tag+': '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append(tag+' PAGEERR '+str(e)))
    return c,q
head=lambda q: q.inner_text('#cloud').split('\n')[0]
with sync_playwright() as p:
    b=p.chromium.launch(); ca,A=page(b,'A'); A.goto(U); A.wait_for_timeout(2000)
    A.fill('#kce','owner@test.co'); A.fill('#kcp',PW); A.click('#kcl'); A.wait_for_timeout(1200); print('1 password before one is set:',A.inner_text('#cloud [role=status]')[:90])
    A.fill('#kce','owner@test.co'); A.click('#kcs'); A.wait_for_selector('#kcc'); A.fill('#kcc','123456'); A.click('#kcv'); A.wait_for_load_state('load'); A.wait_for_timeout(3500); print('2 link sign-in:',head(A))
    A.fill('#kpw','short'); A.click('#kps'); A.wait_for_timeout(300); print('3 short password:',A.inner_text('#kpm'))
    A.fill('#kpw',PW); A.evaluate("kings.use('db').then(d=>d.doc('probe/x').set({a:1}))"); A.wait_for_timeout(1500); print('4 typing survives a refresh of the panel:',A.input_value('#kpw')==PW)
    A.click('#kps'); A.wait_for_timeout(1200); print('5 set:',A.inner_text('#kpm')[:40],'| box cleared:',A.input_value('#kpw')=='')
    A.click('#kco'); A.wait_for_load_state('load'); A.wait_for_timeout(2500); print('6 signed out:',head(A))
    A.fill('#kce','owner@test.co'); A.fill('#kcp','wrong-one'); A.click('#kcl'); A.wait_for_timeout(1200); print('7 wrong password:',A.inner_text('#cloud [role=status]')[:50])
    A.fill('#kce','owner@test.co'); A.fill('#kcp',PW); A.press('#kcp','Enter'); A.wait_for_load_state('load'); A.wait_for_timeout(3500); print('8 right password, Enter key:',head(A))
    cb,B=page(b,'B'); B.goto(U); B.wait_for_timeout(2000); B.fill('#kce','owner@test.co'); B.fill('#kcp',PW); B.click('#kcl'); B.wait_for_load_state('load'); B.wait_for_timeout(3500)
    print('9 second device, password only, no email:',head(B),'|',B.inner_text('#cloud').split('\n')[1][:60])
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs else 0)
