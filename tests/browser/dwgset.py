# A whole drawing set in one PDF: each sheet filed under the marks in its title, shown on the piece, and linked to the AR check.
import os
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
flat=lambda t: t.replace('\n',' | ').replace('\t',' ')
KEYS="Object.keys(kstore.docs).filter(k=>k.includes('/dwg/')).map(k=>k.split('/dwg/')[1]+':'+(kstore.docs[k].f||[]).map(f=>f.n+(f.oh?' (opp hand)':'')).join(';')).sort().join(' | ')"
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':780},is_mobile=True,has_touch=True); A=c.new_page()
    A.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); A.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
    A.goto(U); A.wait_for_timeout(2000); A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000)
    A.click('#jt button[data-t=board]'); A.wait_for_timeout(400)
    done="/sheets? filed|could not|Nothing was added/.test(document.getElementById('dsmsg')?.textContent||'')"
    A.set_input_files('#dsetf',T+'/Drawing set.pdf'); A.wait_for_function(done,timeout=90000)
    print('1 set added:',A.inner_text('#dsmsg'))
    A.wait_for_timeout(1200); print('2 filed as:',A.evaluate(KEYS))
    n1=len(A.evaluate("kstore.tx('files','readonly',s=>s.getAllKeys())"))
    A.evaluate("__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk==='C2'))"); A.wait_for_timeout(1500); A.click('#pt button[data-t=dwg]')
    A.wait_for_function("(()=>{const c=document.querySelector('#pp .dwv canvas');return c&&c.width>1000})()",timeout=30000)
    t=flat(A.inner_text('#pp')); print('3 C2 drawing tab:', 'opposite hand note' if 'opposite hand' in t else 'NO opposite hand note','| drawn',A.evaluate("document.querySelector('#pp .dwv canvas').width"),'px wide | job drawings listed:', 'General arrangements and lists, 1 sheet' in t)
    A.click('#pp .dwv'); print('4 tap enlarges:',A.evaluate("document.querySelector('#pp .dwv').classList.contains('big')"))
    A.click('#pp [data-go=over]'); A.wait_for_timeout(500); print('5 to the AR check:',A.inner_text('#pt button.on'),'| has Show the drawing:',A.locator('#pp [data-go=dwg]').count()==1)
    A.click('#pp [data-go=dwg]'); A.wait_for_timeout(500); print('6 back to:',A.inner_text('#pt button.on'))
    A.click('#pp [data-go=chk]'); A.wait_for_timeout(500); print('7 to the check list:',A.inner_text('#pt button.on'),'| has Show the drawing:',A.locator('#pp [data-go=dwg]').count()==1)
    A.evaluate("__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk==='B5'))"); A.wait_for_timeout(1200); A.click('#pt button[data-t=dwg]'); A.wait_for_timeout(500)
    print('8 a piece with no sheet:',flat(A.inner_text('#pp')).split('Drawing for B5')[1][:40].strip(' |'),'| AR link shown:',A.locator('#pp [data-go=over]').count()==1)
    A.click('#back'); A.wait_for_timeout(600); A.click('#jt button[data-t=board]'); A.wait_for_timeout(400)
    A.evaluate("document.getElementById('dsmsg').textContent=''"); A.set_input_files('#dsetf',T+'/Drawing set.pdf'); A.wait_for_function(done,timeout=90000)
    n2=len(A.evaluate("kstore.tx('files','readonly',s=>s.getAllKeys())"))
    print('9 added again:','replaced' in A.inner_text('#dsmsg'),'| C1 sheets:',A.evaluate("Object.keys(kstore.docs).filter(k=>k.endsWith('/dwg/C1')).map(k=>kstore.docs[k].f.length)[0]"),'| stored files before and after:',n1,n2)
    A.set_input_files('#dsetf',T+'/MPI report 0042.pdf'); A.wait_for_timeout(300); A.wait_for_function(done,timeout=90000); A.wait_for_timeout(1200); print('10 a PDF that is not a drawing set:',A.inner_text('#dsmsg')[:60],'| set still there:',A.evaluate("Object.keys(kstore.docs).filter(k=>k.endsWith('/dwg/C1')).map(k=>kstore.docs[k].f.length)[0]"))
    # an iPhone gets no Start live AR button, and Drawing sits next to AR check
    ci=b.new_context(viewport={'width':390,'height':780},is_mobile=True,has_touch=True,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1'); I=ci.new_page()
    I.on('pageerror',lambda e: errs.append('PAGEERR '+str(e))); I.goto(U); I.wait_for_timeout(2000); I.set_input_files('#ifc',T+'/Test portal frame.ifc'); I.wait_for_timeout(9000)
    home=I.evaluate("({shown:!document.getElementById('insi').hidden,t:document.getElementById('insit').innerText.replace(/\\s+/g,' ').slice(0,70)})")
    I.evaluate("__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk==='C1'))"); I.wait_for_timeout(1500); I.click('#pt button[data-t=over]'); I.wait_for_timeout(500)
    print('11 iPhone AR check: Start live AR shown:',I.locator('#tab1').count()==1,'| Live camera is the main button:','go' in (I.get_attribute('#liv','class') or ''),'| first tabs:',I.evaluate("[...document.querySelectorAll('#pt [data-t]')].slice(0,3).map(x=>x.textContent).join(', ')"))
    print('11b iPhone outside Safari is told to use Safari:','only works in Safari' in I.inner_text('#pp'),'| Safari button goes to:',(I.get_attribute('#tosaf','href') or '')[:28]+'...'+(I.get_attribute('#tosaf','href') or '')[-12:])
    print('11c iPhone Safari is shown how to add the Home Screen icon:',home['shown'],'|',home['t'],'| not shown on other devices:',A.evaluate("document.getElementById('insi').hidden"))
    A.evaluate("__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk==='C1'))"); A.wait_for_timeout(1200); A.click('#pt button[data-t=over]'); A.wait_for_timeout(400); print('12 other devices keep Start live AR:',A.locator('#tab1').count()==1)
    b.close()
print('ERRORS',errs)
