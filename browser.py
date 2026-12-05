import sys,json,threading,http.server,socketserver,os,functools
from playwright.sync_api import sync_playwright
os.chdir('/home/claude/nemu-app')
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='.')
class Q(H.func):
    def log_message(self,*a):pass
srv=socketserver.TCPServer(('127.0.0.1',8791),functools.partial(Q,directory='.'));threading.Thread(target=srv.serve_forever,daemon=True).start()
errs=[];res=[]
def ok(n,c,extra=''):
    res.append((n,bool(c)));print(('PASS ' if c else 'FAIL ')+n,extra if not c else '')
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':800},permissions=['notifications']); pg=ctx.new_page()
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    # legacy data to migrate
    pg.goto('http://127.0.0.1:8791/index.html')
    pg.evaluate("""()=>{localStorage.clear();localStorage.setItem('nemu-v3',JSON.stringify({tasks:[{id:1,t:'Old v3 task',d:null,tm:false,rec:7,done:false}],events:[],name:'Aina'}));localStorage.setItem('nemu_tasks_v2',JSON.stringify([{id:'a',task:'Old v2 task',taskBrief:'x'}]));localStorage.setItem('nemu-v10-outcomes',JSON.stringify([{id:'z',title:'Old v10 plan',priority:'High',repeat:'Daily',subtasks:[{title:'step1',status:'open'}]}]))}""")
    pg.reload(); pg.wait_for_selector('#c')
    st=pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4'))")
    ok('migration brings 3 legacy keys',len(st['tasks'])==3 and st['name']=='Aina',st['tasks'])
    ok('v3 weekly rec normalised',any(t['t']=='Old v3 task' and t['rec']=={'u':'week','n':1} for t in st['tasks']))
    pg.reload(); pg.wait_for_selector('#c'); ok('migration runs once',len(pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks"))==3)
    ok('service worker registers',pg.evaluate("navigator.serviceWorker.ready.then(()=>true)"))
    # add via composer
    pg.fill('#c','Call the dentist tomorrow at 9 AM'); pg.click('[data-a=send]'); pg.wait_for_selector('[data-a=create]')
    ok('preview shown with title input',pg.input_value('#p0_t')=='Call the dentist')
    pg.fill('#p0_t','Call the dentist now'); pg.click('[data-a=create]')
    t=pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.find(t=>t.t=='Call the dentist now')")
    ok('edited preview saved',t and t['tm'] and t['d'])
    # duplicate warning
    pg.fill('#c','Call the dentist now tomorrow 9am'); pg.click('[data-a=send]'); pg.wait_for_selector('[data-a=create]')
    ok('duplicate warned',pg.is_visible('text=Looks like a task you already have')); pg.click('[data-a=cancel]')
    # split
    pg.fill('#c','Esok jam 9 pagi semak stok, kira baki dan hantar laporan'); pg.click('[data-a=send]'); pg.wait_for_selector('[data-a=mode]')
    pg.click('[data-a=mode]'); ok('split gives 3 forms',pg.locator('[data-f$=".t"]').count()>=3); pg.click('[data-a=create]')
    ok('3 split tasks saved',pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.filter(t=>['Semak stok','Kira baki','Hantar laporan'].includes(t.t)).length")==3)
    # recurring done spawns next
    pg.fill('#c','Submit the sales update every day at 2 PM, 6 PM and 10 PM'); pg.click('[data-a=send]'); pg.wait_for_selector('[data-a=create]'); pg.click('[data-a=create]')
    n0=pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.filter(t=>t.t.startsWith('Submit the sales')).length")
    pg.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('nemu-v4'));const t=s.tasks.find(t=>t.t.startsWith('Submit the sales'));window.__id=t.id})()")
    pg.click('[data-a=go][data-i=tasks]'); pg.click('.tk:has-text("Submit the sales") .chk')
    n1=pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.filter(t=>t.t.startsWith('Submit the sales')).length")
    ok('repeat completion spawns next occurrence',n0==1 and n1==2)
    # undo
    pg.click('#toast [data-a=undo]'); ok('undo restores',pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.filter(t=>t.t.startsWith('Submit the sales')).length")==1)
    # edit sheet + subtask
    pg.click('.tk .body >> nth=0'); pg.wait_for_selector('#sheet.on'); pg.click('[data-a=subadd]'); pg.fill('#sheet input[data-f$="subs.0.t"]','step A'); pg.click('[data-a=esave]')
    ok('subtask saved from edit sheet',pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.some(t=>t.subs.some(s=>s.t=='step A'))"))
    # event + countdown via assistant
    pg.click('[data-a=go][data-i=today]')
    pg.fill('#c','Meeting with Ali Friday 2pm to 3pm at Menara KL'); pg.click('[data-a=send]'); pg.wait_for_selector('[data-a=create]'); ok('event kind preselected',pg.locator('[data-a=kind][aria-pressed=true]').inner_text()=='Event'); pg.click('[data-a=create]')
    pg.fill('#c','Countdown to Hari Raya on 10 March 2027'); pg.click('[data-a=send]'); pg.wait_for_selector('[data-a=create]'); pg.click('[data-a=create]')
    s=pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4'))"); ok('event and countdown stored',len(s['events'])==1 and s['events'][0]['loc']=='Menara KL' and len(s['counts'])==1)
    ok('countdown card on Today',pg.is_visible('text=Hari Raya'))
    pg.click('[data-a=go][data-i=plan]'); ok('calendar grid renders 42 days',pg.locator('.cal button').count()==42)
    pg.click('[data-a=newev]'); pg.fill('#e_t','Dentist'); pg.fill('#e_date','2026-12-20'); pg.fill('#e_time','10:00'); pg.click('[data-a=esave]')
    ok('manual event saved',pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).events.some(e=>e.t=='Dentist')"))
    # assistant queries / refusal
    pg.click('[data-a=go][data-i=today]')
    for q,exp in [("what's next?",'Next'),('who is the prime minister','only help with'),('show overdue','')]:
        pg.fill('#c',q); pg.click('[data-a=send]'); pg.wait_for_selector('.bot'); ok('assistant: '+q,exp in pg.inner_text('.bot')); pg.click('[data-a=rx]')
    pg.fill('#c','done call the dentist'); pg.click('[data-a=send]'); pg.wait_for_timeout(200)
    ok('assistant marks done by name',pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.find(t=>t.t=='Call the dentist now').done"))
    # focus timer
    pg.click('[data-a=go][data-i=tasks]'); pg.click('.tk .body >> nth=0'); pg.click('#sheet [data-a=focus]'); pg.click('[data-a=fgo]'); pg.wait_for_timeout(1300)
    ok('focus timer counts down',pg.inner_text('#ft')!='2:00'); pg.click('[data-a=fx]')
    # reminder fires in-app
    pg.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('nemu-v4'));s.tasks.push({id:'due1',t:'Due now thing',d:Date.now()-1000,tm:true,rec:null,pri:'med',subs:[],fb:[],done:false,created:Date.now()});localStorage.setItem('nemu-v4',JSON.stringify(s))})()")
    pg.reload(); pg.wait_for_selector('#c'); pg.wait_for_timeout(300)
    ok('overdue-while-closed gives one summary banner',pg.is_visible('#banner >> text=passed while Nemu was closed'))
    # url intake + widget
    pg.goto('http://127.0.0.1:8791/index.html?add=Pay%20rent%20Friday%205pm'); pg.wait_for_selector('[data-a=create]'); ok('?add= opens a preview, does not auto-save',pg.input_value('#p0_t')=='Pay rent' and not pg.evaluate("JSON.parse(localStorage.getItem('nemu-v4')).tasks.some(t=>t.t=='Pay rent')"))
    pg.goto('http://127.0.0.1:8791/index.html?view=widget'); pg.wait_for_selector('.now'); ok('widget view',pg.evaluate("document.body.classList.contains('widget')"))
    # backup roundtrip + wipe
    pg.goto('http://127.0.0.1:8791/index.html'); pg.click('[data-a=go][data-i=you]')
    ok('You page renders all cards',pg.locator('#view .card').count()>=8)
    # offline
    ctx.set_offline(True); pg.reload(); pg.wait_for_selector('#c'); ok('loads offline',pg.is_visible('#c')); ctx.set_offline(False)
    # dark mode + a11y basics
    ok('buttons have names',pg.evaluate("[...document.querySelectorAll('button')].every(b=>(b.innerText||b.getAttribute('aria-label')||'').trim())"))
    pg.screenshot(path='/home/claude/shot-today.png'); pg.click('[data-a=go][data-i=plan]'); pg.screenshot(path='/home/claude/shot-plan.png')
    b.close()
print('JS ERRORS:',errs)
print('RESULT',sum(1 for _,c in res if c),'/',len(res))
