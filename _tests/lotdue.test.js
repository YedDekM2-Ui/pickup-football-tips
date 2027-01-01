// _tests/lotdue.test.js — ด่าน "หวยยังไม่ออก อย่าเพิ่งถาม"
'use strict';
const { loadGas } = require('./gasEnv');

/** โหลด LotDue พร้อมนาฬิกาปลอม และชีตปลอม (ส่ง hour = null คือ นาฬิกาพัง) */
test('Lao New Year pause silences Telegram even with a saved chart and prior backlog',()=>{
 const g=env(22),calls=[]
 g.stCharts_=()=>[{kind:'lao',date:'2027-01-01',time:'20:25'}]
 g.ST_TIME_OK_={'20:25':'lao'}
 g.askLaoLottery_=()=>calls.push('lao')
 for(const day of ['2027-01-01','2027-01-02','2027-01-03']){
   g.lotTodayISO_=()=>day
   g.lotAutoAsk_()
   eq(g.lotAskNextDue_('lao'),'')
 }
 eq(calls,[])
 eq(g.lotDueDraws_('lao','2027-01-04',3),['2027-01-04'])
 eq(g.lotDateToISO_(g.nextLaoDrawDate_(new Date(2027,0,1,9))),'2027-01-04')
})
test('Kaedao points to January 4 for Lao and January 2 for Thai',()=>{
 const c=require('../web/js/star-calc.js'),now=new Date('2027-01-01T02:00Z')
 eq(c.scNextDraw_('lao',now),'2027-01-04')
 eq(c.scNextDraw_('thai',now),'2027-01-02')
})
function env(hour, recorded) {
  const fmt = (d, tz, f) => {
    if (hour === null) throw new Error('นาฬิกาพัง');
    if (String(f) === 'H') return String(hour);
    return '';
  };
  const s = loadGas(['gas/LotCal.gs', 'gas/LotDue.gs'], {
    TZ: 'Asia/Bangkok',
    LAO: { ASK_HOUR: 21, SHEET: 'Lao_Lottery', HEADERS: ['dateISO'], PROP_PENDING: 'LAO_PENDING' },
    THAI_LOT: { ASK_HOUR: 16, SHEET: 'Thai_Lottery', HEADERS: ['dateISO'], PROP_PENDING: 'THAI_PENDING' },
    Utilities: { formatDate: fmt }
  });
  s.lotRecordedISO_ = () => (recorded || {});
  return s;
}

test('lotDrawnYet_ — ก่อน 21:00 ถือว่าหวยลาวยังไม่ออก', () => {
  eq(env(6).lotDrawnYet_('lao'), false);
  eq(env(20).lotDrawnYet_('lao'), false);
  eq(env(21).lotDrawnYet_('lao'), true);
});

test('lotDrawnYet_ — หวยไทยใช้ 16:00 คนละเส้นกับลาว', () => {
  eq(env(15).lotDrawnYet_('thai'), false);
  eq(env(16).lotDrawnYet_('thai'), true);
  eq(env(16).lotDrawnYet_('lao'), false);
});

test('นาฬิกาพัง = ถือว่าออกแล้ว (ห้ามเงียบถาวร)', () => {
  eq(env(null).lotDrawnYet_('lao'), true);
});

test('lotDueDraws_ — เช้าวันศุกร์ ยังไม่ถือว่างวดวันนี้ค้าง', () => {
  const due = env(6).lotDueDraws_('lao', '2026-09-04');
  eq(due.indexOf('2026-09-04'), -1);
  ok(due.length > 0, 'งวดเก่าต้องยังอยู่');
});

test('lotDueDraws_ — หลัง 21:00 งวดวันนี้ค้างจริง', () => {
  const due = env(21).lotDueDraws_('lao', '2026-09-04');
  eq(due[due.length - 1], '2026-09-04');
});

test('lotDueDraws_ — จดไว้แล้วก็ไม่ถามซ้ำ', () => {
  const due = env(21, { '2026-09-04': true }).lotDueDraws_('lao', '2026-09-04');
  eq(due.indexOf('2026-09-04'), -1);
});

test('lotDueDraws_ — งวดเก่าที่ค้างไม่โดนด่านชั่วโมง', () => {
  const due = env(6).lotDueDraws_('lao', '2026-09-04', 2);
  eq(due, ['2026-09-02', '2026-09-03']);
});

/** lotAutoAsk_ — ถามในแชทช้ากว่าเวลาออก ให้เวลากรอกในหน้าดาวก่อน (16 ต.ค. 69 บอทถาม 16:00 ก่อนเจ้าของกรอก) */
function askEnv(hour) {
  const s = env(hour);
  const asked = [];
  s.PropertiesService = { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} }) };
  s.lotTodayISO_ = () => '2026-10-16';
  s.lotDueDraws_ = () => ['2026-10-16'];
  s.askThaiLottery_ = () => asked.push('thai');
  s.askLaoLottery_ = () => asked.push('lao');
  s.logEvent_ = () => {};
  s.lotAutoAsk_();
  return asked;
}

test('lotAutoAsk_ — หวยไทย 16:00-17:59 ยังไม่ถามในแชท · 18:00 ถาม', () => {
  eq(askEnv(16).indexOf('thai'), -1);
  eq(askEnv(17).indexOf('thai'), -1);
  ok(askEnv(18).indexOf('thai') >= 0, '18:00 ต้องถาม');
});

test('lotAutoAsk_ — หวยลาว 21:00 ยังไม่ถาม · 22:00 ถาม', () => {
  eq(askEnv(21).indexOf('lao'), -1);
  ok(askEnv(22).indexOf('lao') >= 0, '22:00 ต้องถาม');
});

test('Moved dates and Telegram backfill', () => {
  const g = env(22);
  eq(g.lotDueDraws_('thai','2027-01-02',20), ['2026-12-17','2027-01-02']);
  eq(g.lotDueDraws_('lao','2026-12-03',1), ['2026-12-03']);
  eq(g.lotDateToISO_(g.lastDrawDate_(new Date(2027,0,1,18))), '2026-12-17');
  eq(g.lotDateToISO_(g.nextDrawDate_(new Date(2026,11,17))), '2027-01-02');
});
test('Extra chart day by kind, once and only after draw', () => {
  const g = env(18);
  g.ST_TIME_OK_ = {'15:35':'thai','20:25':'lao'};
  g.stCharts_ = () => [{date:'2027-02-04',kind:'thai',time:'15:35'}];
  eq(g.lotDueDraws_('thai','2027-02-04',1), ['2027-02-04']);
  g.lotRecordedISO_ = () => ({'2027-02-04':true});
  eq(g.lotDueDraws_('thai','2027-02-04',1), []);
});

test('Telegram asks for moved Thai date at 18 only once and respects skip', () => {
  const g = env(18), calls = [];
  g.lotTodayISO_ = () => '2026-12-17';
  g.lotRecordedISO_ = () => ({'2026-12-01':true});
  g.askThaiLottery_ = () => calls.push(g.lotDueDraws_('thai',g.lotTodayISO_()));
  g.lotAutoAsk_();
  g.lotAutoAsk_();
  eq(calls,[['2026-12-17']]);
  g.lotDrawListAdd_(g.LOT_DUE.PROP_SKIP,'thai','2026-12-17');
  eq(g.lotDueDraws_('thai',g.lotTodayISO_()),[]);
});
