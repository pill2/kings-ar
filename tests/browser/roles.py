# Office and workshop sign-ins: what a workshop device is shown, what it is sent, and what it can still do.
import os,sys
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
def page(b,tag):
    c=b.new_context(viewport={'width':1100,'height':1000}); q=c.new_page()
    q.on('console',lambda m: errs.append(tag+': '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append(tag+' PAGEERR '+str(e)))
    return c,q
def signin(q,email):
    q.fill('#kce',email); q.click('#kcs'); q.wait_for_selector('#kcc'); q.fill('#kcc','123456'); q.click('#kcv'); q.wait_for_load_state('load'); q.wait_for_timeout(3500)
tabs=lambda q,i: [x.strip() for x in q.inner_text(i).split('\n') if x.strip()]
secret="Object.keys(kstore.docs).filter(p=>kstore.docs[p]&&/\\/tender\\//.test(p)).length"
hours="Object.keys(kstore.docs).filter(p=>kstore.docs[p]&&/\\/time\\//.test(p)).length"
with sync_playwright() as p:
    b=p.chromium.launch(); ca,A=page(b,'A'); A.goto(U); A.wait_for_timeout(2000); signin(A,'owner@test.co')
    A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000); jid=A.evaluate("__k.J.id")
    A.click('#jt button[data-t=tv]'); A.wait_for_timeout(300); A.click('#tve'); A.fill('#tvs','40'); A.fill('[data-tvo="4"]','20'); A.click('#tvsv'); A.wait_for_timeout(400)
    A.select_option('#tjo','Welding'); A.fill('#tjh','5'); A.click('#tja'); A.wait_for_timeout(2500)
    print('1 office (owner) job tabs:',tabs(A,'#jt'),'| tender records on device:',A.evaluate(secret))
    cb,B=page(b,'B'); B.goto(U); B.wait_for_timeout(1500); signin(B,'fitter@test.co'); A.goto(U); A.wait_for_timeout(3000)
    print('2 owner sees the request with choices:',[x.inner_text() for x in A.locator('[data-m]').all()])
    A.click('button[data-a=shop]'); A.wait_for_timeout(1500); print('3 after approving for the workshop:',A.inner_text('#cloud table').split('\n')[-1].replace('\t',' | ')[:110])
    B.click('#kcr'); B.wait_for_load_state('load'); B.wait_for_timeout(7000)
    print('4 workshop home: planner link shown',B.is_visible('#plnk'),'| glance columns',B.inner_text('#dash table tr').replace('\t',' | '),'| tender records sent to it:',B.evaluate(secret),'| hours records sent to it:',B.evaluate(hours))
    B.click('[data-j]'); B.wait_for_timeout(5000); print('5 workshop job tabs:',tabs(B,'#jt'))
    B.evaluate("__k.openPiece(0)"); B.wait_for_timeout(1500); print('6 workshop piece tabs:',tabs(B,'#pt'))
    B.click('#pt button[data-t=time]'); B.wait_for_timeout(400); print('6b workshop piece Time tab opens:', 'Time' in B.inner_text('#pt button.on'))
    B.select_option('#stg','3'); B.wait_for_timeout(2500); A.click('[data-j]'); A.wait_for_timeout(4000); print('7 workshop can move a piece on, office sees it:',A.evaluate("Object.values(kstore.docs).filter(d=>d&&d.s===3).length"))
    r=B.evaluate("kings.use('db').then(d=>d.doc('jobs/'+__k.J.id+'/tender/main').set({sold:1})).then(()=>new Promise(r=>setTimeout(r,2500))).then(()=>1)"); A.wait_for_timeout(1500)
    print('8 workshop device tries to write a tender figure: office still has',A.evaluate("kstore.docs['jobs/'+__k.J.id+'/tender/main'].sold"),'| workshop upload queue not stuck:',B.evaluate("Object.keys(JSON.parse(localStorage.getItem('kc-dirty')||'{}')).length"))
    B.goto(U+'#j='+jid+'&play=1'); B.reload(); B.wait_for_timeout(6000); print('9 playback link on a workshop device opens:', B.inner_text('#jt button.on'))
    # the erection planner: office types rates; they are kept apart and a workshop device is neither sent nor shown them
    A.goto(U+'planner.html'); A.wait_for_timeout(4000); A.fill('#prefLab','10'); A.fill('#prefCrane','700'); A.click('#apply'); A.wait_for_timeout(3000)
    pa=A.evaluate("({inState:JSON.stringify(kstore.docs['planner/state']||{}).includes('craneRate'),costs:JSON.stringify(kstore.docs['planner/costs']||null)})")
    print('9b office planner: rate boxes shown',A.locator('#prefLab').count()==1,'| programme record carries money:',pa['inState'],'| money record:',pa['costs'][:90])
    B.goto(U+'planner.html'); B.wait_for_timeout(7000)
    pb=B.evaluate("({lab:!!document.getElementById('prefLab'),crane:!!document.getElementById('prefCrane'),cm:!!document.getElementById('prefCM'),gang:!!document.getElementById('prefMain'),sent:'planner/costs' in kstore.docs&&kstore.docs['planner/costs']!=null,local:/craneRate|\"labour\":10/.test(localStorage.getItem('kss-erection-planner-v2.1')||''),msg:document.getElementById('status').textContent,got:!!kstore.docs['planner/state']})")
    print('9c workshop planner: programme received',pb['got'],'| rate boxes shown',pb['lab'] or pb['crane'] or pb['cm'],'| gang size box shown',pb['gang'],'| money record sent to it:',pb['sent'],'| money kept on the device:',pb['local'],'|',pb['msg'][:70])
    B.click('button[data-tab=actual]'); B.wait_for_timeout(400); print('9d workshop shift record: cost box shown',B.locator('#aCost').count()==1,'| cost column shown','Cost' in B.inner_text('#actualTable'))
    plok = (not pa['inState']) and '700' in pa['costs'] and pb['got'] and not (pb['lab'] or pb['crane'] or pb['cm'] or pb['sent'] or pb['local']) and pb['gang'] and B.locator('#aCost').count()==0
    A.goto(U); A.wait_for_timeout(3000); A.click('button[data-a=edit]'); A.wait_for_timeout(1500); B.goto(U); B.wait_for_timeout(7000)
    print('10 changed to office:',A.inner_text('#cloud table').split('\n')[-1].replace('\t',' | ')[:60],'| device now has tender records:',B.evaluate(secret))
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs or not plok else 0)
