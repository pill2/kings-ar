import os,sys
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
def page(b,tag):
    c=b.new_context(accept_downloads=True,viewport={'width':1100,'height':1000}); q=c.new_page()
    q.on('console',lambda m: errs.append(tag+': '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append(tag+' PAGEERR '+str(e)))
    return c,q
def signin(q,email):
    q.fill('#kce',email); q.click('#kcs'); q.wait_for_selector('#kcc'); q.fill('#kcc','123456'); q.click('#kcv'); q.wait_for_load_state('load'); q.wait_for_timeout(3500)
flat=lambda t: t.replace('\n',' | ').replace('\t',' ')
with sync_playwright() as p:
    b=p.chromium.launch(); ca,A=page(b,'A'); A.goto(U); A.wait_for_timeout(2000); signin(A,'owner@test.co')
    A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000)
    A.click('#jt button[data-t=tv]'); A.wait_for_timeout(400); print('1 empty:',flat(A.inner_text('#jp'))[:120])
    A.click('#tve'); A.fill('#tvr','T-100'); A.fill('#tvt','3.5'); A.fill('#tvs','40'); A.fill('[data-tvo="3"]','10'); A.fill('[data-tvo="4"]','20'); A.fill('[data-tvo="8"]','2'); A.fill('#tvn','Test tender sheet'); A.click('#tvsv'); A.wait_for_timeout(500)
    print('2 saved:',flat(A.inner_text('#jp'))[:420])
    A.select_option('#tjo','Welding'); A.fill('#tjm','2'); A.fill('#tjh','3'); A.fill('#tjn','Card 14'); A.click('#tja'); A.wait_for_timeout(500)
    print('3 paper hours:',flat(A.inner_text('.nums'))[:200],'||',A.inner_text('#tjmsg'))
    A.fill('#tjh',''); A.click('#tja'); A.wait_for_timeout(200); print('4 no hours refused:',A.inner_text('#tjmsg'))
    A.select_option('#tjo','Fit-up'); A.fill('#tjm','1'); A.fill('#tjh','12'); A.click('#tja'); A.wait_for_timeout(500)
    A.select_option('#tjo','Cutting'); A.fill('#tjh','1.5'); A.click('#tja'); A.wait_for_timeout(500)
    rows=[flat(r.inner_text()) for r in A.locator('#jp .sc').first.locator('tr').all()]; print('5 table:'); [print('   ',r) for r in rows]
    print('6 over-run rows in red:',A.locator('#jp .sc').first.locator('tr[style*=red]').count())
    A.fill('#tjh','30'); A.select_option('#tjo','Other'); A.click('#tja'); A.wait_for_timeout(500); print('7 over the price hours:',[x for x in A.inner_text('#jp').split('\n') if 'hours over' in x])
    with A.expect_download() as dl: A.click('#tvc')
    dl.value.save_as(T+'/tv.csv'); print('8 csv:',open(T+'/tv.csv',encoding='utf-8-sig').read().replace('\r\n',' / ')[:330])
    n=A.locator('[data-tjd]').count(); A.locator('[data-tjd]').first.click(); A.wait_for_timeout(500); print('9 remove an entry:',n,'->',A.locator('[data-tjd]').count(),'|',flat(A.inner_text('.nums'))[:60])
    A.click('#jt button[data-t=board]'); A.wait_for_timeout(300); print('10 progress tab hours:',[x for x in flat(A.inner_text('#jp')).split(' | ') if 'person-hours booked' in x or x.startswith('Fit-up') or x.startswith('Welding')])
    A.click('#jt button[data-t=tv]'); A.wait_for_timeout(300); A.click('#tve'); A.fill('#tvt',''); A.click('#tvsv'); A.wait_for_timeout(500); print('10b weight left empty:',[x for x in flat(A.inner_text('#jp')).split(' | ') if 'weight' in x.lower() and 'welded' not in x], '| per tonne shown:', 'tender hours per tonne' in A.inner_text('#jp'))
    A.click('#back'); A.wait_for_timeout(600); print('11 jobs at a glance:',flat(A.inner_text('#dash'))[:300])
    A.wait_for_timeout(2500)
    cb,B=page(b,'B'); B.goto(U); B.wait_for_timeout(1500); signin(B,'fitter@test.co'); A.goto(U); A.wait_for_timeout(3000); A.click('button[data-a=view]'); A.wait_for_timeout(1200); B.click('#kcr'); B.wait_for_load_state('load'); B.wait_for_timeout(7000)
    print('12 view-only device, glance:',flat(B.inner_text('#dash'))[-70:])
    B.click('[data-dj]'); B.wait_for_timeout(5000); B.click('#jt button[data-t=tv]'); B.wait_for_timeout(500)
    print('13 view-only sees figures:', 'hours booked' in B.inner_text('#jp'),'| edit button:',B.locator('#tve').count(),'| add hours:',B.locator('#tja').count(),'| remove buttons:',B.locator('[data-tjd]').count())
    A.click('[data-j]'); A.wait_for_timeout(5000); A.click('#jt button[data-t=tv]'); A.wait_for_timeout(400); A.fill('#tjn','half typed'); A.fill('#tjh','7')
    A.evaluate("kings.use('db').then(d=>d.doc('jobs/'+__k.J.id+'/st/zz').set({s:1}))"); A.wait_for_timeout(1200); print('14 typing survives a change from elsewhere:',A.input_value('#tjn'),'|',A.input_value('#tjh'))
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs else 0)
