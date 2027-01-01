// _tests/star.test.js — สมุดดวงแกะดาว: สูตร (web/js/star-calc.js) + หลังบ้าน (gas/LotStar.gs)
'use strict';
const C = require('../web/js/star-calc.js');
const R = require('../web/js/star-read.js');
const TPL = require('../web/js/star-tpl.js');
const TRUTH = require('./fixtures/star-truth.js');
const RES = require('./fixtures/star-results.json');
const { loadGas } = require('./gasEnv');

const charts = TRUTH.map((t) => ({ date: t.date, rasi: t.rasi, lagna: t.lagna, center: t.center.join('/'),
  lunar: t.lunar, moved: t.moved, special: t.special }));
const lao = C.scResultMap_('lao', RES.lao);
test('Star evidence uses Bangkok cutoff, excludes missing times and duplicate revisions',()=>{
 const c=charts[0], saved=s=>({...c,saved:c.date+'T'+s+'+07:00'})
 const before=saved('20:29:59'), after=saved('20:30:00')
 eq(C.scBeforeClose_('lao',[before,after,c]),[before])
 eq(C.scBeforeClose_('thai',[saved('15:29:59'),saved('15:30:00')]).length,1)
 eq(C.scBeforeClose_('lao',[before,before]).length,1)
 eq(C.scBeforeClose_('lao',[{...c,saved:c.date+'T08:00:00'}]).length,0)
})
const thai = C.scResultMap_('thai', RES.thai);

test('วันในสัปดาห์ + นักษัตรประจำวัน (1 ม.ค. 2000 = วันมะเมีย)', () => {
  eq(C.scWd_('2026-10-16'), 5);
  eq(C.scDayBranch_('2000-01-01'), 6);
  eq(C.scDayBranch_('2000-01-02'), 7);
});

test('ดาวประจำวัน — หวยลาวพุธกลางคืนเป็นราหู 8 · หวยไทยพุธกลางวันเป็น 4', () => {
  eq(C.scDayStar_(3, true), '8');
  eq(C.scDayStar_(3, false), '4');
  eq(C.scDayStar_(0, true), '1');
  eq(C.scDayStar_(6, false), '7');
});

test('กาลกิณีตามตารางในสูตร (พุธกลางวัน 3 · พุธกลางคืน 5)', () => {
  eq([0, 1, 2, 4, 5, 6].map((w) => C.scKalakini_(w, false)), ['6', '1', '2', '8', '7', '4']);
  eq(C.scKalakini_(3, false), '3');
  eq(C.scKalakini_(3, true), '5');
});

test('จันทรคติที่เดาเอง ตรงกับรูปจริงทั้ง 10 วัน', () => {
  TRUTH.forEach((t) => {
    const g = C.scLunarGuess_(t.date), real = C.scLunarParse_(t.lunar);
    eq([g.side, g.day, g.month], [real.side, real.day, real.month], t.date);
  });
});

test('อ่านจันทรคติเลขไทยได้', () => {
  eq(C.scLunarParse_('แรม ๑๓ ค่ำ เดือน ๑๐'), { side: 'แรม', day: 13, month: 10 });
  eq(C.scLunarParse_('ขึ้น 4 ค่ำ'), { side: 'ขึ้น', day: 4, month: 0 });
  eq(C.scLunarParse_(''), null);
});

test('ผลหวย → เลขแยกหลัก (ลาว 4 · ไทย 4+2) เลข 0 หน้าไม่หาย', () => {
  eq(lao['2026-10-14'], ['0', '3', '5', '8']);
  eq(thai['2026-10-01'], ['2', '7', '0', '1', '7', '0']);
  eq(C.scResultMap_('lao', [['2026-01-01', '123']]), {});
});

test('งวดถัดไป: ลาว จ-ศ ก่อน 20:30 · ไทย 1/16 ก่อน 16:00', () => {
  /* 16 ต.ค. 69 ศุกร์ 10:00 ไทย = 03:00Z */
  eq(C.scNextDraw_('lao', new Date('2026-10-16T03:00:00Z')), '2026-10-16');
  eq(C.scNextDraw_('lao', new Date('2026-10-16T14:00:00Z')), '2026-10-19');
  eq(C.scNextDraw_('thai', new Date('2026-10-16T03:00:00Z')), '2026-10-16');
  eq(C.scNextDraw_('thai', new Date('2026-10-16T10:00:00Z')), '2026-11-01');
});

test('ดวงที่ใช้ทาย = ดวงวันนั้น ไม่งั้นดวงล่าสุดก่อนหน้า', () => {
  eq(C.scPickChart_(charts, '2026-10-16', 'lao').date, '2026-10-15');
  eq(C.scPickChart_(charts, '2026-10-12', 'lao').date, '2026-10-12');
  eq(C.scPickChart_(charts, '2026-09-01', 'lao'), null);
});

test('เลขเสีย: คู่ศัตรู 2-5 ในกรกฎ (5 ต.ค.) ถูกจับ', () => {
  const ctx = C.scCtx_('lao', charts[1], '2026-10-05', lao);
  const why = C.scDead_(ctx).map((x) => x.d + ':' + x.why).join('|');
  ok(/2:คู่ศัตรู 2-5/.test(why) && /5:คู่ศัตรู 2-5/.test(why), why);
  ok(/^1:กาลกิณีวันจันทร์/.test(why), why);
});

test('วิธีค้นใช้ข้อมูลจริงของดวง (ศุกร์ 9 ต.ค.: ศุกร์ 6 ดาววัน · จันทร์กุมอาทิตย์ในกันย์)', () => {
  const m = C.scMethods_(C.scCtx_('lao', charts[5], '2026-10-09', lao));
  ok(m.day['6'] && m.day['6'].s >= 1);
  ok(m.moon['1'] && /กุมจันทร์ในกันย์/.test(m.moon['1'].why.join()));
  ok(m.power['2'] && /ย้ายราศีวันนี้/.test(m.power['2'].why.join()));
  ok(m.center['7'], 'กลางดวง 21+26=47 → 7');
});

test('ทำนายคืนครบทุกหลัก + เลขชุด + เลขปิด 2 ตัว', () => {
  const w = C.scWeights_('lao', charts, lao, '2026-10-16');
  const pr = C.scPredict_('lao', charts[9], '2026-10-16', lao, w);
  eq(pr.pos.length, 4);
  pr.pos.forEach((p) => { eq(p.top.length, 3); eq(p.closed.length, 2); eq(p.rank.length, 10); });
  eq(pr.sets.map((s) => s.name), ['4 ตัว', '3 ตัวบน', '2 ตัวบน', '3 ตัวล่าง', '2 ตัวล่าง'], 'ลาวคิดจาก 4 ตัว แยกบน/ล่าง');
  pr.sets.forEach((s) => ok(s.list.length === 6 && s.list.every((n) => /^\d+$/.test(n))));
  const pt = C.scPredict_('thai', charts[9], '2026-10-16', thai, null);
  eq(pt.pos.map((p) => p.name), ['พัน', 'ร้อย', 'สิบ', 'หน่วย', 'ล่างสิบ', 'ล่างหน่วย']);
  eq(pt.sets.map((s) => s.name), ['4 ตัวบน', '3 ตัวบน', '2 ตัวล่าง'], 'ไทยคิดจาก 4 ตัวบน + 2 ตัวล่าง · โชว์ 3 ตัวบนด้วย');
  ok(pt.sets[0].list.every((n) => n.length === 4) && pt.sets[1].list.every((n) => n.length === 3) && pt.sets[2].list.every((n) => n.length === 2));
});

test('น้ำหนักไม่โกงอนาคต: วัดก่อนดวงแรก = ไม่มีข้อมูล ทุกวิธีเท่าสุ่ม', () => {
  const w = C.scWeights_('lao', charts, lao, '2026-10-02');
  eq(w.n, 0);
  C.SC_METHODS.forEach((m) => w.w[m[0]].forEach((x) => eq(x.w, 1)));
  eq(C.scWeights_('lao', charts, lao).n, 10);
});

test('วัดย้อนหลังครบ 10 ดวงที่มีผลลาว · 40 หลัก', () => {
  const bt = C.scBacktest_('lao', charts, lao);
  eq(bt.rows.length, 10);
  eq(bt.n, 40);
  eq(bt.rows[0].real, '4693');
});

test('สถิติแยกหลัก นับครบตามจำนวนงวด', () => {
  const st = C.scStats_('lao', lao, 30);
  eq(st.n, 30);
  st.pos.forEach((p) => eq(p.cnt.reduce((a, b) => a + b, 0), 30));
  eq(C.scStats_('thai', thai, 0).total, Object.keys(thai).length);
});

test('ตำแหน่ง → ราศี ตามผังดวง (มุมแบ่งด้วยเส้นทแยง)', () => {
  const g = { x1: 377, x2: 494, y1: 968, y2: 1086 };
  eq(R.srRasiAt_(g, 435, 800), 0);
  eq(R.srRasiAt_(g, 320, 835), 1);
  eq(R.srRasiAt_(g, 237, 917), 2);
  eq(R.srRasiAt_(g, 220, 1030), 3);
  eq(R.srRasiAt_(g, 237, 1143), 4);
  eq(R.srRasiAt_(g, 343, 1188), 5);
  eq(R.srRasiAt_(g, 548, 1229), 7);
  eq(R.srRasiAt_(g, 632, 918), 10);
  eq(R.srRasiAt_(g, 548, 834), 11);
  eq(R.srRasiAt_(g, 435, 1027), -1);
});

test('แม่แบบตัวเลขครบ 0-9 + ลัคนา + / ', () => {
  const chs = [...new Set(TPL.map((t) => t.ch))].sort().join('');
  eq(chs, '/0123456789ล');
});

/* ---------------- หลังบ้าน ---------------- */
function gas() {
  return loadGas(['gas/LotStar.gs'], { lotIso_: (v) => String(v).slice(0, 10), nowIso_: () => '2026-10-16T10:00:00+07:00' });
}

test('stClean_ รับดวงถูกรูป ตัดช่องแปลกทิ้ง', () => {
  const c = gas().stClean_({ date: '2026-10-15', rasi: charts[9].rasi, lagna: 1, center: '27/24x', lunar: 'ขึ้น 4 ค่ำ' });
  eq(c.center, '27/24');
  eq(c.lagna, 1);
  eq(c.rasi[6], ['9', '6', '4']);
});

test('stClean_ ปฏิเสธดวงผิดรูป (ดาวซ้ำ 2 ราศี / วันที่ผิด / ไม่ครบ 12 ช่อง)', () => {
  const g = gas();
  const dup = charts[9].rasi.map((c) => c.slice()); dup[0].push('9');
  throws(() => g.stClean_({ date: '2026-10-15', rasi: dup }), /อยู่ 2 ราศี/);
  throws(() => g.stClean_({ date: '15/10/69', rasi: charts[9].rasi }), /วันที่/);
  throws(() => g.stClean_({ date: '2026-10-15', rasi: [[]] }), /12 ช่อง/);
});

test('แถวชีต ↔ ดวง ไปกลับไม่เพี้ยน', () => {
  const g = gas();
  const c = g.stClean_(Object.assign({}, charts[2]));
  const back = g.stParse_(g.stRowOf_(c));
  eq(back.rasi, c.rasi); eq(back.date, c.date); eq(back.center, '18/28'); eq(back.lunar, c.lunar);
});

/* ---------------- ชุดวันหวยไทยออก (รูปเจ้าของ 16 ต.ค. 69 · 16 พ.ค.–1 ต.ค. 69) ---------------- */
const TH = require('./fixtures/star-truth-thai.js').map((t) => ({ date: t.date, rasi: t.rasi, lagna: t.lagna,
  center: t.center.join('/'), lunar: t.lunar, moved: t.moved }));

test('ดวงหวยไทย: ดาวครบ 10 ดวงไม่ซ้ำ + ลัคนาอยู่ในวง', () => {
  TH.forEach((c) => {
    const all = c.rasi.flat().sort().join('');
    eq(all, '0123456789', c.date);
    ok(c.lagna >= 0 && c.lagna <= 11, c.date);
  });
});

test('อ่านจันทรคติเดือนแปดหลังได้ (เดือน 8 ซ้ำปีอธิกมาส)', () => {
  eq(C.scLunarParse_('ขึ้น 2 ค่ำ เดือน 8 (แปดหลัง)'), { side: 'ขึ้น', day: 2, month: 8 });
});

test('วัดย้อนหลังหวยไทยครบ 10 งวด · 60 หลัก (4 ตัวบน + 2 ตัวล่าง)', () => {
  const bt = C.scBacktest_('thai', TH, thai);
  eq(bt.rows.length, 10);
  eq(bt.n, 60);
  eq(bt.rows[9].real, '270170');
});

test('stResult_ หวยไทย 6 หลัก → 4 ตัวบน = 4 ตัวท้าย + เติมหน้า/ท้าย 3 ตัวครบแถว', () => {
  const calls = [], merged = [];
  const g = loadGas(['gas/LotStar.gs'], {
    recordThaiResult_: (a, b, iso) => { calls.push([a, b, iso]); return '✅ บันทึก'; },
    recordLaoResult_: () => '✅',
    lotMergeRows_: (sh, h, rows) => merged.push(rows[0]),
    lotPad_: (v, n) => String(v).padStart(n, '0'),
    lotPadList_: (v) => String(v),
    lotThaiDateLabel_: () => '1 ตุลาคม 2569',
    THAI_LOT: { SHEET: 'Thai_Lottery', HEADERS: [] }
  });
  const r = g.stResult_('thai', '2026-10-01', '402701', '70', '791/912', '058 396');
  ok(r.ok);
  eq(calls[0], ['2701', '70', '2026-10-01']);
  eq(merged[0], ['2026-10-01', 'งวด 1 ตุลาคม 2569', '2701', '70', '402701', '791/912', '058/396']);
  g.stResult_('thai', '2026-10-01', '2701', '70');
  eq(merged.length, 1, 'ส่งมา 4 หลัก = ไม่แตะคอลัมน์รางวัลที่ 1');
});

/* ---------------- รอบ 3: ดวงแยกชนิด · เส้นหลอก · กรอกผล ---------------- */
test('วันที่ 1/16 มีดวงไทย 15:30 กับดวงลาว 20:20 — ทายหวยไหนหยิบดวงชนิดนั้น', () => {
  const th = { date: '2026-10-16', kind: 'thai', rasi: charts[9].rasi, lagna: 10 };
  const la = { date: '2026-10-16', kind: 'lao', rasi: charts[9].rasi, lagna: 1 };
  const all = charts.concat([th, la]);
  eq(C.scPickChart_(all, '2026-10-16', 'thai').lagna, 10);
  eq(C.scPickChart_(all, '2026-10-16', 'lao').lagna, 1);
  eq(C.scPickChart_(charts.concat([th]), '2026-10-16', 'lao').date, '2026-10-16', 'ไม่มีดวงลาววันนั้น = ยืมดวงไทยวันเดียวกันได้');
  ok(C.scFits_({ kind: '' }, 'lao') && !C.scFits_({ kind: 'thai' }, 'lao'));
});

test('วัดย้อนหลังลาวไม่เอาดวงไทยมานับ', () => {
  const th = TH.map((c) => Object.assign({ kind: 'thai' }, c));
  eq(C.scBacktest_('lao', charts.concat(th), lao).rows.length, 10);
});

test('งวดล่าสุด/งวดที่ยังไม่กรอก (ลาวก่อน 20:30 = ยังไม่ออก)', () => {
  eq(C.scLastDraw_('lao', new Date('2026-10-16T05:00:00Z')), '2026-10-15');   /* ศ. 12:00 */
  eq(C.scLastDraw_('lao', new Date('2026-10-16T14:00:00Z')), '2026-10-16');   /* ศ. 21:00 */
  eq(C.scLastDraw_('thai', new Date('2026-10-16T05:00:00Z')), '2026-10-01');
  eq(C.scLastDraw_('thai', new Date('2026-10-16T10:00:00Z')), '2026-10-16');
  eq(C.scMissingDraws_('lao', lao, 10, new Date('2026-10-16T14:00:00Z')), ['2026-10-16']);
});

test('ตัวอ่านเลือกคู่เส้นที่เป็นจัตุรัส ไม่หลงเส้นคั่นที่ยาวกว่า (รูปต้นฉบับไอโฟน 16 ต.ค. 69)', () => {
  const vx = { cand: [{ pos: 377, len: 523 }, { pos: 494, len: 522 }, { pos: 31, len: 1250 }, { pos: 839, len: 1250 }] };
  const hy = { cand: [{ pos: 516, len: 754 }, { pos: 968, len: 522 }, { pos: 1087, len: 522 }] };
  const sq = R.srPickSquare_(vx, hy);
  eq([sq.x.p1, sq.x.p2, sq.y.p1, sq.y.p2], [377, 494, 968, 1087]);
  eq(R.srPickSquare_({ cand: [{ pos: 31, len: 900 }] }, hy), null);
});

test('กุญแจดูอย่างเดียว (ลิงก์ของแม่): อ่านได้ ติดป้าย readOnly · เขียน/ลบ/ลงผล ไม่ได้ทุกทาง', () => {
  const props = { STAR_VIEW_KEY: 'view1', STAR_KEY: 'own1' };
  let wrote = 0;
  const g = loadGas(['gas/LotStar.gs'], {
    prop_: (k) => props[k] || '',
    keyOk_: () => false
  });
  g.stPayload_ = () => ({ ok: true, charts: [] });
  g.stSave_ = () => { wrote++; return { ok: true }; };
  g.stDel_ = () => { wrote++; return { ok: true }; };
  g.stResult_ = () => { wrote++; return { ok: true }; };
  const r = g.stRoute_('star', { k: 'view1' }, {});
  ok(r.ok && r.readOnly === true);
  ['starsave', 'stardel', 'starresult'].forEach((p) => {
    const w = g.stRoute_(p, { k: 'view1' }, { chart: {} });
    ok(!w.ok && w.readOnly, p);
  });
  eq(wrote, 0, 'ห้ามเขียนชีตเลย');
  ok(g.stRoute_('star', { k: 'own1' }, {}).readOnly === undefined, 'กุญแจเจ้าของไม่ติดป้ายดูอย่างเดียว');
  ok(g.stRoute_('star', { k: 'xx' }, {}).needKey);
});

test('สถิติ 10 งวด: ดับ = เลขที่ออกน้อยสุดทุกตัว (เสมอกันโชว์หมด) · เด่น ต้องบ่อยกว่าค่าเฉลี่ย', () => {
  const st = C.scStats_('lao', lao, 10);
  st.pos.forEach((p) => {
    const zeros = p.cnt.map((c, d) => (c === 0 ? d : -1)).filter((d) => d >= 0);
    if (zeros.length) eq(p.cold, zeros, p.name);
    p.hot.forEach((d) => ok(p.cnt[d] > 1, p.name + ' เด่นต้องออกเกิน 1 ครั้งใน 10 งวด'));
  });
});

test('เวลาของรูปปฏิทินเก็บ/อ่านกลับได้ (ลาว 20:20 · ไทย 15:30) ชีตแปลงเป็นเวลาก็ยังอ่านถูก', () => {
  const g = loadGas(['gas/LotStar.gs'], { lotIso_: (v) => String(v).slice(0, 10), nowIso_: () => 'x',
    Utilities: { formatDate: (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') } });
  const c = g.stClean_({ date: '2026-10-16', kind: 'lao', time: '20:20', rasi: charts[9].rasi });
  eq(c.time, '20:20');
  eq(g.stParse_(g.stRowOf_(c)).time, '20:20');
  eq(g.stClean_({ date: '2026-10-16', time: 'บ่าย', rasi: charts[9].rasi }).time, '');
  eq(g.stHm_(new Date(1899, 11, 30, 15, 30)), '15:30');
  eq(g.stHm_('9:05'), '09:05');
});

/* ---------------- ตรวจบั๊กรอบใหญ่ 16 ต.ค. 69 ---------------- */
test('น้ำหนักแบบนับต่อเนื่อง ได้ค่าเดียวกับคิดใหม่ทีละวันทุกดวง', () => {
  const all = charts.concat(TH.map((c) => Object.assign({ kind: 'thai' }, c)));
  ['lao', 'thai'].forEach((k) => {
    const res = k === 'lao' ? lao : thai, seq = C.scWeightsSeq_(k, all, res);
    Object.keys(seq).forEach((d) => eq(JSON.stringify(seq[d]), JSON.stringify(C.scWeights_(k, all, res, d)), k + ' ' + d));
  });
});

test('จันทรคติเลื่อนตามวันออก เมื่อใช้ดวงคนละวัน', () => {
  const c15 = charts[9];                                   /* 15 ต.ค. ขึ้น 4 ค่ำ เดือน 11 */
  eq(C.scLunarFor_(c15, '2026-10-15'), { side: 'ขึ้น', day: 4, month: 11 });
  eq(C.scLunarFor_(c15, '2026-10-16'), { side: 'ขึ้น', day: 5, month: 11 });
  const c09 = charts[5];                                   /* 9 ต.ค. แรม 13 ค่ำ เดือน 10 → 12 ต.ค. ขึ้น 1 เดือน 11 */
  eq(C.scLunarFor_(c09, '2026-10-12'), { side: 'ขึ้น', day: 1, month: 11 });
});

test('ข้อความชงบอกเลขที่หักจริง (กุน 12 → 2) ไม่โชว์ 12 เฉยๆ', () => {
  for (let i = 0; i < 12; i++) {
    const iso = C.scAddDays_('2026-10-01', i), dz = C.scDead_(C.scCtx_('lao', charts[0], iso, lao)).slice(-1)[0];
    ok(/^[0-9]$/.test(dz.d));
    if (/= ลำดับ 1[0-2]/.test(dz.why)) ok(dz.why.indexOf('→ เลข ' + dz.d) > 0, dz.why);
  }
});

test('ดวงสะสม 300 ใบ วัดย้อนหลังทั้งชุดยังเร็ว (ไม่ช้าแบบกำลังสอง)', () => {
  const dates = Object.keys(lao).sort().slice(-200), many = dates.map((d) => Object.assign({}, charts[9], { date: d, kind: 'lao' }));
  const t0 = Date.now();
  const bt = C.scBacktest_('lao', many, lao);
  const ms = Date.now() - t0;
  eq(bt.rows.length, 200);
  ok(ms < 4000, 'ใช้ ' + ms + ' ms');
});

test('ตำแหน่งดาว 13 แบบ: แกะคำยาวก่อนคำสั้น (นิจ/นิจจาภิมุข · ประ/ประกิณโชค) ไม่ปนกัน', () => {
  const m = C.scStatParse_('ดาวเกษตร 2,6 มหาจักร 5 นิจจาภิมุข 3 นิจ 1 ประกิณโชค 7 ประ 9 อุจจาวิลาส 4 เทวีโชค 8 จุลจักร 0 ราชาโชค 6 จตุสดัย 2 มหาอุจจ์ 1 อุจจาภิมุข 3 ของเก่า');
  eq(m['เกษตร'], ['2', '6']); eq(m['มหาจักร'], ['5']); eq(m['นิจจาภิมุข'], ['3']); eq(m['นิจ'], ['1']);
  eq(m['ประกิณโชค'], ['7']); eq(m['ประ'], ['9']); eq(m['อุจจาวิลาส'], ['4']); eq(m['เทวีโชค'], ['8']);
  eq(m['จุลจักร'], ['0']); eq(m['ราชาโชค'], ['6']); eq(m['จตุสดัย'], ['2']); eq(m['มหาอุจจ์'], ['1']); eq(m['อุจจาภิมุข'], ['3']);
  eq(m._rest, 'ของเก่า');
  eq(C.SC_STAT.length, 13);
});

test('ความสัมพันธ์ตำแหน่งดาว: กุม/เล็ง/ตรีโกณ → คะแนนวิธี rel + คู่เลข · ดาวอ่อนไปอยู่เลขเสีย', () => {
  const rasi = [[], [], [], [], [], [], [], [], [], [], [], []];
  rasi[0] = ['2', '6']; rasi[6] = ['5']; rasi[4] = ['3']; rasi[9] = ['1'];
  const ch = { date: '2026-10-20', rasi, lagna: 9, center: '', lunar: '', moved: '', special: 'ดาวเกษตร 2 มหาจักร 6 ราชาโชค 5 อุจจาวิลาส 3 นิจ 1' };
  const rel = C.scStatRel_(ch, '3');
  const kinds = rel.links.map((l) => l.a + l.b + l.kind).sort();
  eq(kinds, ['25เล็ง', '26กุม', '33ดาววัน', '23ตรีโกณ', '36ตรีโกณ', '56เล็ง'].sort());
  eq(rel.weak.map((x) => x.d), ['1']);
  const pairs = C.scStatPairs_(rel).map((x) => x.n);
  eq(pairs.slice(0, 2).sort(), ['26', '62']);
  const ctx = C.scCtx_('lao', ch, ch.date, {});
  const bag = C.scMethods_(ctx).rel;
  ok(bag['2'].s > 0 && bag['6'].s > 0 && bag['5'].s > 0 && bag['3'].s > 0, 'ดาวมีกำลังได้คะแนน');
  ok(!bag['1'], 'ดาวนิจไม่ได้คะแนนบวก');
  ok(C.scDead_(ctx).some((x) => x.d === '1' && /นิจ/.test(x.why)), 'นิจไปอยู่เลขเสีย');
  const pr = C.scPredict_('lao', ch, ch.date, {}, null);
  ok(pr.relPairs.length > 0, 'มีคู่เลขดาว');
  ok(pr.methods.rel, 'มีวิธี rel ในแยกวิธีค้น');
});

/* ---------- เตือนงวด (30 พ.ย. 69) ---------- */
const mk = (date, cells, lagna, special) => {
  const rasi = Array.from({ length: 12 }, () => []);
  Object.keys(cells).forEach((d) => rasi[cells[d]].push(d));
  return { date, kind: 'lao', rasi, lagna, special: special || '' };
};
const base = { '0': 1, '1': 7, '3': 4, '4': 6, '5': 4, '6': 6, '7': 11, '8': 9, '9': 6 };

test('เตือนงวด: จันทร์+ลัคนาราศีเดิม = งวดเดิมกลับมา · ดวง 1-4 วันก่อนไม่นับ · เลขที่งวดนี้เคยให้', () => {
  const cs = [
    mk('2026-10-30', { ...base, '2': 4 }, 3),
    mk('2026-11-02', { ...base, '2': 4 }, 3),
    mk('2026-11-09', { ...base, '2': 8 }, 3),
    mk('2026-11-26', { ...base, '2': 4 }, 3),
    mk('2026-11-27', { ...base, '2': 4 }, 3)
  ];
  const res = { '2026-10-30': ['3', '2', '0', '6'], '2026-11-02': ['8', '1', '5', '6'], '2026-11-09': ['7', '0', '3', '8'], '2026-11-26': ['7', '8', '2', '3'] };
  const al = C.scAlerts_('lao', cs[4], '2026-11-27', cs, res, { hams: ['060'], dead: [{ d: '7', kal: true, why: 'กาลกิณี' }] });
  eq(al.same.map((x) => x.date), ['2026-11-02', '2026-10-30'], '26 พ.ย. ห่างแค่วันเดียว = งวดต่อเนื่อง ไม่นับ · 9 พ.ย. จันทร์คนละราศี');
  eq(al.same[0].res, '8156');
  ok(al.hot.some((h) => h.d === '6' && h.n === 2), '6 ออกทั้ง 2 งวดของงวดนี้');
  const t = C.scAlertText_('lao', al);
  ok(/งวดเดิมกลับมา/.test(t) && /เลขหาม: 060/.test(t) && /เลขดับ: 7/.test(t), t);
});

test('เตือนงวด: เปลี่ยนงวด = ลัคนาย้าย + ดาวย้ายราศี + กุมใหม่/หลุด (จันทร์ย้ายรายวันไม่นับ)', () => {
  const a = mk('2026-11-27', { ...base, '2': 2 }, 3);
  const b = mk('2026-11-30', { ...base, '2': 3, '4': 7 }, 4);
  const ch = C.scChanges_(a, b);
  ok(ch.indexOf('ลัคนาย้าย กรกฎ → สิงห์') >= 0, ch.join(' | '));
  ok(ch.indexOf('พุธ(4) ย้าย ตุลย์ → พิจิก') >= 0);
  ok(ch.indexOf('เกิด กุม 1+4') >= 0 && ch.indexOf('หลุด กุม 4+6+9') >= 0);
  ok(!ch.some((x) => /^เกิด จันทร์ |ลัคนา กรกฎ/.test(x)), 'ไม่มีจันทร์ย้ายราศีปนมา');
});

test('เตือนงวด: งวดใหม่ไม่มีงวดให้เทียบ + ไม่มีหาม/ดับ = ไม่ส่งข้อความ', () => {
  const c = mk('2026-11-30', { ...base, '2': 0 }, 3);
  const al = C.scAlerts_('lao', c, c.date, [c], {}, { hams: [], dead: [] });
  eq(al.same.length + al.near.length, 0);
  eq(C.scAlertText_('lao', al), '');
});

test('staralert: ส่งเข้าแชทได้เฉพาะกุญแจเจ้าของ · ลิงก์แม่ส่งไม่ได้ · ข้อความว่างไม่ส่ง', () => {
  const props = { STAR_VIEW_KEY: 'view1', STAR_KEY: 'own1' };
  const sent = [];
  const g = loadGas(['gas/LotStar.gs'], {
    prop_: (k) => props[k] || '', keyOk_: () => false,
    notify_: (t) => { sent.push(t); return 'notify OK 1'; }
  });
  ok(!g.stRoute_('staralert', { k: 'view1' }, { text: 'x' }).ok, 'ลิงก์แม่ห้ามส่ง');
  ok(g.stRoute_('staralert', { k: 'xx' }, { text: 'x' }).needKey);
  eq(g.stRoute_('staralert', { k: 'own1' }, { text: '  ' }).ส่ง, 'ไม่มีอะไรเตือน');
  ok(g.stRoute_('staralert', { k: 'own1' }, { text: 'งวดเดิม' }).ok);
  eq(sent, ['งวดเดิม']);
});

/* ---------- วันที่ 1/16: ไทย 15:35 + ลาว 20:25 วันเดียวกัน ชนิดมาจากเวลาในรูปเท่านั้น (30 พ.ย. 69) ---------- */
const APP_SRC = require('fs').readFileSync(require('path').join(__dirname, '..', 'web', 'js', 'star-app.js'), 'utf8');
const grabFn = (name) => {
  const i = APP_SRC.indexOf('function ' + name + '(');
  let d = 0;
  for (let k = APP_SRC.indexOf('{', i); k < APP_SRC.length; k++) {
    if (APP_SRC[k] === '{') d++;
    else if (APP_SRC[k] === '}' && --d === 0) return APP_SRC.slice(i, k + 1);
  }
};
const PT = new Function('scIsDraw_', 'scNextDraw_', 'scLunarText_', 'scLunarGuess_',
  'var ST_TIME_OK = { "15:35": "thai", "20:25": "lao" };\n' +
  ['kindOfTime_', 'applyTime_', 'timeWarn_'].map(grabFn).join('\n') + '\nreturn { kindOfTime_, applyTime_, timeWarn_ };')(
  C.scIsDraw_, C.scNextDraw_, C.scLunarText_, C.scLunarGuess_);

test('เวลาที่รับมีแค่ 15:35 = ไทย · 20:25 = ลาว · เวลาอื่นไม่รับ', () => {
  eq(PT.kindOfTime_('15:35'), 'thai');
  eq(PT.kindOfTime_('20:25'), 'lao');
  eq(PT.kindOfTime_('15:45'), '');
  eq(PT.kindOfTime_('20:20'), '');
  eq(PT.kindOfTime_(''), '');
});

test('รูปวันที่ 1 ธ.ค. 69: อ่านได้ 15:35 → ดาวไทย · 20:25 → ดาวลาว (ไม่สนแท็บที่เปิดค้าง)', () => {
  const th = { kind: 'lao', date: '2026-12-01', time: '' };
  PT.applyTime_(th, { text: '15:35', ok: true });
  eq([th.kind, th.date, th.time, th.timeBad], ['thai', '2026-12-01', '15:35', '']);
  eq(PT.timeWarn_(th), '');
  const lo = { kind: 'thai', date: '2026-12-01', time: '' };
  PT.applyTime_(lo, { text: '20:25', ok: true });
  eq([lo.kind, lo.date, lo.time], ['lao', '2026-12-01', '20:25']);
});

test('ผิดเวลา: อ่านได้ 15:45 = ไม่รับ บอกเวลาในรูป · อ่านไม่ได้ = ให้เลือกเองจาก 2 ตัว', () => {
  const bad = { kind: 'thai', date: '2026-12-01', time: '15:35' };
  PT.applyTime_(bad, { text: '15:45', ok: false });
  eq(bad.time, '', 'ล้างเวลาทิ้ง ห้ามค้างค่าเก่า');
  ok(/คุณอัพผิดฤกษ์ — รูปนี้ 15:45 น\./.test(PT.timeWarn_(bad)), PT.timeWarn_(bad));
  const none = { kind: 'thai', date: '2026-12-01', time: '' };
  PT.applyTime_(none, null);
  ok(/อ่านเวลาในรูปไม่ได้/.test(PT.timeWarn_(none)));
  none.time = '20:25'; none.kind = 'lao';
  eq(PT.timeWarn_(none), '', 'เลือกเองแล้วผ่าน');
  const old = { kind: 'thai', date: '2026-11-16', time: '15:45', editOf: '2026-11-16|thai' };
  eq(PT.timeWarn_(old), '', 'แก้ดวงเก่าที่คงเวลาเดิมได้');
});

test('หลังบ้าน: ชนิดยึดเวลา — ส่งชนิดผิดมาก็เก็บถูก · ไทย/ลาววันเดียวกันอยู่คนละแถว', () => {
  const g = gas();
  const rasi = charts[9].rasi;
  eq(g.stClean_({ date: '2026-12-01', rasi, kind: 'lao', time: '15:35' }).kind, 'thai');
  eq(g.stClean_({ date: '2026-12-01', rasi, kind: 'thai', time: '20:25' }).kind, 'lao');
  eq(g.stClean_({ date: '2026-12-01', rasi, kind: 'lao' }).kind, 'lao', 'ไม่มีเวลา = เชื่อชนิดที่ส่งมา');
  const v = [['h'], ['2026-12-01', '', '', '', '', '', '', '', '', 'thai', '15:45']];
  eq(g.stFindRow_(v, '2026-12-01', 'thai'), 2, 'ไทยทับไทยวันเดิม');
  eq(g.stFindRow_(v, '2026-12-01', 'lao'), -1, 'ลาวได้แถวใหม่ ไม่ทับไทย');
});

test('หลังบ้านไม่รับเวลาอื่น: 15:45 ใหม่ = ปฏิเสธ · แก้ดวงเก่าที่คงเวลาเดิม = ผ่าน', () => {
  const rows = [['h'], ['2026-11-16', '', '', '', '', '', '', '', '', 'thai', '15:45']];
  const g = loadGas(['gas/LotStar.gs'], {
    lotIso_: (v) => String(v).slice(0, 10), nowIso_: () => '2026-11-30T22:00:00+07:00',
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    sheetEnsure_: () => ({ getRange: () => ({ getValues: () => rows }), getLastRow: () => rows.length }),
    lotSetText_: () => {}
  });
  const rasi = charts[9].rasi;
  ok(!g.stSave_({ date: '2026-12-01', rasi, time: '15:45' }).ok, 'ดวงใหม่ 15:45 ไม่รับ');
  ok(g.stSave_({ date: '2026-12-01', rasi, time: '15:35' }).ok);
  ok(g.stSave_({ date: '2026-12-01', rasi, time: '20:25' }).ok);
  ok(g.stSave_({ date: '2026-11-16', rasi, time: '15:45', kind: 'thai' }).ok, 'แก้ดวงเก่าเวลาเดิม');
  ok(!g.stSave_({ date: '2026-12-01', rasi }).ok, 'ไม่มีเวลา ไม่รับ');
});

/* ---------- เทียบลัคนา + ดาวสัมพันธ์ เหมือนงวดไหน (7 ธ.ค. 69) ---------- */
test('ลัคนา: งวดมีดาว = จริง · ไม่มีดาว = ยืมวัน-เดือนเดียวกันของปีอื่น · รอยต่อไม่ยืม', () => {
  const ch = [
    { date: '2026-10-13', kind: 'lao', lagna: 0, rasi: [] }, { date: '2026-10-14', kind: 'lao', lagna: 0, rasi: [] },
    { date: '2026-10-15', kind: 'lao', lagna: 1, rasi: [] }, { date: '2026-10-19', kind: 'lao', lagna: 1, rasi: [] },
    { date: '2026-10-16', kind: 'thai', lagna: 10, rasi: [] }];
  eq(C.scLagnaOf_('lao', '2026-10-15', ch), { lagna: 1, est: false });
  eq(C.scLagnaOf_('lao', '2025-10-17', ch), { lagna: 1, est: true }, 'ระหว่าง 15 กับ 19 ลัคนาเดียวกัน');
  eq(C.scLagnaOf_('lao', '2025-10-14', ch), null, 'วันถัดไปลัคนาย้าย = รอยต่อ');
  eq(C.scLagnaOf_('lao', '2025-06-01', ch), null, 'ช่วงที่ไม่เคยส่งดาว');
  eq(C.scLagnaOf_('thai', '2024-10-16', ch), { lagna: 10, est: true }, 'ไทยไม่หยิบดาวลาว');
  const bk = C.scLagnaBook_('lao', ch, { '2026-10-15': ['1', '2', '3', '4'], '2025-10-17': ['1', '9', '9', '9'], '2025-06-01': ['0', '0', '0', '0'] });
  eq(bk.none, 1); eq(bk.groups[1].n, 2); eq(bk.groups[1].exact, 1); eq(bk.groups[1].hot[0], ['1']);
});

test('ดาวสัมพันธ์: เล็ง/กุม/จันทร์ตรีโกณ บอกว่าเหมือนงวดไหน · ไม่นับตัวเอง/งวดไม่มีผล', () => {
  const mk = (date, rasi) => ({ date, kind: 'lao', lagna: 0, rasi });
  const E = () => Array.from({ length: 12 }, () => []);
  const a = E(); a[0] = ['3']; a[6] = ['9']; a[4] = ['2'];
  const b = E(); b[0] = ['3']; b[6] = ['9'];
  const c = E(); c[1] = ['3']; c[7] = ['9'];
  const cur = mk('2026-12-07', a);
  const m = C.scRelMatches_('lao', cur, [mk('2026-11-01', b), mk('2026-11-02', c), mk('2026-11-03', b), cur],
    { '2026-11-01': ['1', '2', '3', '4'], '2026-11-02': ['5', '6', '7', '8'] });
  const le = m.find((x) => x.key === 'เล็ง 3-9');
  eq(le.label, 'เล็ง อังคาร(3) ↔ เกตุ(9)');
  eq(le.hits, [{ date: '2026-11-02', res: '5678' }, { date: '2026-11-01', res: '1234' }]);
  ok(m.some((x) => x.key === 'จันทร์ตรีโกณอังคาร(3)' && x.hits.length === 0));
});

test('Moved chart dates and 15:35', () => {
  const d = {date:'2026-12-17', kind:'lao'};
  PT.applyTime_(d,{text:'15:35',ok:true});
  eq([d.date,d.kind,PT.timeWarn_(d)],['2026-12-17','thai','']);
  eq(C.scNextDraw_('thai',new Date('2026-12-16T02:00Z')),'2026-12-17');
  eq(C.scNextDraw_('thai',new Date('2026-12-30T02:00Z')),'2027-01-02');
  eq(C.scNextDraw_('lao',new Date('2026-12-02T02:00Z')),'2026-12-03');
});

test('V2 degrees, special positions and legacy rows',()=>{
 const g=gas(), c={...charts[2],degrees:{0:['0','30'],2:['12.5',''],L:['24','15']},extra:'A'};
 const row=g.stRowOf_(g.stClean_(c)), back=g.stParse_(row);
 eq(back.degrees,c.degrees);eq(back.extra,'A');eq(g.stParse_(row.slice(0,11)).degrees,{});
 for(const pair of [['30',''],['-1','0'],['12','60'],['2.5','3']])throws(()=>g.stClean_({...c,degrees:{1:pair}}));
});

test('private photos round trip by kind, survive edits and never enter public lists',()=>{
 const g=gas(), rows=[[]],img='data:image/jpeg;base64,/9j/'+ 'A'.repeat(52000)
 const sh={getLastRow:()=>rows.length,getRange:(r,c,h,w)=>({getValues:()=>rows.slice(r-1,r-1+h).map(a=>a.slice(c-1,c-1+w))})}
 Object.assign(g,{sheetEnsure_:()=>sh,sheetIfExists_:()=>sh,LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
   prop_:k=>k==='STAR_VIEW_KEY'?'viewer':'owner',keyOk_:()=>false,
   lotSetText_:(_,r,c,[a])=>{ok(a.every(x=>String(x).length<50000));const old=rows[r-1]||[];rows[r-1]=old.slice(0,c-1).concat(a,old.slice(c-1+a.length))}})
 const chart={...charts[2],kind:'thai',time:'15:35',degrees:{L:['0','01']}}
 const read=(k,kind)=>g.stRoute_('starphotos',{k},{date:chart.date,kind})
 ok(g.stSave_({...chart,photos:{chart:img}}).ok)
 eq(read('owner','thai').photos.chart,img)
 ok(!read('viewer','thai').ok);ok(!read('bad','thai').ok);ok(!read('owner','lao').ok)
 ok(g.stSave_({...chart,photos:{extra:img}}).ok)
 ok(g.stSave_(chart).ok)
 eq(read('owner','thai').photos,{chart:img,extra:img})
 ok(g.stSave_({...chart,photos:{extra2:img}}).ok)
 eq(read('owner','thai').photos.extra2,img)
 ok(!JSON.stringify(g.stCharts_()).includes('base64'))
 const before=rows[1].slice(0,13)
 ok(!g.stRoute_('starattach',{k:'owner'},{date:chart.date,kind:'thai',photos:{chart:img}}).ok)
 rows[1]=before.slice()
 ok(g.stRoute_('starattach',{k:'owner'},{date:chart.date,kind:'thai',photos:{chart:img,extra:img},spots:[[1,5,9]]}).ok)
 eq(rows[1].slice(0,13),before)
 eq(g.stCharts_()[0].spots,[[1,5,9]])
 ok(!g.stRoute_('starattach',{k:'viewer'},{date:chart.date,kind:'thai',photos:{chart:img}}).ok)
 eq(g.stCharts_()[0].degrees,chart.degrees)
 throws(()=>g.stSave_({...chart,photos:{chart:'data:text/html,bad'}}))
})
