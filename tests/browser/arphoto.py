# Card photo route: draws a made-up photo of a piece with the printed cards on it from a known camera position,
# gives it to the app as a photo, and compares where the app says the camera was with where it really was.
import os,sys,json,math
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
RENDER="""async ([eye,look,W,H,fov,shift])=>{const k=__k,T=k.T,d=k.P.d,S=new T.Scene();S.background=new T.Color(0x77797c);S.add(new T.HemisphereLight(0xffffff,0x555555,2.4));const dl=new T.DirectionalLight(0xffffff,1.2);dl.position.set(1,3,2);S.add(dl);
for(const q of d.ps){const me=new T.Mesh(q.g3,new T.MeshStandardMaterial({color:q.main?0x6d5a4c:0x8a6a50,side:2,flatShading:true}));me.scale.setScalar(1000);S.add(me)}
const fl=new T.Mesh(new T.PlaneGeometry(20000,20000),new T.MeshStandardMaterial({color:0x9a9c98}));fl.rotation.x=-Math.PI/2;fl.position.y=d.lo[1]-2;S.add(fl);
const need=new Set(k.tabData().pieces[0].need.map(c=>c.id));let n=0;
for(const c of d.cards){if(!need.has(c.id))continue;n++;const m=c.m,s=m+20,px=10,cv=document.createElement('canvas');cv.width=cv.height=s*px;const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,s*px,s*px);g.fillStyle='#000';g.fillRect(10*px,10*px,m*px,m*px);g.fillStyle='#fff';const cell=m/6*px,b=KAr.codes[c.id-1];for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(b>>(15-(i*4+j))&1)g.fillRect(10*px+(j+1)*cell,10*px+(i+1)*cell,cell,cell);g.fillStyle='#d2210f';g.beginPath();g.moveTo(0,0);g.lineTo(7*px,0);g.lineTo(0,7*px);g.fill();
const P=(a,b2)=>[0,1,2].map(i=>c.o[i]+c.X[i]*(a+shift)+c.Y[i]*b2+c.n[i]*0.6),geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([...P(0,0),...P(0,s),...P(s,s),...P(s,0)],3));geo.setAttribute('uv',new T.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));geo.setIndex([0,1,2,0,2,3]);const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=8;S.add(new T.Mesh(geo,new T.MeshBasicMaterial({map:tx,side:2})))}
const cam=new T.PerspectiveCamera(fov,W/H,50,60000);cam.position.set(...eye);cam.up.set(0,1,0);cam.lookAt(...look);const cvs=document.createElement('canvas');cvs.width=W;cvs.height=H;const R=new T.WebGLRenderer({canvas:cvs,antialias:true,preserveDrawingBuffer:true});R.setPixelRatio(1);R.setSize(W,H,false);R.render(S,cam);
const blob=await new Promise(r=>cvs.toBlob(r,'image/jpeg',.92));R.dispose();const f=new File([blob],'made-up photo.jpg',{type:'image/jpeg'}),dt=new DataTransfer();dt.items.add(f);const i=document.getElementById('pic');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));cam.updateMatrixWorld();const pts=[];for(const x of [0,d.L/2,d.L])for(const z of [d.lo[2],d.hi[2]]){const v=new T.Vector3(x,d.hi[1],z).project(cam);pts.push([x,d.hi[1],z,(v.x+1)/2,(1-v.y)/2])}window.__truth=pts;return n}"""
def run(A,mk,eye,look,shift=0):
    A.evaluate("m=>__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk===m))",mk); A.wait_for_timeout(1800); A.click('#pt button[data-t=over]'); A.wait_for_timeout(500)
    n=A.evaluate(RENDER,[eye,look,4000,3000,55,shift]); A.wait_for_timeout(4500)
    r=A.evaluate("(()=>{const o=__k.OV,p=o&&o.pose;return {seen:(o&&o.seen||[]).map(s=>s.id),eye:p&&p.eye?Array.from(p.eye):null,off:p?window.__truth.map(([x,y,z,u,v])=>{const a=p.px([x,y,z]);return [x,Math.hypot(a[0]-u*p.W,a[1]-v*p.H)*p.mm([x,y,z])]}):null,msg:document.getElementById('omsg').textContent}})()")
    return n,r
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':1200,'height':900}); A=c.new_page()
    A.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); A.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
    A.goto(U); A.wait_for_timeout(2000); A.set_input_files('#ifc',T+'/AR test pieces.ifc'); A.wait_for_timeout(9000)
    k=0; worst=0; dimok=False
    for mk,L,views in [('T1',1500,[([1100,1500,1300],[750,100,0]),([300,1300,-1200],[750,100,0]),([750,2100,500],[750,100,0])]),('T2',3000,[([1900,1900,2100],[1500,80,0]),([1200,2300,-1500],[1500,80,0])])]:
        for eye,look in views:
            k+=1; n,r=run(A,mk,eye,look)
            if r['off']:
                ends=max(o for x,o in r['off'] if x in (0,L)); mid=max(o for x,o in r['off'] if x not in (0,L)); worst=max(worst,ends,mid)
                print(f"{k} {mk} {L} long, camera {math.dist(eye,look)/1000:.1f} m away: cards drawn {n}, read {sorted(r['seen'])}, model sits within {ends:.1f} mm at the ends and {mid:.1f} mm at the middle")
            else: worst=999; print(f"{k} {mk}: cards drawn {n}, read {sorted(r['seen'])}, NOT locked | {r['msg'][:120]}")
            if k==1:
                A.wait_for_timeout(500); A.screenshot(path=T+'/arphoto.png')
                d=A.evaluate("(()=>{const o=__k.OV,p=o.pose,D=o.dims||[],a=D.find(x=>x.t==='0 end A'),w=p.px([0,__k.P.d.hi[1]+90,0]);return {n:D.length,t:D.map(x=>x.t).join(' | '),off:a?Math.hypot(a.x-w[0]-.5,a.y-w[1]-.5):-1}})()")
                A.click('#odim'); A.wait_for_timeout(200); off=A.evaluate("(__k.OV.dims||[]).length"); A.click('#odim'); A.wait_for_timeout(200); on=A.evaluate("(__k.OV.dims||[]).length")
                dimok = d['n']>=2 and 0<=d['off']<2 and off==0 and on==d['n'] and str(L) .replace('1500','1,500') in d['t']
                print(f"   sizes on the picture: {d['t']} | end A label {d['off']:.1f} px from where end A is | Sizes button off then on: {off}, {on}")
            A.click('#ox'); A.wait_for_timeout(300); A.click('#back'); A.wait_for_timeout(500)
    k+=1; n,r=run(A,'T1',[1100,1500,1300],[750,100,0],shift=25)
    sh=max(o for x,o in r['off']) if r['off'] else None
    print(f"{k} cards set 25 mm back from the ends with no gap entered: model sits", (f"{sh:.1f} mm out, so a card in the wrong place does show" if sh else 'not locked'))
    print('worst with cards in the right place: %.1f mm'%worst)
    b.close()
print('ERRORS',errs)
sys.exit(1 if errs or not dimok or worst>5 or worst==0 or not sh or not 15<sh<35 else 0)
