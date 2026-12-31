# Live camera with no card in view: a made-up video walks in from a view of both cards to a close view of the middle of the
# piece, along it and back. Every frame goes through the same code as the phone camera, and where the app puts the model
# is compared with where the steel really is in that frame.
import os,sys,json,math
T=os.environ.get('KT','/tmp/kings-test')
from playwright.sync_api import sync_playwright
U='http://localhost:8766/'; errs=[]
SCENE="""([W,H,fov,one])=>{const k=__k,T=k.T,d=k.P.d,S=new T.Scene();S.background=new T.Color(0x77797c);
const sh=(base,cell)=>new T.ShaderMaterial({side:2,vertexShader:'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'varying vec3 wp;float h(vec3 c){return fract(sin(dot(c,vec3(12.9898,78.233,37.719)))*43758.5453);}void main(){vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));float l=.4+.6*abs(dot(n,normalize(vec3(.35,.8,.5))));float t=.72+.3*h(floor(wp/'+cell+'))+.22*h(floor(wp/'+(cell*5.3).toFixed(1)+'))+.1*h(floor(wp/1.7));gl_FragColor=vec4(vec3('+base+')*l*t,1.);}'});
for(const q of d.ps){const me=new T.Mesh(q.g3,sh(q.main?'.47,.40,.34':'.55,.44,.35','7.'));me.scale.setScalar(1000);S.add(me)}
const fl=new T.Mesh(new T.PlaneGeometry(20000,20000),sh('.6,.61,.6','23.'));fl.rotation.x=-Math.PI/2;fl.position.y=d.lo[1]-2;S.add(fl);
const need=new Set(k.tabData().pieces[0].need.map(c=>c.id));let n=0;
for(const c of d.cards){if(!need.has(c.id)||one&&c.end!==d.cards[0].end)continue;n++;const m=c.m,s=m+20,px=10,cv=document.createElement('canvas');cv.width=cv.height=s*px;const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,s*px,s*px);g.fillStyle='#000';g.fillRect(10*px,10*px,m*px,m*px);g.fillStyle='#fff';const cell=m/6*px,b=KAr.codes[c.id-1];for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(b>>(15-(i*4+j))&1)g.fillRect(10*px+(j+1)*cell,10*px+(i+1)*cell,cell,cell);g.fillStyle='#d2210f';g.beginPath();g.moveTo(0,0);g.lineTo(7*px,0);g.lineTo(0,7*px);g.fill();
const P=(a,b2)=>[0,1,2].map(i=>c.o[i]+c.X[i]*a+c.Y[i]*b2+c.n[i]*0.6),geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([...P(0,0),...P(0,s),...P(s,s),...P(s,0)],3));geo.setAttribute('uv',new T.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));geo.setIndex([0,1,2,0,2,3]);const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=8;S.add(new T.Mesh(geo,new T.MeshBasicMaterial({map:tx,side:2})))}
const cam=new T.PerspectiveCamera(fov,W/H,50,60000),cvs=document.createElement('canvas');cvs.width=W;cvs.height=H;const R=new T.WebGLRenderer({canvas:cvs,antialias:true,preserveDrawingBuffer:true});R.setPixelRatio(1);R.setSize(W,H,false);
window.__lv={S,cam,R,cvs,W,H,d};__k.liveOpen();return n}"""
STEP="""([eye,look])=>{const {S,cam,R,cvs,W,H,d}=window.__lv,T=__k.T;cam.position.set(...eye);cam.up.set(0,1,0);cam.lookAt(...look);cam.updateMatrixWorld();R.render(S,cam);const t0=performance.now();__k.liveFeed(cvs,W,H);const ms=performance.now()-t0,p=__k.OV.pose;let worst=-1,n=0;
if(p)for(let x=0;x<=d.L;x+=250)for(const z of [d.lo[2],d.hi[2]]){const v=new T.Vector3(x,d.hi[1],z).project(cam);if(Math.abs(v.x)>.95||Math.abs(v.y)>.95)continue;const a=p.px([x,d.hi[1],z]),k=__k.OV&&document.getElementById('oc').width/W;n++;worst=Math.max(worst,Math.hypot(a[0]-(v.x+1)/2*W*k,a[1]-(1-v.y)/2*H*k)*p.mm([x,d.hi[1],z]))}
return {by:p?(p.by||'cards'):null,held:!!(p&&p.held),worst,n,ms:__k.OV.tms||0,loose:!!(p&&p.loose),why:KAr.why||'',marks:p&&p.marks||0,cards:(__k.OV.seen||[]).length,msg:document.getElementById('omsg').textContent}}"""
def lerp(a,b,t): return [a[i]+(b[i]-a[i])*t for i in range(3)]
def path(L):
    m=L/2; far=[m,1900,2600]; near=[m,950,1150]; fr=[]
    for i in range(14): fr.append(([far[0]+i*3,far[1],far[2]],[m,80,0]))
    for i in range(1,56): fr.append((lerp(far,near,i/55),[m,80,0]))
    for i in range(1,61): x=m+L*.27*math.sin(i/60*math.pi); fr.append(([x,950+25*math.sin(i/7),1150],[x,80,0]))
    for i in range(1,61): x=m-L*.27*math.sin(i/60*math.pi); fr.append(([x,950,1150+30*math.sin(i/9)],[x,80,0]))
    for i in range(1,41): fr.append((lerp(near,far,i/40),[m,80,0]))
    return fr
def walk(A,mk,L,one=False):
    A.evaluate("m=>__k.openPiece(__k.J.job.pieces.findIndex(p=>p.mk===m))",mk); A.wait_for_timeout(1800); A.click('#pt button[data-t=over]'); A.wait_for_timeout(500)
    n=A.evaluate(SCENE,[1280,720,40,one]); A.wait_for_timeout(600); out=[]
    for eye,look in path(L): out.append(A.evaluate(STEP,[eye,look]))
    return n,out
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); c=b.new_context(viewport={'width':1200,'height':900}); A=c.new_page()
    A.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None); A.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
    A.goto(U); A.wait_for_timeout(2000); A.set_input_files('#ifc',T+'/AR test pieces.ifc'); A.wait_for_timeout(9000)
    ok=True; k=0
    for mk,L,one in [('T2',3000,False),('T2',3000,True),('T1',1500,False)]:
        if k: A.click('#ox'); A.wait_for_timeout(300); A.click('#back'); A.wait_for_timeout(500)
        k+=1; n,o=walk(A,mk,L,one)
        tr=[x for x in o if x['by']=='track']; cd=[x for x in o if x['by']=='cards']; none=[x for x in o if not x['by']]; free=[x for x in tr if not x['cards']]
        wt=max((x['worst'] for x in tr if x['n']),default=-1); wc=max((x['worst'] for x in cd if x['n']),default=-1); ms=sorted(x['ms'] for x in tr) or [0]
        run=0; best=0
        for x in o:
            run = run+1 if x['by']=='track' and not x['cards'] else 0; best=max(best,run)
        print(f"{k} {mk} {L} long, {n} card{'s' if n>1 else ''} on it, {len(o)} frames: fixed by cards alone {len(cd)}, following the steel {len(tr)} ({len(free)} of them with no card in view, longest stretch {best}), nothing shown {len(none)}")
        print(f"   worst the model sat off the steel while following: {wt:.1f} mm (cards alone: {wc:.1f} mm) | time per frame typical {ms[len(ms)//2]:.0f} ms, slowest {ms[-1]:.0f} ms | loose frames {sum(1 for x in tr if x['loose'])}")
        print('   worst by block of 20 frames:',' '.join(f"{max((x['worst'] for x in o[i:i+20] if x['by']),default=-1):.0f}" for i in range(0,len(o),20)))
        ok = ok and (L<3000 or len(free)>=100) and len(none)<=6 and 0<=wt<8
    A.screenshot(path=T+'/live.png'); b.close()
print('ERRORS',errs)
sys.exit(1 if errs or not ok else 0)
