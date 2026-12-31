# AR and VR routes. Needs IWER (a headset emulator) at $IWER and, for the USDZ size check, python usd-core.
import os,sys,json
T=os.environ.get('KT','/tmp/kings-test'); IW=os.environ.get('IWER','')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
XR=(open(IW).read()+";(()=>{const d=new IWER.XRDevice(IWER.metaQuest3);d.installRuntime({forceInstall:true});window.__xrdev=d})();") if IW and os.path.exists(IW) else None
def page(b,tag,xr=False):
    c=b.new_context(accept_downloads=True,viewport={'width':1100,'height':1000})
    if xr and XR: c.add_init_script(XR)
    q=c.new_page()
    q.on('console',lambda m: errs.append(tag+': '+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); q.on('pageerror',lambda e: errs.append(tag+' PAGEERR '+str(e)))
    return c,q
flat=lambda t: t.replace('\n',' | ').replace('\t',' ')
def usd(path):
    try:
        from pxr import Usd,UsdGeom
    except Exception: return 'usd-core not installed, size not checked'
    st=Usd.Stage.Open(path); mpu=UsdGeom.GetStageMetersPerUnit(st); ms=[p for p in st.Traverse() if p.GetTypeName()=='Mesh']; steel=[p for p in ms if p.GetName().startswith('steel')]; labs=[p for p in ms if p.GetName().startswith('label')]
    bc=UsdGeom.BBoxCache(Usd.TimeCode.Default(),['default','render']); lo=[1e9]*3; hi=[-1e9]*3
    for p in steel:
        r=bc.ComputeWorldBound(p).ComputeAlignedRange()
        for i in range(3): lo[i]=min(lo[i],r.GetMin()[i]); hi[i]=max(hi[i],r.GetMax()[i])
    tex=[x for x in st.Traverse() if x.GetTypeName()=='Shader' and x.GetAttribute('inputs:file')]; ok=sum(1 for x in tex if x.GetAttribute('inputs:file').Get() and x.GetAttribute('inputs:file').Get().resolvedPath)
    global LOW; LOW=lo[1]*mpu
    return 'opens, %d steel meshes, steel size in metres %s, %d size signs (two faces each), %d of %d sign pictures found in the file'%(len([p for p in ms if p.GetName().startswith('steel')]),' x '.join('%.3f'%((hi[i]-lo[i])*mpu) for i in sorted(range(3),key=lambda i:lo[i]-hi[i])),len(labs)//2,ok,len(tex))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); ca,A=page(b,'A'); A.goto(U); A.wait_for_timeout(2000)
    A.set_input_files('#ifc',T+'/Test portal frame.ifc'); A.wait_for_timeout(9000); jid=A.evaluate("__k.J.id")
    # --- piece: cards, photo, live camera, files
    A.evaluate("__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk==='C1'))"); A.wait_for_timeout(2000); A.click('#pt button[data-t=over]'); A.wait_for_timeout(600)
    print('1 cards for C1:',flat(A.inner_text('#pp')).split('Gap between')[0][-110:])
    with A.expect_download() as dl: A.click('#tab2')
    dl.value.save_as(T+'/C1 live.json'); j=json.load(open(T+'/C1 live.json')); pc=j['pieces'][0]; print('2 piece file:',j['kind'],'| piece',pc['mk'],pc['L'],'mm | cards',len(pc['cards']),'| parts',len(pc['parts']))
    u=A.evaluate("(()=>{const a=__k.arFile(false,null);return a?Array.from(a.u):null})()"); open(T+'/C1.usdz','wb').write(bytes(u)); print('3 walk-round file for the piece:',len(u),'bytes |',usd(T+'/C1.usdz'))
    r=[]
    for i in range(4):
        nm=A.evaluate("i=>__k.roll(i)",i); u2=A.evaluate("(()=>{const a=__k.arFile(false,null);return Array.from(a.u)})()"); open(T+'/C1r%d.usdz'%i,'wb').write(bytes(u2)); usd(T+'/C1r%d.usdz'%i); r.append('%s: lowest steel %.3f m'%(nm,LOW))
    A.evaluate('__k.roll(0)'); print('3b each way up sits on the floor:',' | '.join(r))
    A.click('#liv'); A.wait_for_timeout(2500); print('4 live camera:', 'overlay open' if A.evaluate("!document.getElementById('ov').hidden") else 'not open','| video running:',A.evaluate("document.getElementById('vid').videoWidth>0"),'|',flat(A.inner_text('#omsg'))[:90])
    A.click('#ox'); A.wait_for_timeout(500); print('5 closed, camera released:',A.evaluate("document.getElementById('ov').hidden && !(document.getElementById('vid').srcObject&&document.getElementById('vid').srcObject.active)"))
    A.screenshot(path=T+'/shot.png'); A.set_input_files('#pic',T+'/shot.png'); A.wait_for_timeout(2500); print('6 photo with no cards in it:',flat(A.inner_text('#omsg'))[:110]); A.click('#ox'); A.wait_for_timeout(300)
    A.click('#tab1'); A.wait_for_timeout(3500); print('7 handed to live AR page:',A.url.split('/')[-1][:40],'|',flat(A.inner_text('#pieces'))[:60],'|',A.inner_text('#can'),'| start button off:',A.is_disabled('#go'))
    print('8 back link returns to the piece:',A.get_attribute('#bk','href')[:14], 'j=' in A.get_attribute('#bk','href'))
    # --- site
    A.goto(U); A.wait_for_timeout(2500); A.click('[data-j]'); A.wait_for_timeout(5000); A.click('#jt button[data-t=site]'); A.wait_for_timeout(2500)
    u=A.evaluate("(()=>{const a=__k.arFile(false,null);return a?Array.from(a.u):null})()"); open(T+'/site.usdz','wb').write(bytes(u)); print('9 walk-round file for the frame:',len(u),'bytes |',usd(T+'/site.usdz'))
    A.set_input_files('#pic',T+'/shot.png'); A.wait_for_timeout(2500); print('10 site photo:',flat(A.inner_text('#omsg'))[:100]); A.click('#ox'); A.wait_for_timeout(300)
    # --- headset file
    A.click('#back'); A.wait_for_timeout(600); A.click('#jt button[data-t=board]'); A.wait_for_timeout(400)
    with A.expect_download() as dl: A.click('#vrf')
    dl.value.save_as(T+'/site/vrtest.html'); print('11 headset file:',dl.value.suggested_filename,os.path.getsize(T+'/site/vrtest.html'),'bytes')
    cv,V=page(b,'VR',xr=True); V.goto(U+'vrtest.html'); V.wait_for_timeout(6000)
    print('12 headset file opens:',V.inner_text('#name'),'|',V.inner_text('#count'),'|',V.inner_text('#xr')[:80],'| Enter VR off:',V.is_disabled('#bVR'))
    if XR:
        V.click('#bVR'); V.wait_for_timeout(3000); print('13 VR session on an emulated headset:',V.evaluate("(()=>{const c=document.querySelector('canvas');const s=window.__xrdev&&__xrdev.activeSession;return (s?'running':'not running')+', '+ (s?s.mode||'':'')})()"))
        V.evaluate("__xrdev.position.set(0.5,1.6,1.2)"); V.wait_for_timeout(1500); print('14 still running after moving the headset:',V.evaluate("!!(__xrdev.activeSession)")); V.evaluate("__xrdev.activeSession&&__xrdev.activeSession.end()"); V.wait_for_timeout(1000); print('15 session ended cleanly:',V.evaluate("!__xrdev.activeSession"))
        cl,L=page(b,'LIVE',xr=True); L.goto(U); L.wait_for_timeout(2500); L.goto(U+'live.html?demo=1'); L.wait_for_timeout(3500)
        print('16 live AR page on an emulated AR device:',L.inner_text('#can'),'| piece:',flat(L.inner_text('#pieces'))[:50],'| start off:',L.is_disabled('#go'))
        L.click('#go'); L.wait_for_timeout(5000); print('17 live AR session:',L.evaluate("(window.__xrdev.activeSession?'running':'not running')"),'|',flat(L.inner_text('#msg'))[:120])
        L.evaluate("__xrdev.activeSession&&__xrdev.activeSession.end()"); L.wait_for_timeout(800)
    else: print('13-17 skipped: no headset emulator given in $IWER')
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs else 0)
