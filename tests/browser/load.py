# Loading a job in one go, adding to one that is there, the questions asked on the way, scanning a code, and the workshop's view of it all.
import os,sys,shutil
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]; ok=True
def check(n,c,x=''):
    global ok; ok=ok and bool(c); print(('ok   ' if c else 'FAIL ')+n,x)
def page(b,tag):
    c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,accept_downloads=True); q=c.new_page()
    q.on('console',lambda m: errs.append(tag+': '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append(tag+' PAGEERR '+str(e))); return q
def signin(q,email):
    q.fill('#kce',email); q.click('#kcs'); q.wait_for_selector('#kcc'); q.fill('#kcc','123456'); q.click('#kcv'); q.wait_for_load_state('load'); q.wait_for_timeout(3500)
flat=lambda t: t.replace('\n',' | '); D=lambda q: q.evaluate('kstore.docs')
def jobs(q): return [k for k,v in D(q).items() if v and k.startswith('jobs/') and k.count('/')==1 and not v.get('gone')]
def done(q): q.wait_for_selector('#sho',timeout=90000); q.wait_for_timeout(1200); return flat(q.inner_text('#shb'))
def marks(q,j): return {k.split('/dwg/')[1]:[f['n'] for f in v['f']] for k,v in D(q).items() if k.startswith(j+'/dwg/') and v}
def pick(q,t): q.wait_for_selector('.shq button'); q.click(f'.shq button:has-text("{t}")')
with sync_playwright() as p:
    b=p.chromium.launch(); A=page(b,'A'); A.goto(U); A.wait_for_timeout(2000); check('signed out, the sign-in is near the top',A.evaluate("document.getElementById('cloud').getBoundingClientRect().top")<160); signin(A,'owner@test.co')
    A.set_input_files('#anyf',[T+'/Test portal frame.ifc',T+'/Drawing set.pdf',T+'/Test matrix.xlsx']); A.wait_for_selector('#shs li.on'); A.screenshot(path=T+'/load-1.png'); s=done(A); A.screenshot(path=T+'/load-2.png'); print('     '+s)
    J=jobs(A)[0]; d=D(A); m=marks(A,J); check('model, drawings and hours all in from one pick',len(jobs(A))==1 and 'C1' in m and d[J+'/tender/main']['sold']==300 and 'QR codes put on 3' in s)
    with A.expect_download() as dl: A.click('#shq')
    dl.value.save_as(T+'/qr.pdf'); check('drawings with codes can be saved',open(T+'/qr.pdf','rb').read(4)==b'%PDF',dl.value.suggested_filename)
    A.click('#sho'); A.wait_for_timeout(600); check('ends on the job, at its pieces',A.is_visible('#job') and A.inner_text('#jt .on')=='Pieces')
    # one more drawing from inside the job
    shutil.copy(T+'/MPI report 0042.pdf',T+'/Beam B5 Rev A.pdf'); A.set_input_files('#anyf',T+'/Beam B5 Rev A.pdf'); s=done(A); m2=marks(A,J); check('one more drawing is added and nothing is lost',all(m2.get(k)==v for k,v in m.items()) and len(m2['B5'])==1,m2['B5']); A.click('#sho')
    shutil.copy(T+'/Drawing set.pdf',T+'/Whole set.pdf'); A.set_input_files('#anyf',T+'/Whole set.pdf'); s=done(A); m3=marks(A,J); check('the same sheets again replace themselves',m3==m2 or {k:len(v) for k,v in m3.items()}=={k:len(v) for k,v in m2.items()},[m3,s[:200]]); n=A.evaluate("kstore.tx('files','readonly',s=>s.getAllKeys())"); ids={f['id'] for k,v in D(A).items() if '/dwg/' in k and v for f in v['f']}; check('every filed drawing still has its file',ids<=set(n)); A.click('#sho')
    # the same matrix over hours typed by hand
    A.evaluate("j=>kings.use('db').then(d=>d.doc(j+'/tender/main').set({ref:'X',sold:999,ops:{}}))",J); A.set_input_files('#anyf',T+'/Test matrix.xlsx'); pick(A,'Keep what is there'); s=done(A); check('hours typed by hand are kept when asked',D(A)[J+'/tender/main']['sold']==999 and 'were kept' in s); A.click('#sho')
    A.evaluate("j=>kings.use('db').then(d=>d.doc(j+'/st/probe').set({s:3}))",J); A.set_input_files('#anyf',T+'/Test portal frame.ifc'); pick(A,'Cancel'); A.wait_for_timeout(400); check('replacing the model can be cancelled',D(A)[J]['rev']==1 and A.locator('#sh').is_hidden())
    A.set_input_files('#anyf',T+'/Test portal frame.ifc'); pick(A,'Yes, replace'); s=done(A); check('or done, keeping the records',D(A)[J]['rev']==2 and D(A)[J+'/st/probe']['s']==3 and marks(A,J)==m3,s[:140]); A.click('#sho'); A.click('#back'); A.wait_for_timeout(500)
    # from the home screen
    A.wait_for_timeout(1500); check('a record for a piece that is no longer in the model is not counted','No pieces marked' in A.inner_text('[data-j]') and '0%' in A.inner_text('#dash'),flat(A.inner_text('[data-j]')))
    A.evaluate("j=>{const k=__k.J.job.pieces.map(p=>p.key);return kings.use('db').then(async d=>{for(const x of k)await d.doc(j+'/st/'+x).set({s:7})})}",J); A.wait_for_timeout(1500); check('the job card shows how far on it is','All erected' in A.inner_text('[data-j]') and '100%' in A.inner_text('#dash'),flat(A.inner_text('[data-j]')))
    shutil.copy(T+'/Test portal frame.ifc',T+'/Test portal frame P02.ifc'); A.set_input_files('#anyf',T+'/Test portal frame P02.ifc'); A.wait_for_selector('.shq'); q=flat(A.inner_text('#shb')); pick(A,'Yes, update'); s=done(A); check('a newer issue of a model is recognised','newer version' in q and len(jobs(A))==1 and D(A)[J]['rev']==3); A.click('#sho'); A.click('#back'); A.wait_for_timeout(400)
    A.set_input_files('#anyf',T+'/Beam B5 Rev A.pdf'); A.wait_for_selector('.shq'); A.screenshot(path=T+'/load-3.png'); q=flat(A.inner_text('#shb')); A.locator('.shq button').first.click(); s=done(A); check('drawings on their own ask which job','Which job' in q and len(marks(A,J)['B5'])==1); A.click('#sho'); A.click('#back'); A.wait_for_timeout(400)
    A.set_input_files('#anyf',T+'/Drawing C1.pdf'); pick(A,'None of these'); A.wait_for_timeout(1500); check('or can still be turned into a model',A.is_visible('#dbox')); 
    open(T+'/bad.ifc','w').write('no'); A.set_input_files('#anyf',T+'/bad.ifc'); s=done(A); check('a bad model says so and adds nothing','did not work' in s and len(jobs(A))==1,s[:160]); A.click('#sho')
    open(T+'/plan.dwg','w').write('x'); A.set_input_files('#anyf',T+'/plan.dwg'); A.wait_for_timeout(500); check('a DWG is explained','PDF first' in A.inner_text('#addmsg'))
    # scanning
    CAM="""t=>{const q=qrcode(0,'M');q.addData(t);q.make();const n=q.getModuleCount(),z=8,c=document.createElement('canvas');c.width=640;c.height=900;const g=c.getContext('2d');const f=()=>{g.fillStyle='#ddd';g.fillRect(0,0,640,900);g.fillStyle='#fff';g.fillRect(90,200,(n+8)*z,(n+8)*z);g.fillStyle='#000';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))g.fillRect(90+(x+4)*z,200+(y+4)*z,z,z)};f();setInterval(f,80);const s=c.captureStream(10);Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{window.__st=s;return s}}})}"""
    A.evaluate(CAM,'https://example.com/other'); A.click('#scb'); A.wait_for_timeout(2500); check('somebody else\'s code is refused','not from this app' in A.inner_text('#scm')); A.screenshot(path=T+'/load-4.png'); A.click('#scx')
    A.evaluate(CAM,f'https://pill2.github.io/kings-ar/#j={J[5:]}&p=C2&ar=1'); A.click('#scb'); A.wait_for_function("__k.P&&__k.P.p.mk==='C2'",timeout=20000); A.wait_for_timeout(1000); check('scanning a drawing opens its piece',A.is_visible('#piece') and A.is_hidden('#scan'),A.inner_text('#pt .on')); check('and lets go of the camera',A.evaluate("__st.getTracks().every(t=>t.readyState==='ended')"))
    A.click('#pt ~ .tabm'); A.wait_for_timeout(200); w=A.evaluate("[...document.querySelectorAll('#pt button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})"); check('More shows every tab',w); A.click('#pt button[data-t=dwg]'); A.wait_for_timeout(300); check('and folds away after a choice',not A.evaluate("document.getElementById('pt').classList.contains('all')"))
    # workshop
    B=page(b,'B'); B.goto(U); B.wait_for_timeout(1500); signin(B,'fitter@test.co'); A.goto(U); A.wait_for_timeout(3500); check('somebody waiting brings the people list up',not A.evaluate("document.getElementById('cloud').classList.contains('low')")); A.click('button[data-a=shop]'); A.wait_for_timeout(1500); check('and it drops back once they are in',A.evaluate("document.getElementById('cloud').classList.contains('low')"))
    B.click('#kcr'); B.wait_for_load_state('load'); B.wait_for_timeout(6000); B.screenshot(path=T+'/load-5.png'); B.click('[data-j]'); B.wait_for_timeout(3500); B.set_input_files('#anyf',[T+'/Beam B5 Rev A.pdf',T+'/Test matrix.xlsx']); s=done(B); check('the workshop can add drawings but not tender hours','left out' in s and '300' not in s and 'filed' in s,s[:260]); check('and holds no tender record',not [k for k,v in D(B).items() if '/tender/' in k and v]); B.click('#sho')
    b.close()
print('ERRORS',errs); sys.exit(1 if errs or not ok else 0)
