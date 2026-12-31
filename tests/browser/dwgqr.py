# QR codes on drawings: stamp, print size and place, read the code back, and open the piece from it.
# Needs pdftoppm and python opencv to read the code back out of the saved PDF.
import os,sys,subprocess,glob
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
import cv2
U='http://localhost:8766/'; errs=[]
def read(pdf):
    # the code changes with the job id, and the reader misses the odd one at 150 dpi, so try finer before giving up
    for dpi in (150,220,300):
        for f in glob.glob(T+'/pg-*.png'): os.remove(f)
        subprocess.run(['pdftoppm','-r',str(dpi),'-png',pdf,T+'/pg'],check=True); out=[]
        for f in sorted(glob.glob(T+'/pg-*.png')):
            im=cv2.imread(f); h,w=im.shape[:2]; txt,pts,_=cv2.QRCodeDetector().detectAndDecode(im)
            if pts is None or not txt: out.append((None,'none',w>h,0)); continue
            cx,cy=pts[0][:,0].mean()/w,pts[0][:,1].mean()/h; side=float(((pts[0][0]-pts[0][1])**2).sum()**.5)/dpi*25.4
            out.append((txt,('top' if cy<.5 else 'bottom')+' '+('right' if cx>.5 else 'left'),w>h,round(side)))
        if all(o[0] for o in out): break
    return out
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(accept_downloads=True,viewport={'width':1100,'height':1000}); A=c.new_page()
    A.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); A.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
    A.goto(U); A.wait_for_timeout(2000); A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000); jid=A.evaluate("__k.J.id")
    def piece(mk): A.evaluate("m=>__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk===m))",mk); A.wait_for_timeout(1500); A.click('#pt button[data-t=dwg]'); A.wait_for_timeout(400)
    piece('C1'); print('1 no drawing yet, QR button shown:',A.locator('#dqr').count())
    A.set_input_files('#dwgf',T+'/Drawing C1.pdf'); A.wait_for_timeout(1500); A.screenshot(path=T+'/photo.png'); A.set_input_files('#dwgf',T+'/photo.png'); A.wait_for_timeout(2000)
    auto=A.evaluate("document.getElementById('dqc').selectedOptions[0].textContent"); A.select_option('#dqc','0'); A.wait_for_timeout(300)
    with A.expect_download() as dl: A.click('#dqr')
    dl.value.save_as(T+'/c1qr.pdf'); r=read(T+'/c1qr.pdf'); print('2 piece file:',dl.value.suggested_filename,'| pages',len(r),'|',A.inner_text('#dmsg'))
    for i,(txt,pos,land,side) in enumerate(r): print('   page',i+1,'landscape' if land else 'portrait','| code',pos,'about',side,'mm | link',(txt or '').replace(jid,'<job>')[-28:])
    ok2=all(t and t.endswith('#j=%s&p=C1&ar=1'%jid) and pos=='top right' for t,pos,_,_ in r)
    A.click('#back'); A.wait_for_timeout(500); piece('R3'); A.set_input_files('#dwgf',T+'/Drawing R1 turned.pdf'); A.wait_for_timeout(1500)
    A.select_option('#dqc','2'); A.wait_for_timeout(200)
    with A.expect_download() as dl: A.click('#dqr')
    dl.value.save_as(T+'/r1qr.pdf'); r2=read(T+'/r1qr.pdf'); print('3 page stored turned, code asked for bottom left:',[(pos,'landscape' if land else 'portrait',side) for _,pos,land,side in r2],'| link ok:',bool(r2[0][0] and r2[0][0].endswith('&p=R3&ar=1')))
    A.click('#back'); A.wait_for_timeout(500); A.click('#jt button[data-t=board]'); A.wait_for_timeout(400)
    with A.expect_download() as dl: A.click('#dqj')
    dl.value.save_as(T+'/jobqr.pdf'); A.wait_for_timeout(600); r3=read(T+'/jobqr.pdf'); print('4 whole job:',dl.value.suggested_filename,'| pages',len(r3),'| pieces on the codes',[ (t or '?').split('&p=')[1].split('&')[0] for t,_,_,_ in r3],'|',A.inner_text('#net')[:60])
    B=c.new_page(); B.on('pageerror',lambda e: errs.append('B PAGEERR '+str(e))); B.goto(r[0][0]); B.wait_for_timeout(7000)
    print('5 scanning the C1 code opens:',B.inner_text('#title')[:40],'| tab showing:',B.evaluate("document.querySelector('#pt button[aria-selected=true], #pt button.on')?.textContent || [...document.querySelectorAll('#pt button')].find(x=>x.getAttribute('aria-selected')==='true'||x.classList.contains('on'))?.textContent"),'| card table shown:','Card' in B.inner_text('#pp'))
    A.bring_to_front(); A.evaluate("__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk==='C2'))"); A.wait_for_timeout(1200); A.click('#pt button[data-t=dwg]'); A.wait_for_timeout(300); print('6 piece with no drawing has no QR button:',A.locator('#dqr').count()==0)
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs or not ok2 or len(r3)!=3 or r2[0][1]!='bottom left' else 0)
