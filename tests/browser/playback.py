import os,sys
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
def page(b,tag):
    c=b.new_context(viewport={'width':1100,'height':900}); q=c.new_page()
    q.on('console',lambda m: errs.append(tag+': '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append(tag+' PAGEERR '+str(e)))
    return c,q
def signin(q,email):
    q.fill('#kce',email); q.click('#kcs'); q.wait_for_selector('#kcc'); q.fill('#kcc','123456'); q.click('#kcv'); q.wait_for_load_state('load'); q.wait_for_timeout(3500)
def cols(q):
    return q.evaluate("""()=>{const k=__k,c=k.M1.geometry.attributes.color.array,o={};k.J.job.pieces.forEach((p,i)=>{const r=k.J.r1[i],h='#'+[c[r[0]],c[r[0]+1],c[r[0]+2]].map(x=>x.toString(16).padStart(2,'0')).join('');o[h]=(o[h]||0)+1});return o}""")
with sync_playwright() as p:
    b=p.chromium.launch(); ca,A=page(b,'A'); A.goto(U); A.wait_for_timeout(2000); signin(A,'owner@test.co')
    A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000); n=A.evaluate("__k.J.job.pieces.length"); jid=A.evaluate("__k.J.id")
    A.click('#jt button[data-t=board]'); A.wait_for_timeout(500); print('1 no programme yet, panel shown:',A.locator('#pgo').count()+A.locator('#pgp').count())
    A.click('#epl'); A.wait_for_timeout(4000)
    A.click('button[data-tab=plan]'); A.click('#open4d'); A.wait_for_timeout(300); print('2 nothing selected yet:',A.inner_text('#status')[:60])
    A.click('button[data-tab=overview]')
    A.fill('#draftCentres','0,6,12'); A.click('#generateDraft'); A.wait_for_timeout(1500)
    A.fill('#prefLab','10'); A.fill('#prefCrane','100'); A.fill('#prefPlant','0'); A.fill('#prefFixed','0'); A.fill('#prefStart','2027-01-11'); A.click('#apply'); A.wait_for_timeout(500)
    A.click('button[data-tab=compare]'); A.click('#calculate'); A.wait_for_timeout(3000); A.click('[data-pick]'); A.wait_for_timeout(500)
    A.click('#open4d'); A.wait_for_timeout(9000)
    print('3 back in the job:',A.inner_text('#title'),'| playing or finished:',A.locator('#pgp').count()==1)
    A.wait_for_timeout(6000); g=A.evaluate("Object.values(kstore.docs).length&&kstore.docs['jobs/'+__k.J.id+'/prog/plan']"); days=g['days']; jid=A.evaluate("__k.J.id")
    print('4 programme:',days,'days,',len(g['acts']),'activities with pieces,',sum(len(a['g']) for a in g['acts']),'piece entries of',n,'| first date',(g['dates'] or ['none'])[0])
    A.fill('#pgr','0'); A.dispatch_event('#pgr','input'); A.wait_for_timeout(300); c0=cols(A); print('5 day 0 colours:',c0,'|',A.inner_text('#pgt').replace('\n',' / ')[:90])
    A.evaluate("d=>{const r=document.getElementById('pgr');r.value=d;r.dispatchEvent(new Event('input',{bubbles:true}))}",1); A.wait_for_timeout(300); print('6 day 1:',cols(A),'|',A.inner_text('#pgt').replace('\n',' / ')[:200])
    A.evaluate("d=>{const r=document.getElementById('pgr');r.value=d;r.dispatchEvent(new Event('input',{bubbles:true}))}",days); A.wait_for_timeout(300); cl=cols(A); print('7 last day:',cl,'|',A.inner_text('#pgt').replace('\n',' / ')[:120])
    A.evaluate("d=>{const r=document.getElementById('pgr');r.value=d;r.dispatchEvent(new Event('input',{bubbles:true}))}",days+1); A.wait_for_timeout(300); print('7b complete:',cols(A),'|',A.inner_text('#pgt').replace('\n',' / ')[:120])
    A.screenshot(path=T+'/playback.png')
    A.click('#pgp'); A.wait_for_timeout(1300); d1=A.evaluate("__k.play.day"); print('8 play restarts from the start and runs: day',d1,'| button',A.inner_text('#pgp'))
    A.click('#pgp'); A.wait_for_timeout(1200); print('9 pause holds: day',A.evaluate("__k.play.day"),'| button',A.inner_text('#pgp'))
    A.click('#pgp'); A.wait_for_timeout(800*(days+3)); print('10 runs to the end and stops: step',A.evaluate("__k.play.day"),'of',days+1,'| button',A.inner_text('#pgp'))
    A.click('#jt button[data-t=pieces]'); A.wait_for_timeout(300); print('11 other tab goes back to stage colours:',cols(A))
    A.click('#jt button[data-t=board]'); A.wait_for_timeout(300); A.click('#pgx'); A.wait_for_timeout(300); print('12 back to stage colours button:',cols(A),'| show button:',A.locator('#pgo').count())
    A.wait_for_timeout(2500)
    cb,B=page(b,'B'); B.goto(U); B.wait_for_timeout(1500); signin(B,'fitter@test.co'); A.goto(U); A.wait_for_timeout(3000); A.click('button[data-a=view]') if A.locator('button[data-a=view]').count() else A.click('button[data-a=edit]'); A.wait_for_timeout(1200); B.click('#kcr'); B.wait_for_load_state('load'); B.wait_for_timeout(7000)
    B.click('[data-j]'); B.wait_for_timeout(5000); B.click('#jt button[data-t=board]'); B.wait_for_timeout(600); B.click('#pgo'); B.wait_for_timeout(300); B.click('#pgp'); B.wait_for_timeout(2000)
    print('13 second device plays the same programme: day',B.evaluate("__k.play.day"),'|',B.inner_text('#pgt').replace('\n',' / ')[:80])
    B.goto(U+'#j='+jid+'&play=1'); B.reload(); B.wait_for_timeout(9000); print('14 link opens straight into playback:',B.inner_text('#title'),'| day',B.evaluate("__k.play&&__k.play.day"))
    # the same programme on the full-size frame: a file that plays, and one day stood still
    from pxr import Usd
    B.click('#jt button[data-t=site]'); B.wait_for_timeout(2500)
    def seq(v,name):
        B.evaluate("v=>__k.arDay(v)",v); r=B.evaluate("(()=>{const a=__k.arFile(false,null);return {u:Array.from(a.u),l:a.labels,end:a.end}})()"); open(T+'/'+name,'wb').write(bytes(r['u'])); st=Usd.Stage.Open(T+'/'+name)
        ms=[p for p in st.Traverse() if p.GetTypeName()=='Mesh']; an=[p for p in ms if p.GetAttribute('xformOp:scale') and p.GetAttribute('xformOp:scale').GetNumTimeSamples()>0]
        return r,st,ms,an
    r,st,ms,an=seq('play','seq.usdz'); steel=[p for p in ms if p.GetName().startswith('steelday')]
    import re as _re
    dn=sorted(int(_re.search(r'steelday(\d+)a',p.GetName()).group(1)) for p in ms if _re.search(r'steelday\d+a$',p.GetName())); k1,k2=dn[0],dn[1]; at=lambda k:(k-1)*48+12
    d1=[p for p in ms if p.GetName()=='steelday%da'%k1][0].GetAttribute('xformOp:scale'); d2=[p for p in ms if p.GetName()=='steelday%da'%k2][0].GetAttribute('xformOp:scale')
    print('16 frame file that plays the sequence:',len(steel)//2,'days of steel of',days,'| ends at frame',st.GetEndTimeCode(),'at',st.GetTimeCodesPerSecond(),'a second | moving parts',len(an),'| steel days',dn,'| day %d steel shows on its day:'%k1,d1.Get(at(k1))[0]>.9,'and is swapped for green after:',d1.Get(at(k1+1))[0]<.01,'| day %d steel hidden before its day:'%k2,d2.Get(at(k1))[0]<.01,'shows on it:',d2.Get(at(k2))[0]>.9)
    print('17 signs:',' | '.join(r['l'][:3]),'...',r['l'][-1])
    r2,st2,ms2,an2=seq(k2,'day2.usdz'); print('18 one day stood still:',' '.join(sorted(p.GetName() for p in ms2 if p.GetName().startswith('steel'))),'| nothing moves:',len(an2)==0,'|',r2['l'][0])
    r3,st3,ms3,an3=seq(None,'now.usdz'); print('19 as it stands now is unchanged:',len([p for p in ms3 if p.GetName().startswith('steel')]),'steel meshes, no signs:',len(r3['l'])==0)
    seqok = len(steel)>=2 and st.GetEndTimeCode()>0 and d1.Get(at(k1))[0]>.9 and d1.Get(at(k1+1))[0]<.01 and d2.Get(at(k1))[0]<.01 and d2.Get(at(k2))[0]>.9 and len(an2)==0
    A.goto(U); A.wait_for_timeout(3000); A.evaluate("j=>__k.openJob(j)",jid); A.wait_for_timeout(2500); A.click('#jt button[data-t=board]'); A.wait_for_timeout(500); A.click('#epl'); A.wait_for_timeout(4000)
    dup=A.evaluate("j=>{const s=JSON.parse(localStorage.getItem('kss-erection-planner-v2.1'));const m=s.projects.filter(p=>p.source&&p.source.job===j);return {n:m.length,all:s.projects.length,lab:m[0]&&m[0].settings.labour,cur:s.current===(m[0]&&m[0].id),msg:document.getElementById('status').textContent}}",jid)
    print('14b Plan the erection pressed a second time:',dup); seqok = seqok and dup['n']==1 and str(dup['lab'])=='10' and 'already made' in dup['msg']
    A.goto(U+'planner.html'); A.wait_for_timeout(3000); A.click('#new'); A.wait_for_timeout(300); A.click('button[data-tab=plan]'); A.click('#open4d'); A.wait_for_timeout(300); print('15 planner with no job tied:',A.inner_text('#status')[:70])
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs or not seqok else 0)
