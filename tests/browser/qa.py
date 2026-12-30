import os,sys
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(accept_downloads=True); q=c.new_page()
    q.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
    q.goto(U); q.wait_for_timeout(2500); q.set_input_files('#ifc',T+'/Test portal frame.ifc'); q.wait_for_timeout(9000)
    q.evaluate("""async()=>{const d=await kings.use('db'),J=__k.J,ps=J.job.pieces;for(const [i,p] of ps.entries()){if(i<10)await d.doc(`jobs/${J.id}/chk/${p.key}`).set({r:{len:{ok:1},f1:{ok:i===3?0:1}},sign:i===3?null:{name:'Paul Phillips',t:Date.now()},rev:1,by:'me',t:Date.now()});await d.doc(`jobs/${J.id}/st/${p.key}`).set({s:i<10?4:2,by:'me',t:Date.now()})}}""")
    q.click('#jt button[data-t=jc]'); q.fill('#rgk','C1'); q.fill('#rgw','Dai Jones'); q.fill('#rgh','2'); q.click('button[data-rg=add]'); q.wait_for_timeout(400); q.click('button[data-rg=start]'); q.wait_for_timeout(300); q.fill('[data-h]','2.5'); q.click('button[data-rg=done]'); q.wait_for_timeout(400)
    q.fill('#rgk','R3'); q.fill('#rgw','Dai Jones'); q.fill('#rgh','1'); q.click('button[data-rg=add]'); q.wait_for_timeout(400)
    q.click('#jt button[data-t=wd]'); q.wait_for_timeout(300)
    for wid,st in [('W1','Inspection report recorded'),('W2','Hold or query'),('W3','Completed, awaiting inspection')]:
        q.fill('#rgk','C1'); q.fill('#rgi',wid); q.fill('#rgc','Base plate'); q.fill('#rgr','Dwg 101 B'); q.fill('#rgx','Column foot'); q.click('button[data-rg=add]'); q.wait_for_timeout(400)
        d=q.locator('#rgl details').first; d.locator('summary').click(); d.locator('[data-f=st]').select_option(st); d.locator('[data-f=welder]').fill('KW07'); d.locator('[data-f=ref]').fill('MPI-0042'); d.locator('button[data-rg=wev]').click(); q.wait_for_timeout(400)
    q.click('#jt button[data-t=qa]'); q.wait_for_timeout(600)
    t=q.inner_text('#jp').replace('\n',' | '); print('1 QA outstanding view:',t[:520])
    print('2 rows shown (outstanding only):',q.locator('#jp table tr').count()-1)
    q.click('#qat'); q.wait_for_timeout(300); print('3 rows shown (all):',q.locator('#jp table tr').count()-1)
    with q.expect_download() as d: q.click('#qac')
    d.value.save_as(T+'/qa.csv'); print('4 csv head:',open(T+'/qa.csv',encoding='utf-8-sig').read().split('\r\n')[:3])
    with q.expect_download() as d: q.click('#qap')
    d.value.save_as(T+'/completion.pdf'); print('5 pdf:',d.value.suggested_filename)
    q.locator('#jp button[data-p]').first.click(); q.wait_for_timeout(2000); print('6 open piece from register:',q.inner_text('#title'))
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs else 0)
