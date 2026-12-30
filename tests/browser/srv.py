import re,json,http.server,socketserver,urllib.parse,os,uuid,sys
ROOT=sys.argv[1]; OWNER='owner@test.co'
users={}; docs={}; files={}; events=[]
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def log_message(s,*a): pass
    def out(s,code,obj=None,raw=None,ct='application/json'):
        b=raw if raw is not None else json.dumps(obj).encode(); s.send_response(code); s.send_header('content-type',ct); s.send_header('content-length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_POST(s):
        u=urllib.parse.urlparse(s.path); name=u.path[len('/fake/'):]; qs=urllib.parse.parse_qs(u.query)
        body=s.rfile.read(int(s.headers.get('content-length',0))); me=next((x for x in users.values() if x['user_id']==s.headers.get('x-user')),None)
        ok=lambda d=None: s.out(200,{'data':d}); no=lambda m='denied': s.out(403,{'error':m})
        appr=bool(me and me['approved']); wr=bool(appr and me['can_write']); cm=bool(appr and (me.get('commercial') or me['is_owner'])); hid=lambda p: (not cm) and bool(re.match(r'(jobs/[^/]+/(tender|time|jc)/|planner/)',p))
        if name=='fup':
            if not wr: return no()
            files[qs['id'][0]]=(body,qs.get('t',[''])[0]); return ok()
        j=json.loads(body or b'{}')
        if name=='otp':
            e=j['email'].lower()
            if e not in users: b=e==OWNER; users[e]=dict(user_id=str(uuid.uuid4()),email=e,name='',approved=b,can_write=b,is_owner=b,commercial=b,created_at=len(users))
            return ok()
        if name=='verify':
            x=users.get(j['email'].lower())
            return ok({'id':x['user_id'],'email':x['email']}) if x and j['token']=='123456' else no('bad code')
        if name=='setpass':
            if not me: return no()
            me['pw']=j['password']; return ok()
        if name=='pass':
            x=users.get(j['email'].lower())
            return ok({'id':x['user_id'],'email':x['email']}) if x and x.get('pw') and x['pw']==j['password'] else no('Invalid login credentials')
        if name=='events': return ok({'n':len(events),'ev':[p for p in events[j['since']:] if not hid(p)] if j['since']>=0 and appr else []})
        if name=='rpc':
            if me: me['name']=j['args']['n']
            return ok()
        if name=='flist':
            if not appr: return no()
            k=sorted(files); return ok([{'name':n} for n in k[j.get('offset',0):j.get('offset',0)+j.get('limit',100)]])
        if name=='frm':
            if not wr: return no()
            for i in j['ids']: files.pop(i,None)
            return ok()
        if name=='fdown':
            if not appr or j['id'] not in files: return no()
            return s.out(200,raw=files[j['id']][0],ct=files[j['id']][1] or 'application/octet-stream')
        if name=='q':
            t=j['table']
            if t=='members':
                if j['op']=='select':
                    rows=[x for x in users.values() if me and (x is me or appr)]
                    rows=[x for x in rows if all(x.get(k)==v for k,v in j['eq'].items())]
                    return ok((rows[0] if rows else None) if j.get('single') else rows)
                if j['op']=='update':
                    if not (appr and me['is_owner']): return no()
                    for x in users.values():
                        if x['user_id']==j['eq'].get('user_id') and not x['is_owner']: x.update(j['row'])
                    return ok()
            if t=='docs':
                if j['op']=='select':
                    if not appr: return no()
                    rows=[dict(path=p,**docs[p]) for p in sorted(docs) if all(p==v for k,v in j['eq'].items()) and not hid(p)]
                    if j.get('single'): return ok(rows[0] if rows else None)
                    a,z=j['range'] or [0,10**9]; return ok(rows[a:z+1])
                if j['op']=='upsert':
                    if not wr or hid(j['row']['path']): return no()
                    r=j['row']; docs[r['path']]=dict(data=r['data'],deleted=r['deleted']); events.append(r['path']); return ok()
        no('unknown')
socketserver.ThreadingTCPServer.allow_reuse_address=True
socketserver.ThreadingTCPServer(('',8766),H).serve_forever()
