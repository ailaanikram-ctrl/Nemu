const test=require('node:test'),assert=require('node:assert/strict'),E=require('../engine.js');
const now=new Date(2026,11,5,10,0,0); // Sat 5 Dec 2026 10:00
const I=t=>E.interpret(t,{now}),first=t=>I(t).items[0],hm=ms=>{const d=new Date(ms);return d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')};
test('simple task with date and time',()=>{const t=first('Call the dentist tomorrow at 9 AM.');assert.equal(t.t,'Call the dentist');assert.equal(new Date(t.d).getDate(),6);assert.equal(hm(t.d),'9:00');assert.ok(t.tm)});
test('local time, not UTC',()=>{const t=first('Pay bill tomorrow at 9 AM');assert.equal(new Date(t.d).getHours(),9)});
test('no invented date',()=>{const t=first('Review proposal');assert.equal(t.d,null);assert.equal(t.tm,false)});
test('Malay: one task, three steps, split offered',()=>{const r=I('Esok jam 9 pagi semak stok, kira baki dan hantar laporan.');assert.equal(r.items[0].subs.length,3);assert.equal(r.split.length,3);assert.equal(hm(r.items[0].d),'9:00');assert.match(r.items[0].t,/dan hantar laporan/)});
test('Malay 6 petang',()=>{const t=first('Tolong hantar laporan jualan sebelum pukul 6 petang esok');assert.equal(hm(t.d),'18:00');assert.equal(t.t,'Hantar laporan jualan')});
test('shopping list stays one task',()=>{const r=I('buy milk, eggs and bread');assert.equal(r.items[0].t,'Buy milk, eggs and bread');assert.equal(r.split,null)});
test('repeat with several times is ONE task',()=>{const r=I('Submit the sales update every day at 2 PM, 6 PM and 10 PM.');assert.equal(r.items.length,1);assert.equal(r.split,null);assert.deepEqual(r.items[0].rec.times,['14:00','18:00','22:00'])});
test('monthly day of month',()=>{const t=first('Bayar bil setiap bulan pada 25 haribulan.');assert.equal(t.rec.u,'month');assert.equal(t.rec.dom,25);assert.equal(new Date(t.d).getDate(),25)});
test('weekday list repeat',()=>{const t=first('every Monday and Thursday at 7am gym');assert.deepEqual(t.rec.wd,[1,4]);assert.equal(t.t,'Gym')});
test('priority',()=>{assert.equal(first('Review safety checklist urgently').pri,'high');assert.equal(first('when free, organize files').pri,'low')});
test('link kept, not in title',()=>{const t=first('https://example.com/form fill this by Friday');assert.equal(t.l,'https://example.com/form');assert.ok(!/http/.test(t.t))});
test('event with range and place',()=>{const t=first('Meeting with Ali next Monday 2pm to 3:30pm at Menara KL');assert.equal(t.kind,'event');assert.equal(hm(t.e),'15:30');assert.equal(t.loc,'Menara KL');assert.equal(t.t,'Meeting with Ali at Menara KL')});
test('countdown',()=>{const t=first('Countdown to Hari Raya on 10 March 2027');assert.equal(t.kind,'countdown');assert.equal(t.t,'Hari Raya');assert.equal(new Date(t.at).getMonth(),2)});
test('bullets become a split',()=>{const r=I('- Pay bill tomorrow at 9 AM\n- Call client Friday at 3 PM');assert.equal(r.split.length,2);assert.equal(new Date(r.split[1].d).getDay(),5)});
test('work instruction: one task, checklist, fallback (the old DSR bug)',()=>{const r=I('Effective today, all stores are required to complete the daily sales data entry every night during closing.\nIf there are issues, ensure all sales data is updated in the DSR file.\nConfirm timely submission and avoid any delays.');assert.equal(r.items.length,1);const t=r.items[0];assert.equal(t.t,'Complete the daily sales data entry during closing');assert.equal(t.rec.u,'day');assert.equal(t.fb.length,1);assert.equal(t.subs.length,1);assert.equal(t.pri,'high')});
test('wake word and filler removed',()=>{assert.equal(first('hi nemu, remind me to send the proposal to Aisha by Friday 3pm').t,'Send the proposal to Aisha')});
test('in 2 hours',()=>{assert.equal(hm(first('in 2 hours call mom').d),'12:00')});
test('past time rolls to tomorrow with a note',()=>{const t=first('meet Sam jam 9');assert.equal(new Date(t.d).getDate(),6);assert.ok(t.notes.length)});
test('nextDue: multi-time day, weekly, monthly clamp',()=>{
  let t={d:new Date(2026,11,5,14).getTime(),tm:true,rec:{u:'day',n:1,times:['14:00','18:00','22:00']}};assert.equal(hm(E.nextDue(t,new Date(2026,11,5,14,1))),'18:00');
  t={d:new Date(2026,0,31).getTime(),tm:false,rec:{u:'month',n:1,dom:31}};assert.equal(new Date(E.nextDue(t,new Date(2026,0,31))).getDate(),28);
  t={d:new Date(2026,11,4,7).getTime(),tm:true,rec:{u:'week',n:1,wd:[1,4]}};assert.equal(new Date(E.nextDue(t,new Date(2026,11,4,8))).getDay(),1)});
test('assistant router',()=>{assert.equal(E.route("What's next?").type,'query');assert.equal(E.route('done call mum').verb,'done');assert.equal(E.route('who is the prime minister').type,'refuse');assert.equal(E.route('write me a poem about rain').type,'refuse');assert.equal(E.route('write report tomorrow 5pm').type,'add');assert.equal(E.route('hi').type,'help')});
test('AI output is validated',()=>{assert.equal(E.validateAI({task:123},{}),null);const v=E.validateAI({task:'<b>X</b>',due:'nonsense',taskLink:'javascript:alert(1)',priority:'evil'},{t:'a',l:null});assert.equal(v.t,'X');assert.equal(v.l,null);assert.notEqual(v.pri,'evil')});

test('real-world: dangling preposition, shorthand, part of day',()=>{
  assert.equal(first('Boss minta hantar slide sebelum Jumaat, jangan lupa tambah nombor jualan').t,'Boss minta hantar slide, jangan lupa tambah nombor jualan');
  const t=first('pls remind me 2 call bank on mon morning');assert.equal(t.t,'Call bank');assert.equal(new Date(t.d).getDay(),1);assert.equal(t.tm,false)});
test('real-world: Malay school days = weekdays, location with number',()=>{
  const t=first('ambil anak sekolah pukul 1.30 petang setiap hari persekolahan');assert.equal(t.t,'Ambil anak sekolah');assert.deepEqual(t.rec.wd,[1,2,3,4,5]);assert.equal(new Date(t.d).getDay(),1);assert.equal(hm(t.d),'13:30');
  assert.equal(first('Mesyuarat dgn Encik Razak Selasa depan jam 10 pagi di Bilik Mesyuarat 2').loc,'Bilik Mesyuarat 2')});
test('real-world: booking a flight is a task, not an event',()=>{assert.equal(first('Book flight KL-Penang 20/12 and hotel').kind,'task');assert.equal(first('Flight to Penang 20/12 at 8am').kind,'event')});
test('real-world: bare date or time asks for a subject',()=>{assert.equal(I('tomorrow').ok,false);assert.equal(E.route('5pm').type,'needs-title')});
test('real-world: relative offsets and weekday repeat start',()=>{assert.equal(new Date(first('dentist 2 weeks from now').d).getDate(),19);const t=first('wake up 6am every weekday');assert.equal(new Date(t.d).getDay(),1);assert.equal(t.t,'Wake up')});
test('real-world: "Reminder:" prefix and month-day rent',()=>{assert.equal(first('Reminder: team lunch 12.30 pm friday').t,'Team lunch');const t=first('bayar sewa rumah RM1200 pada 1hb setiap bulan');assert.equal(t.rec.dom,1)});
