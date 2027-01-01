/* star-calc.js — สูตรแกะดาวปฏิทินโหร 100 ปี → เลขแยกหลัก (คำนวณล้วน เทสต์ใน node ได้)
   หลักการ: แต่ละ "วิธีค้น" ให้ชุดเลขพร้อมเหตุผล → รวมคะแนนแยกตำแหน่ง
            น้ำหนักของแต่ละวิธีในแต่ละหลัก = วัดจากของจริงย้อนหลัง (ดวงวันนั้น เทียบผลที่ออกวันนั้น)
            วิธีไหนเข้าหลักไหนบ่อย ก็ได้น้ำหนักหลักนั้นมาก — ยิ่งส่งรูปมาก ยิ่งแม่นตามของจริง
   เลข: 1 อาทิตย์ 2 จันทร์ 3 อังคาร 4 พุธ 5 พฤหัส 6 ศุกร์ 7 เสาร์ 8 ราหู 9 เกตุ 0 มฤตยู */
'use strict';

var SC_PL = { '1': 'อาทิตย์', '2': 'จันทร์', '3': 'อังคาร', '4': 'พุธ', '5': 'พฤหัส',
              '6': 'ศุกร์', '7': 'เสาร์', '8': 'ราหู', '9': 'เกตุ', '0': 'มฤตยู' };
var SC_RASI = ['เมษ', 'พฤษภ', 'เมถุน', 'กรกฎ', 'สิงห์', 'กันย์', 'ตุลย์', 'พิจิก', 'ธนู', 'มังกร', 'กุมภ์', 'มีน'];
/* เจ้าเรือน (ตำราไทย: กุมภ์ = ราหู) */
var SC_LORD = ['3', '6', '4', '2', '1', '4', '6', '3', '5', '7', '8', '5'];
/* เกษตร (อยู่บ้านตัวเอง) และ อุจ (กำลังสูงสุด) */
var SC_OWN = { '1': [4], '2': [3], '3': [0, 7], '4': [2, 5], '5': [8, 11], '6': [1, 6], '7': [9, 10], '8': [10] };
var SC_EXALT = { '1': 0, '2': 1, '3': 9, '4': 5, '5': 3, '6': 11, '7': 6, '8': 7 };
var SC_ENEMY = [['1', '5'], ['2', '5'], ['3', '6'], ['4', '8']];
var SC_DAY = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
var SC_ZOD = ['ชวด', 'ฉลู', 'ขาล', 'เถาะ', 'มะโรง', 'มะเส็ง', 'มะเมีย', 'มะแม', 'วอก', 'ระกา', 'จอ', 'กุน'];

/* หวยลาว ออก 20:30 (พุธ = กลางคืน) · หวยไทย ออก ~16:00 (พุธ = กลางวัน) */
var SC_KIND = {
  /* เจ้าของสั่ง 16 ต.ค. 69: ลาวคิดจาก 4 ตัวเหมือนไทย แล้วแยกบน/ล่างให้ชัด
     4 ตัว ABCD → บน = 3 ตัวบน BCD · 2 ตัวบน CD · ล่าง = 3 ตัวล่าง ABC · 2 ตัวล่าง AB (ตามตารางลาวพัฒนา "225-92") */
  lao: { name: 'หวยลาว', pos: ['พัน', 'ร้อย', 'สิบ', 'หน่วย'], night: true,
         tag: ['ล่าง', 'บน·ล่าง', 'บน·ล่าง', 'บน'],
         sets: [['4 ตัว', [0, 1, 2, 3]], ['3 ตัวบน', [1, 2, 3]], ['2 ตัวบน', [2, 3]], ['3 ตัวล่าง', [0, 1, 2]], ['2 ตัวล่าง', [0, 1]]] },
  thai: { name: 'หวยไทย', pos: ['พัน', 'ร้อย', 'สิบ', 'หน่วย', 'ล่างสิบ', 'ล่างหน่วย'], night: false,
          tag: ['บน', 'บน', 'บน', 'บน', 'ล่าง', 'ล่าง'],
          /* เจ้าของสั่ง 16 ต.ค. 69: หวยไทยคิดเฉพาะ 4 ตัวบน + 2 ตัวล่าง เท่านั้น */
          sets: [['4 ตัวบน', [0, 1, 2, 3]], ['3 ตัวบน', [1, 2, 3]], ['2 ตัวล่าง', [4, 5]]] }
};
/* กาลกิณีดับแรงที่หลักสิบ-หน่วย หลักร้อยยังโผล่ได้ (ตามตำรา "สูตรดับบน-ดับล่าง") */
var SC_KAL_POSW = { 'พัน': 0.4, 'ร้อย': 0.5, 'สิบ': 1, 'หน่วย': 1, 'ล่างสิบ': 1, 'ล่างหน่วย': 1 };

var SC_METHODS = [
  ['day', 'ดาวประจำวัน'], ['conj', 'ดาวกุมกัน'], ['lagna', 'ลัคนา'], ['moon', 'จันทร์จร'],
  ['power', 'ดาวมีกำลัง/ดาวย้าย'], ['center', 'เลขกลางดวง'], ['lunar', 'ข้างขึ้น-แรม'],
  ['date', 'เลขวันที่'], ['stat', 'สถิติหลักนี้'], ['prev', 'งวดก่อน'], ['rel', 'ตำแหน่งดาว']
];

/* ---------------- ตำแหน่งดาวตามแอปต้นทาง (ช่อง "สถานะดาว") ----------------
   เจ้าของสั่ง 19 ต.ค. 69: ใช้ทั้งลาวและไทย · ตำแหน่งให้แอปปฏิทินโหรเป็นคนบอก (เรากดเลขตาม) ไม่คิดตำแหน่งเอง
   ค่า = แรงตั้งต้นของตำแหน่งนั้น (+ = ดาวมีกำลัง · − = ดาวอ่อน) ส่วนว่าทั้งวิธีแม่นแค่ไหน ให้ระบบวัดจากผลจริงเอง (น้ำหนัก 'rel')
   ชื่อยาวต้องจับก่อนชื่อสั้น (นิจ อยู่ในคำ นิจจาภิมุข · ประ อยู่ในคำ ประกิณโชค) */
var SC_STAT = [
  ['เกษตร', 0.8], ['มหาจักร', 0.8], ['มหาอุจจ์', 1], ['นิจ', -0.4], ['ประ', -0.4], ['ราชาโชค', 0.8],
  ['อุจจาวิลาส', 0.9], ['เทวีโชค', 0.7], ['จุลจักร', 0.6], ['อุจจาภิมุข', 0.7], ['ประกิณโชค', 0.6],
  ['จตุสดัย', 0.6], ['นิจจาภิมุข', -0.3]
];
var SC_STAT_NAMES = SC_STAT.map(function (x) { return x[0]; });

/** "ดาวเกษตร 2,6 นิจ 1" → { 'เกษตร': ['2','6'], 'นิจ': ['1'], _rest: '' } (ข้อความที่ไม่รู้จักเก็บใน _rest) */
function scStatParse_(s) {
  var m = {}, rest = String(s || '');
  SC_STAT_NAMES.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (n) {
    var re = new RegExp('(?:ดาว)?' + n + '[ :]*([0-9][0-9 ,]*)');
    var hit = rest.match(re);
    if (!hit) return;
    m[n] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].filter(function (x) { return hit[1].indexOf(x) >= 0; });
    rest = rest.replace(hit[0], ' ');
  });
  m._rest = rest.replace(/\s+/g, ' ').trim();
  return m;
}

/** ความสัมพันธ์ของดาวที่มีตำแหน่ง
 *  good/weak = [{d, names[], w}] · links = ดาวมีกำลังสองดวงที่ กุม/เล็ง/ตรีโกณ กัน หรือจับดาววัน/ลัคนา */
function scStatRel_(chart, dayStar) {
  var m = scStatParse_(chart.special), per = {}, loc = scLoc_(chart);
  SC_STAT.forEach(function (st) {
    (m[st[0]] || []).forEach(function (d) {
      if (!per[d]) per[d] = { d: d, names: [], w: 0 };
      per[d].names.push(st[0]); per[d].w += st[1];
    });
  });
  var all = Object.keys(per).map(function (d) { return per[d]; });
  var good = all.filter(function (x) { return x.w > 0; }), weak = all.filter(function (x) { return x.w < 0; });
  var links = [], i, j;
  var REL = { 0: ['กุม', 0.5], 6: ['เล็ง', 0.4], 4: ['ตรีโกณ', 0.3], 8: ['ตรีโกณ', 0.3] };
  for (i = 0; i < good.length; i++) {
    for (j = i + 1; j < good.length; j++) {
      var a = good[i].d, b = good[j].d;
      if (loc[a] === undefined || loc[b] === undefined) continue;
      var r = REL[(loc[b] - loc[a] + 12) % 12];
      if (r) links.push({ a: a, b: b, kind: r[0], w: r[1],
                          why: SC_PL[a] + '(' + good[i].names.join('/') + ') ' + r[0] + ' ' + SC_PL[b] + '(' + good[j].names.join('/') + ')' });
    }
  }
  good.forEach(function (g) {
    if (dayStar && g.d === dayStar) links.push({ a: g.d, b: g.d, kind: 'ดาววัน', w: 0.5, why: 'ดาววัน ' + SC_PL[g.d] + ' ได้ตำแหน่ง' + g.names.join('/') });
    else if (dayStar && loc[g.d] !== undefined && loc[g.d] === loc[dayStar]) {
      links.push({ a: g.d, b: dayStar, kind: 'กุมดาววัน', w: 0.4, why: SC_PL[g.d] + '(' + g.names.join('/') + ') กุมดาววัน ' + SC_PL[dayStar] });
    }
    if (chart.lagna >= 0 && loc[g.d] === chart.lagna) links.push({ a: g.d, b: g.d, kind: 'กุมลัคนา', w: 0.5, why: SC_PL[g.d] + '(' + g.names.join('/') + ') อยู่กับลัคนา' });
  });
  return { good: good, weak: weak, links: links };
}

/** คู่เลขจากดาวที่สัมพันธ์กัน (ทั้ง 2 ทาง) เรียงแรงสุดก่อน — โชว์เป็นคู่ให้จับ */
function scStatPairs_(rel) {
  var w = {}, why = {};
  rel.links.forEach(function (l) {
    if (l.a === l.b) return;
    [l.a + l.b, l.b + l.a].forEach(function (n) { w[n] = (w[n] || 0) + l.w; (why[n] = why[n] || []).push(l.kind); });
  });
  return Object.keys(w).sort(function (a, b) { return w[b] - w[a] || (a < b ? -1 : 1); })
    .map(function (n) { return { n: n, w: Math.round(w[n] * 100) / 100, why: why[n] }; });
}

/* ---------------- วันที่ ---------------- */
function scYmd_(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? [+m[1], +m[2], +m[3]] : null; }
function scWd_(iso) { var a = scYmd_(iso); return new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay(); }
function scJdn_(iso) {
  var a = scYmd_(iso), y = a[0], m = a[1], d = a[2];
  var k = Math.floor((14 - m) / 12), y2 = y + 4800 - k, m2 = m + 12 * k - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}
function scAddDays_(iso, n) {
  var a = scYmd_(iso), t = new Date(Date.UTC(a[0], a[1] - 1, a[2] + n));
  return t.toISOString().slice(0, 10);
}
/** นักษัตรประจำวัน (ปฏิทินจีน) — 0 = ชวด · เทียบแล้ว 1 ม.ค. 2000 = วันมะเมีย */
function scDayBranch_(iso) { return ((scJdn_(iso) + 49) % 60) % 12; }

/** จันทรคติโดยประมาณ (ยึด 12 ต.ค. 2569 = ขึ้น 1 ค่ำ เดือน 11 จากรูปเจ้าของ) — แก้เองได้ในหน้าแอป */
function scLunarGuess_(iso) {
  var SYN = 29.530588, age = (scJdn_(iso) - scJdn_('2026-10-12')) % SYN;
  var months = Math.floor((scJdn_(iso) - scJdn_('2026-10-12')) / SYN);
  if (age < 0) age += SYN;
  var month = ((11 - 1 + months) % 12 + 12) % 12 + 1;
  if (age < 14.77) return { side: 'ขึ้น', day: Math.floor(age) + 1, month: month };
  return { side: 'แรม', day: Math.min(15, Math.round(age - 15) + 1), month: month };
}
function scLunarParse_(s) {
  var t = String(s || '').replace(/[๐-๙]/g, function (c) { return String(c.charCodeAt(0) - 0x0E50); });
  var m = /(ขึ้น|แรม)\s*(\d+)\s*ค่ำ(?:\s*เดือน\s*(\d+))?/.exec(t);
  return m ? { side: m[1], day: +m[2], month: m[3] ? +m[3] : 0 } : null;
}
function scLunarText_(l) { return l ? (l.side + ' ' + l.day + ' ค่ำ' + (l.month ? ' เดือน ' + l.month : '')) : ''; }

/* ---------------- ดาวประจำวัน / เลขเสียตามวัน ---------------- */
function scDayStar_(wd, night) { return (wd === 3 && night) ? '8' : String(wd + 1); }
function scKalakini_(wd, night) { return ['6', '1', '2', night ? '5' : '3', '8', '7', '4'][wd]; }
/** แนวโน้มคู่/คี่ตามวัน (ตารางในสูตร) */
function scParity_(wd) {
  if (wd === 0 || wd === 2) return { kind: 'คี่', fav: ['1', '3', '5', '9'], text: 'วัน' + SC_DAY[wd] + ' เด่นเลขคี่' };
  if (wd === 1 || wd === 3 || wd === 5) return { kind: 'คู่', fav: ['2', '4', '6', '8'], text: 'วัน' + SC_DAY[wd] + ' เด่นเลขคู่' };
  if (wd === 4) return { kind: 'ผสม', fav: ['5', '4', '7'], text: 'วันพฤหัสบดี ผสม เด่น 5 4 7' };
  return { kind: 'คี่', fav: ['7', '3', '8'], text: 'วันเสาร์ เลขแรง เด่น 7 3 8' };
}

/* ---------------- ผลหวย → เลขแยกหลัก ---------------- */
function scDigits_(kind, row) {
  if (!row) return null;
  var s = kind === 'thai' ? String(row[1] || '') + String(row[2] || '') : String(row[1] || '');
  var n = SC_KIND[kind].pos.length;
  if (!new RegExp('^\\d{' + n + '}$').test(s)) return null;
  return s.split('');
}
function scResultMap_(kind, rows) {
  var m = {};
  (rows || []).forEach(function (r) { var d = scDigits_(kind, r); if (d) m[r[0]] = d; });
  return m;
}

/* ---------------- ตำแหน่งดาว ---------------- */
function scLoc_(chart) {
  var loc = {};
  (chart.rasi || []).forEach(function (cell, i) { (cell || []).forEach(function (d) { loc[String(d)] = i; }); });
  return loc;
}
function scNames_(list) { return list.map(function (d) { return SC_PL[d] + '(' + d + ')'; }).join(' '); }

/** ตัวสะสมคะแนน {digit: {s, why:[]}} */
function scBag_() {
  var b = {};
  return {
    add: function (d, s, why) {
      d = String(d); if (!/^[0-9]$/.test(d)) return;
      if (!b[d]) b[d] = { s: 0, why: [] };
      b[d].s += s; if (why && b[d].why.indexOf(why) < 0) b[d].why.push(why);
    },
    out: b
  };
}

/* ---------------- วิธีค้น (ไม่ผูกตำแหน่ง) ---------------- */
function scMethods_(ctx) {
  var ch = ctx.chart, loc = scLoc_(ch), res = {}, i;
  var cells = ch.rasi || [];
  function M(k) { res[k] = scBag_(); return res[k]; }

  /* 1) ดาวประจำวัน + ดาวที่กุม/เล็ง/ตรีโกณ กับดาววัน */
  var b = M('day'), D = ctx.dayStar;
  b.add(D, 1, 'เลขดาวประจำวัน' + SC_DAY[ctx.wd] + (ctx.wd === 3 && ctx.night ? 'กลางคืน (ราหู)' : '') + ' = ' + D);
  if (loc[D] !== undefined) {
    var r0 = loc[D];
    (cells[r0] || []).forEach(function (x) { if (x !== D) b.add(x, 0.8, SC_PL[x] + ' กุมดาววัน (' + SC_PL[D] + ') ใน' + SC_RASI[r0]); });
    (cells[(r0 + 6) % 12] || []).forEach(function (x) { b.add(x, 0.6, SC_PL[x] + ' เล็งดาววัน จาก' + SC_RASI[(r0 + 6) % 12]); });
    [4, 8].forEach(function (k) {
      (cells[(r0 + k) % 12] || []).forEach(function (x) { b.add(x, 0.4, SC_PL[x] + ' ตรีโกณดาววัน (' + SC_RASI[(r0 + k) % 12] + ')'); });
    });
  }

  /* 2) ดาวกุมกัน — เรือนเดียวกันมีหลายดวง พลังเบิ้ล */
  b = M('conj');
  cells.forEach(function (cell, r) {
    if ((cell || []).length < 2) return;
    cell.forEach(function (x) { b.add(x, 0.4 * (cell.length - 1), 'กุมกันใน' + SC_RASI[r] + ': ' + scNames_(cell)); });
  });

  /* 3) ลัคนา */
  b = M('lagna');
  if (ch.lagna >= 0) {
    var L = ch.lagna;
    b.add(SC_LORD[L], 0.8, 'เจ้าเรือนลัคนา' + SC_RASI[L] + ' = ' + SC_PL[SC_LORD[L]]);
    (cells[L] || []).forEach(function (x) { b.add(x, 1, SC_PL[x] + ' อยู่กับลัคนา (' + SC_RASI[L] + ')'); });
    (cells[(L + 6) % 12] || []).forEach(function (x) { b.add(x, 0.4, SC_PL[x] + ' เล็งลัคนา'); });
    b.add((L + 1) % 10, 0.5, 'ลัคนาราศีที่ ' + (L + 1));
  }

  /* 4) จันทร์จร — ดาวเร็วสุด เปลี่ยนทุก 2 วัน */
  b = M('moon');
  if (loc['2'] !== undefined) {
    var mr = loc['2'];
    b.add((mr + 1) % 10, 0.7, 'จันทร์อยู่ราศีที่ ' + (mr + 1) + ' (' + SC_RASI[mr] + ')');
    b.add(SC_LORD[mr], 0.6, 'เจ้าเรือนที่จันทร์อยู่ = ' + SC_PL[SC_LORD[mr]]);
    (cells[mr] || []).forEach(function (x) { if (x !== '2') b.add(x, 0.8, SC_PL[x] + ' กุมจันทร์ใน' + SC_RASI[mr]); });
    (cells[(mr + 6) % 12] || []).forEach(function (x) { b.add(x, 0.5, SC_PL[x] + ' เล็งจันทร์'); });
  }

  /* 5) ดาวมีกำลัง (อุจ/เกษตร) + ดาวย้ายวันนี้ */
  b = M('power');
  Object.keys(loc).forEach(function (d) {
    if (SC_EXALT[d] === loc[d]) b.add(d, 0.9, SC_PL[d] + ' อุจ (กำลังสูงสุด) ใน' + SC_RASI[loc[d]]);
    if (SC_OWN[d] && SC_OWN[d].indexOf(loc[d]) >= 0) b.add(d, 0.6, SC_PL[d] + ' เกษตร (อยู่บ้านตัวเอง) ใน' + SC_RASI[loc[d]]);
  });
  var mv = String(ch.moved || '');
  Object.keys(SC_PL).forEach(function (d) {
    if (mv.indexOf(SC_PL[d]) >= 0) b.add(d, 1, SC_PL[d] + ' ย้ายราศีวันนี้');
  });

  /* 6) เลขกลางดวง เช่น 27/24 */
  b = M('center');
  var cm = /^(\d+)\/(\d+)$/.exec(String(ch.center || ''));
  if (cm) {
    var A = +cm[1], B = +cm[2];
    String(A).split('').forEach(function (x) { b.add(x, 0.5, 'เลขกลางดวงบน ' + A); });
    String(B).split('').forEach(function (x) { b.add(x, 0.5, 'เลขกลางดวงล่าง ' + B); });
    b.add((A + B) % 10, 0.8, 'กลางดวง ' + A + '+' + B + ' = ' + (A + B));
    b.add(Math.abs(A - B) % 10, 0.5, 'กลางดวง ' + A + '−' + B + ' = ' + Math.abs(A - B));
  }

  /* 7) ข้างขึ้น-แรม */
  b = M('lunar');
  var lu = ctx.lunar;
  if (lu) {
    b.add(lu.day % 10, 1, lu.side + ' ' + lu.day + ' ค่ำ');
    if (lu.day >= 10) b.add(Math.floor(lu.day / 10) + lu.day % 10, 0.5, 'ผลรวมค่ำ ' + lu.day);
    if (lu.month) b.add(lu.month % 10, 0.5, 'เดือน ' + lu.month + ' จันทรคติ');
  }

  /* 8) เลขวันที่ (วันออก) */
  b = M('date');
  var ymd = scYmd_(ctx.iso), dd = ymd[2], mm = ymd[1], be = ymd[0] + 543;
  b.add(dd % 10, 0.8, 'วันที่ ' + dd);
  if (dd >= 10) b.add(Math.floor(dd / 10), 0.4, 'วันที่ ' + dd);
  b.add((dd + mm) % 10, 0.6, 'วัน+เดือน ' + dd + '+' + mm);
  var sum = String(dd) + mm + be, t = 0;
  for (i = 0; i < sum.length; i++) t += +sum[i];
  b.add(t % 10, 0.5, 'ผลรวมเลข ' + dd + '/' + mm + '/' + be + ' = ' + t);

  /* 9) ตำแหน่งดาวตามแอป + ความสัมพันธ์ระหว่างกัน (ดาวอ่อน นิจ/ประ ไปอยู่เลขเสีย) */
  b = M('rel');
  var rel = scStatRel_(ch, D);
  rel.good.forEach(function (g) {
    b.add(g.d, g.w, SC_PL[g.d] + ' ' + g.names.join(' + '));
    if (g.names.length >= 2) b.add(g.d, 0.3, SC_PL[g.d] + ' ได้ ' + g.names.length + ' ตำแหน่งดีซ้อน');
  });
  rel.links.forEach(function (l) {
    b.add(l.a, l.w, l.why);
    if (l.b !== l.a) b.add(l.b, l.w, l.why);
  });
  if (rel.good.length >= 2) {
    var gs = 0; rel.good.forEach(function (g) { gs += +g.d; });
    b.add(gs % 10, 0.5, 'ผลรวมดาวมีกำลัง ' + rel.good.map(function (g) { return g.d; }).join('+') + ' = ' + gs);
  }

  var out = {};
  Object.keys(res).forEach(function (k) { out[k] = res[k].out; });
  return out;
}

/* ---------------- วิธีค้นที่ผูกตำแหน่ง (สถิติ / งวดก่อน) ---------------- */
function scPosMethods_(kind, iso, results) {
  var dates = Object.keys(results).filter(function (d) { return d < iso; }).sort();
  var npos = SC_KIND[kind].pos.length, stat = [], prev = [], p;
  var last30 = dates.slice(-30), last = dates.length ? results[dates[dates.length - 1]] : null;
  for (p = 0; p < npos; p++) {
    var cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    last30.forEach(function (d) { cnt[+results[d][p]]++; });
    var order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(function (a, b) { return cnt[b] - cnt[a] || a - b; });
    var sb = scBag_();
    if (last30.length >= 8) {
      [1, 0.7, 0.5].forEach(function (s, k) {
        sb.add(order[k], s, 'หลักนี้ออกบ่อย ' + cnt[order[k]] + '/' + last30.length + ' งวดหลัง');
      });
    }
    stat.push(sb.out);
    var pb = scBag_();
    if (last) {
      pb.add(last[p], 1, 'งวดก่อนหลักนี้ออก ' + last[p]);
      last.forEach(function (x, q) { if (q !== p) pb.add(x, 0.3, 'อยู่ในเลขงวดก่อน ' + last.join('')); });
    }
    prev.push(pb.out);
  }
  return { stat: stat, prev: prev };
}

/* ---------------- บริบทของงวด ---------------- */
/** จันทรคติของวันออก: ดวงวันเดียวกัน = ใช้ตามรูป · ดวงคนละวัน = เลื่อนตามจำนวนวัน
    (ของเดิมใช้ค่ำของวันดวง ทายวันถัดไปเลยผิดไป 1 ค่ำ) — เทียบค่าเดาของ 2 วัน แล้วแก้ส่วนต่างด้วยค่าจริงในรูป */
function scLunarFor_(chart, iso) {
  var p = scLunarParse_(chart.lunar);
  if (!p) return scLunarGuess_(iso);
  if (!chart.date || chart.date === iso) return p;
  var gc = scLunarGuess_(chart.date), gi = scLunarGuess_(iso);
  var corr = gc.side === p.side ? p.day - gc.day : 0;
  var month = p.month ? ((p.month - 1 + ((gi.month - gc.month) % 12 + 12) % 12) % 12) + 1 : gi.month;
  return { side: gi.side, day: Math.max(1, Math.min(15, gi.day + (gi.side === gc.side ? corr : 0))), month: month };
}

function scCtx_(kind, chart, iso, results) {
  var wd = scWd_(iso), night = SC_KIND[kind].night;
  var lunar = scLunarFor_(chart, iso);
  return { kind: kind, chart: chart, iso: iso, wd: wd, night: night, lunar: lunar,
           dayStar: scDayStar_(wd, night), results: results || {} };
}

/** คะแนนของทุกวิธีในทุกตำแหน่ง → {k: [ {digit:{s,why}} x npos ]} */
function scAllMethods_(ctx) {
  var free = scMethods_(ctx), pm = scPosMethods_(ctx.kind, ctx.iso, ctx.results);
  var npos = SC_KIND[ctx.kind].pos.length, out = {};
  Object.keys(free).forEach(function (k) {
    out[k] = []; for (var p = 0; p < npos; p++) out[k].push(free[k]);
  });
  out.stat = pm.stat; out.prev = pm.prev;
  return out;
}

/* ---------------- เลขเสีย ---------------- */
function scDead_(ctx) {
  var dead = [], loc = scLoc_(ctx.chart);
  var K = scKalakini_(ctx.wd, ctx.night);
  dead.push({ d: K, w: 1.2, why: 'กาลกิณีวัน' + SC_DAY[ctx.wd] + (ctx.wd === 3 ? (ctx.night ? 'กลางคืน' : 'กลางวัน') : '') + ' (' + SC_PL[K] + ')', kal: true });
  SC_ENEMY.forEach(function (pr) {
    if (loc[pr[0]] !== undefined && loc[pr[0]] === loc[pr[1]]) {
      var w = 'คู่ศัตรู ' + pr.join('-') + ' อยู่เรือนเดียวกัน (' + SC_RASI[loc[pr[0]]] + ')';
      dead.push({ d: pr[0], w: 0.4, why: w }); dead.push({ d: pr[1], w: 0.4, why: w });
    }
  });
  var br = scDayBranch_(ctx.iso), cl = (br + 6) % 12;
  var zn = cl + 1, zd = String(zn % 10);   /* ชวด 1 … ระกา 10 จอ 11 กุน 12 → ใช้หลักหน่วย (0/1/2) */
  dead.push({ d: zd, w: 0.5, why: 'วัน' + SC_ZOD[br] + ' ชง' + SC_ZOD[cl] + ' (' + SC_ZOD[cl] + ' = ลำดับ ' + zn + (zn >= 10 ? ' → เลข ' + zd : '') + ')' });
  scStatRel_(ctx.chart, ctx.dayStar).weak.forEach(function (x) {
    dead.push({ d: x.d, w: -x.w, why: SC_PL[x.d] + ' ' + x.names.join(' + ') + ' (ดาวอ่อนกำลัง)' });
  });
  return dead;
}

/* ---------------- น้ำหนักจากของจริง ---------------- */
/**
 * วัดว่าแต่ละวิธีเข้าแต่ละหลักแค่ไหน จากดวงที่มีผลออกวันเดียวกัน (ก่อน untilIso)
 * w = (คะแนนที่ตกตรงเลขจริง + 1) / (คะแนนที่คาดว่าจะตกถ้าสุ่ม + 1) · 1 = เท่าสุ่ม
 */
function scAccNew_(kind) {
  var npos = SC_KIND[kind].pos.length, acc = { n: 0, m: {} };
  SC_METHODS.forEach(function (m) { acc.m[m[0]] = []; for (var p = 0; p < npos; p++) acc.m[m[0]].push({ hit: 0, exp: 0, top: 0, k: 0 }); });
  return acc;
}
/** เติมผลของดวง 1 ใบเข้าตัวสะสม */
function scAccAdd_(acc, kind, c, results) {
  var real = results[c.date], npos = SC_KIND[kind].pos.length;
  acc.n++;
  var all = scAllMethods_(scCtx_(kind, c, c.date, results));
  SC_METHODS.forEach(function (m) {
    for (var p = 0; p < npos; p++) {
      var bag = all[m[0]][p] || {}, tot = 0, best = null;
      Object.keys(bag).forEach(function (d) { tot += bag[d].s; if (!best || bag[d].s > bag[best].s) best = d; });
      var a = acc.m[m[0]][p];
      a.hit += bag[real[p]] ? bag[real[p]].s : 0;
      a.exp += tot / 10;
      if (best !== null) { a.k++; if (best === real[p]) a.top++; }
    }
  });
}
function scAccOut_(acc) {
  var w = {};
  SC_METHODS.forEach(function (m) {
    w[m[0]] = acc.m[m[0]].map(function (a) {
      var v = (a.hit + 1) / (a.exp + 1);
      return { w: Math.max(0.3, Math.min(3, v)), hit: a.hit, exp: a.exp, top: a.top, k: a.k };
    });
  });
  return { n: acc.n, w: w };
}
/** ดวงที่ใช้วัดได้ (ชนิดตรง + มีผลวันนั้น) เรียงเก่า→ใหม่ */
function scGraded_(kind, charts, results) {
  return (charts || []).filter(function (c) { return scFits_(c, kind) && results[c.date]; })
    .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
}

function scWeights_(kind, charts, results, untilIso) {
  var acc = scAccNew_(kind);
  scGraded_(kind, charts, results).forEach(function (c) {
    if (untilIso && c.date >= untilIso) return;
    scAccAdd_(acc, kind, c, results);
  });
  return scAccOut_(acc);
}

/** น้ำหนัก "ณ ก่อนวันนั้น" ของทุกดวง ในรอบเดียว — ของเดิมคิดใหม่จากศูนย์ทุกดวง (ช้าแบบกำลังสอง ร้อยดวงมือถือค้าง)
    คืน { date: weights } โดยดวงวันเดียวกันใช้น้ำหนักชุดเดียวกัน (ไม่เห็นผลของกันและกัน) */
function scWeightsSeq_(kind, charts, results) {
  var acc = scAccNew_(kind), out = {}, list = scGraded_(kind, charts, results), i = 0;
  while (i < list.length) {
    var d = list[i].date;
    out[d] = scAccOut_(acc);
    var j = i;
    while (j < list.length && list[j].date === d) { scAccAdd_(acc, kind, list[j], results); j++; }
    i = j;
  }
  return out;
}

/* ---------------- ทำนาย ---------------- */
function scPredict_(kind, chart, iso, results, weights) {
  var ctx = scCtx_(kind, chart, iso, results);
  var all = scAllMethods_(ctx), K = SC_KIND[kind], npos = K.pos.length;
  var dead = scDead_(ctx), par = scParity_(ctx.wd);
  var pos = [], p;
  for (p = 0; p < npos; p++) {
    var sc = [], d;
    for (d = 0; d < 10; d++) sc.push({ d: String(d), s: 0, plus: [], minus: [] });
    SC_METHODS.forEach(function (m) {
      var bag = all[m[0]][p] || {}, wt = weights ? weights.w[m[0]][p].w : 1;
      Object.keys(bag).forEach(function (x) {
        var v = bag[x].s * wt;
        sc[+x].s += v;
        sc[+x].plus.push({ m: m[1], v: Math.round(v * 100) / 100, why: bag[x].why });
      });
    });
    par.fav.forEach(function (x) { sc[+x].s += 0.25; sc[+x].plus.push({ m: 'คู่/คี่ตามวัน', v: 0.25, why: [par.text] }); });
    dead.forEach(function (x) {
      var v = x.w * (x.kal ? (SC_KAL_POSW[K.pos[p]] || 1) : 1);
      sc[+x.d].s -= v; sc[+x.d].minus.push({ v: Math.round(v * 100) / 100, why: x.why });
    });
    var rank = sc.slice().sort(function (a, b) { return b.s - a.s || a.d - b.d; });
    pos.push({ name: K.pos[p], rank: rank, top: rank.slice(0, 3), closed: rank.slice(-2).map(function (x) { return x.d; }) });
  }

  /* เลขชุดตามประเภทรางวัล: เอา 3 อันดับแรกของแต่ละหลักมาไขว้ เรียงด้วยคะแนนรวม */
  var sets = K.sets.map(function (st) {
    var idx = st[1], combos = [{ n: '', s: 0 }];
    idx.forEach(function (pi) {
      var nx = [];
      combos.forEach(function (c) { pos[pi].rank.slice(0, idx.length >= 3 ? 2 : 3).forEach(function (r) { nx.push({ n: c.n + r.d, s: c.s + r.s }); }); });
      combos = nx;
    });
    /* เลขซ้ำในชุด (เบิ้ล/ตอง) ลดคะแนน — ยกเว้นวันที่ดวงชี้ว่าเบิ้ลแรง ค่อยให้ขึ้นเอง */
    combos.forEach(function (c) {
      var same = c.n.length - new Set(c.n.split('')).size;
      if (same) c.s *= Math.pow(0.6, same);
    });
    combos.sort(function (a, b) { return b.s - a.s; });
    return { name: st[0], list: combos.slice(0, 6).map(function (c) { return c.n; }) };
  });

  /* เลขวิ่ง = รวมคะแนนทุกหลัก */
  var tot = []; for (p = 0; p < 10; p++) tot.push({ d: String(p), s: 0 });
  pos.forEach(function (ps) { ps.rank.forEach(function (r) { tot[+r.d].s += r.s; }); });
  tot.sort(function (a, b) { return b.s - a.s; });
  var run = tot.slice(0, 2).map(function (x) { return x.d; });

  /* เบิ้ล / ตอง / หาม */
  var loc = scLoc_(chart), cells = chart.rasi || [], dbl = 0, dblWhy = [];
  var maxConj = 0; cells.forEach(function (c) { maxConj = Math.max(maxConj, (c || []).length); });
  if (maxConj >= 3) { dbl++; dblWhy.push('มีเรือนที่ดาวกุมกัน ' + maxConj + ' ดวง'); }
  if (ctx.lunar && (ctx.lunar.day === 15 || ctx.lunar.day === 8 || (ctx.lunar.side === 'แรม' && ctx.lunar.day === 14))) {
    dbl++; dblWhy.push('ตรงวันพระ (' + scLunarText_(ctx.lunar) + ')');
  }
  if (ctx.wd === 4 || ctx.wd === 6) { dbl++; dblWhy.push('วัน' + SC_DAY[ctx.wd] + ' มักมีเบิ้ลแฝง'); }
  var dRate = scDoubleRate_(kind, results, iso);
  if (dRate.n >= 10 && dRate.rate >= 0.15) { dbl++; dblWhy.push('เบิ้ลออก ' + dRate.hit + '/' + dRate.n + ' งวดหลัง'); }
  var hams = [];
  for (var r = 0; r < 6; r++) {
    var A = cells[r] || [], B = cells[r + 6] || [];
    if (!A.length || !B.length) continue;
    A.concat(B).forEach(function (x) { if (x !== ctx.dayStar && hams.indexOf(x + ctx.dayStar + x) < 0) hams.push(x + ctx.dayStar + x); });
  }
  var sTot = {}; tot.forEach(function (x) { sTot[x.d] = x.s; });
  hams.sort(function (a, b) { return sTot[b[0]] - sTot[a[0]]; });

  return {
    kind: kind, iso: iso, chartDate: chart.date, wd: ctx.wd, dayStar: ctx.dayStar, lunar: ctx.lunar,
    pos: pos, sets: sets, run: run, dead: dead, parity: par,
    dbl: { level: dbl >= 3 ? 'สูง' : (dbl === 2 ? 'กลาง' : 'ต่ำ'), why: dblWhy,
           list: run.map(function (x) { return x + x; }), tong: dbl >= 3 ? run[0] + run[0] + run[0] : '' },
    hams: hams.slice(0, 4), methods: all,
    relPairs: scStatPairs_(scStatRel_(chart, ctx.dayStar)).slice(0, 6)
  };
}

function scDoubleRate_(kind, results, iso) {
  /* เบิ้ลวัดที่ชุด 2 ตัว (ลาว 2 ตัวบน · ไทย 2 ตัวล่าง) */
  var idx = SC_KIND[kind].sets.filter(function (x) { return x[1].length === 2; })[0][1];
  var dates = Object.keys(results).filter(function (d) { return d < iso; }).sort().slice(-30), hit = 0;
  dates.forEach(function (d) { if (results[d][idx[0]] === results[d][idx[1]]) hit++; });
  return { n: dates.length, hit: hit, rate: dates.length ? hit / dates.length : 0 };
}

/** วัดย้อนหลังแบบไม่โกง: ทายดวงวันไหน ใช้น้ำหนักจากดวงก่อนวันนั้นเท่านั้น */
function scBeforeClose_(kind, charts) {
  var byDay = Object.create(null);
  (charts || []).forEach(function(c) {
    if (!scFits_(c, kind) || !/(Z|[+-]\d\d:\d\d)$/.test(c.saved || '')) return;
    var at = Date.parse(c.saved);
    var close = Date.parse(c.date + (kind === 'thai' ? 'T15:30' : 'T20:30') + ':00+07:00');
    if (at < close && (!byDay[c.date] || at < Date.parse(byDay[c.date].saved))) byDay[c.date] = c;
  });
  return Object.keys(byDay).sort().map(function(d){return byDay[d];});
}

function scBacktest_(kind, charts, results) {
  var npos = SC_KIND[kind].pos.length, rows = [], top1 = 0, top3 = 0, cnt = 0;
  var seq = scWeightsSeq_(kind, charts, results);
  scGraded_(kind, charts, results).forEach(function (c) {
    var real = results[c.date];
    var w = seq[c.date];
    var pr = scPredict_(kind, c, c.date, results, w);
    var marks = [];
    for (var p = 0; p < npos; p++) {
      var t = pr.pos[p].top.map(function (x) { return x.d; });
      var m = t[0] === real[p] ? 1 : (t.indexOf(real[p]) >= 0 ? 3 : 0);
      if (m === 1) top1++;
      if (m) top3++;
      cnt++;
      marks.push({ real: real[p], top: t, m: m });
    }
    var setHits = pr.sets.map(function (s) {
      var want = SC_KIND[kind].sets.filter(function (x) { return x[0] === s.name; })[0][1].map(function (i) { return real[i]; }).join('');
      return { name: s.name, want: want, hit: s.list.indexOf(want) >= 0 };
    });
    rows.push({ date: c.date, chart: c, pr: pr, w: w, real: real.join(''), marks: marks, sets: setHits, run: pr.run,
                runHit: pr.run.some(function (x) { return real.indexOf(x) >= 0; }) });
  });
  return { rows: rows, top1: top1, top3: top3, n: cnt };
}

/* ---------------- สถิติผลล้วน (ไม่ใช้ดวง) ---------------- */
function scStats_(kind, results, lastN) {
  var dates = Object.keys(results).sort();
  var use = lastN ? dates.slice(-lastN) : dates;
  var K = SC_KIND[kind], out = [];
  K.pos.forEach(function (name, p) {
    var cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], gap = [];
    use.forEach(function (d) { cnt[+results[d][p]]++; });
    for (var x = 0; x < 10; x++) {
      var g = -1;
      for (var i = dates.length - 1; i >= 0; i--) if (results[dates[i]][p] === String(x)) { g = dates.length - 1 - i; break; }
      gap.push(g < 0 ? dates.length : g);
    }
    var order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(function (a, b) { return cnt[b] - cnt[a] || a - b; });
    var even = 0; use.forEach(function (d) { if (+results[d][p] % 2 === 0) even++; });
    /* เด่น = ออกบ่อยสุด 3 อันดับ (นับเสมอกันด้วย) และต้องมากกว่าค่าเฉลี่ย
       ดับ = ออกน้อยสุด (เสมอกันได้หมดทุกตัว) และต้องน้อยกว่าค่าเฉลี่ย
       ของเดิมตัดที่ 3 ตัวพอดี — ช่วง 10 งวดมีเลข 0 ครั้งหลายตัว แต่โชว์ดับแค่ 3 ตัวแบบสุ่ม (เจ้าของทักจากจอจริง) */
    var avg = use.length / 10, third = cnt[order[Math.min(2, 9)]], mn = cnt[order[9]];
    var hot = order.filter(function (x) { return cnt[x] >= third && cnt[x] > avg; });
    var cold = order.filter(function (x) { return cnt[x] === mn && cnt[x] < avg; }).sort(function (a, b) { return a - b; });
    out.push({ name: name, cnt: cnt, gap: gap, hot: hot, cold: cold, even: even, n: use.length });
  });
  var sets = K.sets.map(function (st) {
    var dbl = 0, idx = st[1];
    use.forEach(function (d) {
      var r = results[d], seen = {}, rep = false;
      idx.forEach(function (i) { if (seen[r[i]]) rep = true; seen[r[i]] = 1; });
      if (rep) dbl++;
    });
    return { name: st[0], dbl: dbl };
  });
  return { n: use.length, total: dates.length, pos: out, sets: sets, from: use[0] || '', to: use[use.length - 1] || '' };
}

/** วันหวยออกงวดถัดไปนับจากวันนี้ (ลาว จ-ศ ก่อน 20:30 · ไทย 1/16 ก่อน 16:00) */
function scNextDraw_(kind, now) {
  var t = now || new Date();
  var bkk = new Date(t.getTime() + 7 * 3600000);
  var iso = bkk.toISOString().slice(0, 10), hm = bkk.getUTCHours() * 60 + bkk.getUTCMinutes();
  for (var i = 0; i < 40; i++) {
    var d = scAddDays_(iso, i);
    if (scIsDraw_(kind, d) && (i > 0 || hm < (kind === 'lao' ? 1230 : 960))) return d;
  }
  return iso;
}

/** วันออกของหวยชนิดนี้ไหม */
function scIsDraw_(kind, iso) {
  if (kind === 'thai') {
    if (iso === '2026-12-16' || iso === '2026-12-30' || iso === '2027-01-01') return false;
    if (iso === '2026-12-17' || iso === '2027-01-02') return true;
  } else {
    if (iso === '2026-12-02' || iso === '2027-01-01') return false;
    if (iso === '2026-12-03') return true;
  }
  var wd = scWd_(iso), day = +iso.slice(8);
  return kind === 'lao' ? (wd >= 1 && wd <= 5) : (day === 1 || day === 16);
}

/** งวดที่เพิ่งออกล่าสุด (ไว้ตั้งค่าเริ่มต้นช่องกรอกผล) — วันออกแต่ยังไม่ถึงเวลา = ถอยไปงวดก่อน */
function scLastDraw_(kind, now) {
  var t = now || new Date(), bkk = new Date(t.getTime() + 7 * 3600000);
  var iso = bkk.toISOString().slice(0, 10), hm = bkk.getUTCHours() * 60 + bkk.getUTCMinutes();
  var cut = kind === 'lao' ? 20 * 60 + 30 : 16 * 60;
  for (var i = 0; i < 40; i++) {
    var d = scAddDays_(iso, -i);
    if (!scIsDraw_(kind, d)) continue;
    if (i === 0 && hm < cut) continue;
    return d;
  }
  return iso;
}

/** วันออกที่ยังไม่มีผล ย้อนหลัง n วัน (ไม่นับงวดที่ยังไม่ถึงเวลาออก) */
function scMissingDraws_(kind, results, n, now) {
  var last = scLastDraw_(kind, now), out = [];
  for (var i = 0; i < (n || 30); i++) {
    var d = scAddDays_(last, -i);
    if (scIsDraw_(kind, d) && !results[d]) out.push(d);
  }
  return out;
}

/** ดวงนี้ใช้กับหวยชนิดนี้ได้ไหม — ดวงที่ไม่ระบุชนิด ('') ใช้ได้ทั้ง 2 */
function scFits_(c, kind) { return !kind || !c.kind || c.kind === kind; }

/** ดวงที่ใช้ทายงวด iso: วันล่าสุด ≤ iso ก่อน · วันเท่ากันเลือกดวงชนิดเดียวกัน
    (วันที่ 1/16 มีดวงไทย 15:30 กับดวงลาว 20:20 คนละลัคนา ห้ามหยิบสลับกัน) */
function scPickChart_(charts, iso, kind) {
  var best = null, any = null;
  (charts || []).forEach(function (c) {
    if (c.date > iso) return;
    var better = function (b) { return !b || c.date > b.date || (c.date === b.date && c.kind === kind && b.kind !== kind); };
    if (scFits_(c, kind) && better(best)) best = c;
    if (better(any)) any = c;
  });
  /* วันใหม่กว่าชนะเสมอ (จันทร์ย้ายราศีทุก ~2 วัน) — ชนิดเดียวกันใช้ตัดสินเฉพาะวันเท่ากัน */
  if (best && any && any.date > best.date) return any;
  return best || any;
}

/* ---------------- เตือนงวด (เจ้าของสั่ง 30 พ.ย. 69) ----------------
   อัพดาวแล้วเตือน 3 อย่าง: งวดเก่า/ใกล้เคียงกลับมา · เปลี่ยนงวดจากงวดก่อน · เลขหาม
   "งวด" = ชุดความสัมพันธ์ในดวง: ลัคนา · ราศีจันทร์ · จันทร์ กุม/เล็ง/ตรีโกณ ดาวไหน · ดาวกุมกัน · ดาวเล็งกัน · ดาวอยู่กับลัคนา · ตำแหน่งดาว
   ของที่เปลี่ยนทุกวัน (จันทร์/ลัคนา) หนัก 2 · ดาวช้าหนัก 1 — ไม่งั้นทุกดวงในเดือนเดียวกันดู "เหมือน" กันหมด */
/* วัดจากดวงลาวจริง 42 ดวง (30 พ.ย. 69): จันทร์+ลัคนาราศีเดิม = ความเหมือนกลาง 1.00 (ต่ำสุด 0.74)
   จันทร์ราศีเดิมอย่างเดียว กลาง 0.26 · ลัคนาเดิมอย่างเดียว 0.31 · ไม่ตรงเลย 0.10
   → "งวดเดิม" = จันทร์+ลัคนาราศีเดิม · "ใกล้เคียง" = จันทร์ราศีเดิม (ลัคนาย้ายแล้ว) หรือเหมือน ≥ 0.6 */
var SC_NEAR = 0.6;
function scFeat_(chart) {
  var f = {}, loc = scLoc_(chart), cells = chart.rasi || [];
  if (chart.lagna >= 0) f['ลัคนา ' + SC_RASI[chart.lagna]] = 2;
  var m = loc['2'];
  if (m !== undefined) {
    f['จันทร์ ' + SC_RASI[m]] = 2;
    Object.keys(loc).forEach(function (d) {
      if (d === '2') return;
      var k = ({ 0: 'กุม', 6: 'เล็ง', 4: 'ตรีโกณ', 8: 'ตรีโกณ' })[(loc[d] - m + 12) % 12];
      if (k) f['จันทร์' + k + SC_PL[d] + '(' + d + ')'] = 2;
    });
  }
  cells.forEach(function (c, i) {
    var x = (c || []).filter(function (d) { return d !== '2'; }).slice().sort();
    if (x.length >= 2) f['กุม ' + x.join('+')] = 1;
    var y = (cells[(i + 6) % 12] || []).filter(function (d) { return d !== '2'; });
    if (i < 6) x.forEach(function (a) { y.forEach(function (b) { f['เล็ง ' + [a, b].sort().join('-')] = 1; }); });
    if (i === chart.lagna) (c || []).forEach(function (d) { f['ลัคนากุม' + SC_PL[d] + '(' + d + ')'] = 2; });
  });
  var st = scStatParse_(chart.special);
  SC_STAT_NAMES.forEach(function (n) { (st[n] || []).forEach(function (d) { f[n + ' ' + d] = (d === '2' ? 2 : 1); }); });
  return f;
}
/** ความเหมือน 0..1 (Jaccard ถ่วงน้ำหนัก) */
function scSim_(a, b) {
  var inter = 0, uni = 0, k;
  for (k in a) { uni += a[k]; if (b[k]) inter += Math.min(a[k], b[k]); }
  for (k in b) if (!a[k]) uni += b[k];
  return uni ? inter / uni : 0;
}
/** ดวงก่อนหน้าของชนิดเดียวกัน */
function scPrevChart_(charts, chart) {
  var best = null;
  (charts || []).forEach(function (c) {
    if (c.date >= chart.date || (chart.kind && c.kind && c.kind !== chart.kind)) return;
    if (!best || c.date > best.date) best = c;
  });
  return best;
}
/* ของที่เกิด/หายแทบทุกวัน ไม่นับเป็น "เปลี่ยนงวด" */
var SC_DAILY_RE = /^(ลัคนา |จันทร์ |จันทร์ตรีโกณ)/;
/** งวดที่เปลี่ยนจากดวงก่อนหน้า: ลัคนาย้าย · ดาวช้าย้ายราศี · งวดใหม่เกิด/งวดเดิมหลุด */
function scChanges_(prev, chart) {
  if (!prev) return [];
  var out = [], a = scLoc_(prev), b = scLoc_(chart);
  if (prev.lagna >= 0 && chart.lagna >= 0 && prev.lagna !== chart.lagna) out.push('ลัคนาย้าย ' + SC_RASI[prev.lagna] + ' → ' + SC_RASI[chart.lagna]);
  ['1', '3', '4', '5', '6', '7', '8', '9', '0'].forEach(function (d) {
    if (a[d] !== undefined && b[d] !== undefined && a[d] !== b[d]) out.push(SC_PL[d] + '(' + d + ') ย้าย ' + SC_RASI[a[d]] + ' → ' + SC_RASI[b[d]]);
  });
  var fa = scFeat_(prev), fb = scFeat_(chart);
  Object.keys(fb).forEach(function (k) { if (!fa[k] && !SC_DAILY_RE.test(k)) out.push('เกิด ' + k); });
  Object.keys(fa).forEach(function (k) { if (!fb[k] && !SC_DAILY_RE.test(k) && k.indexOf('จันทร์') !== 0) out.push('หลุด ' + k); });
  return out;
}
/**
 * เตือนงวดของดวงนี้ (iso = งวดที่ใช้ดวงนี้ทาย)
 * same/near = ดวงในอดีตที่มีผลแล้ว งวดเหมือน/ใกล้เคียง · hot = เลขที่ออกซ้ำในงวดพวกนั้น
 * changes = เปลี่ยนงวดจากดวงก่อน · hams/dead = เลขหาม/เลขดับ (จาก scPredict_)
 */
function scAlerts_(kind, chart, iso, charts, results, pr) {
  var me = scFeat_(chart), past = [], myLoc = scLoc_(chart);
  (charts || []).forEach(function (c) {
    if (c === chart || c.date >= chart.date || (c.kind && c.kind !== kind)) return;
    /* ดวง 1-4 วันก่อน = จันทร์ยังไม่ออกจากราศีเดิม → เป็น "งวดต่อเนื่อง" ไม่ใช่ "งวดกลับมา" */
    if (scJdn_(chart.date) - scJdn_(c.date) < 5) return;
    var r = results[c.date]; if (!r) return;
    r = r.join('');   /* ผลเป็นอาร์เรย์หลัก (scDigits_) · ไทย 6 ตัว = 4 บน + 2 ล่าง */
    if (kind === 'thai') r = r.slice(0, 4) + '/' + r.slice(4);
    var sim = scSim_(me, scFeat_(c)), lc = scLoc_(c);
    var moon = lc['2'] !== undefined && lc['2'] === myLoc['2'], lag = c.lagna >= 0 && c.lagna === chart.lagna;
    if (moon && lag) past.push({ date: c.date, res: r, sim: sim, same: true });
    else if (moon || sim >= SC_NEAR) past.push({ date: c.date, res: r, sim: sim, same: false });
  });
  past.sort(function (a, b) { return b.sim - a.sim || (a.date < b.date ? 1 : -1); });
  var same = past.filter(function (x) { return x.same; });
  var near = past.filter(function (x) { return !x.same; });
  /* เลขที่งวดนี้เคยให้: นับเป็นงวด (ซ้ำในงวดเดียวนับครั้งเดียว) · โชว์ตัวที่ออก ≥2 งวด และไม่น้อยกว่าครึ่ง */
  var use = (same.length >= 2 ? same : past).slice(0, 8), cnt = {};
  use.forEach(function (x) {
    var seen = {};
    x.res.replace('/', '').split('').forEach(function (d) { if (!seen[d]) { seen[d] = 1; cnt[d] = (cnt[d] || 0) + 1; } });
  });
  var hot = Object.keys(cnt).filter(function (d) { return cnt[d] >= 2 && cnt[d] * 2 >= use.length; })
    .sort(function (a, b) { return cnt[b] - cnt[a] || a - b; }).map(function (d) { return { d: d, n: cnt[d], of: use.length }; });
  var cold = use.length >= 3 ? '0123456789'.split('').filter(function (d) { return !cnt[d]; }) : [];
  var prev = scPrevChart_(charts, chart);
  return {
    iso: iso, chartDate: chart.date, same: same, near: near.slice(0, 5), hot: hot, cold: cold, used: use.length,
    prevDate: prev ? prev.date : '', changes: scChanges_(prev, chart),
    hams: (pr && pr.hams) || [], dead: ((pr && pr.dead) || []).filter(function (x) { return x.kal; })
  };
}
/** ข้อความสั้นส่งเทเลแกรม — ไม่มีอะไรเตือน = '' */
function scAlertText_(kind, al) {
  var K = SC_KIND[kind], L = [];
  var dt = function (iso) { var a = iso.split('-'); return (+a[2]) + '/' + (+a[1]); };
  if (al.same.length) L.push('🔁 งวดเดิมกลับมา (' + al.same.length + ' งวด): ' + al.same.slice(0, 5).map(function (x) { return dt(x.date) + '=' + x.res; }).join(' '));
  else if (al.near.length) L.push('↪️ งวดใกล้เคียง: ' + al.near.slice(0, 4).map(function (x) { return dt(x.date) + '=' + x.res; }).join(' '));
  if (al.hot.length) L.push('   เลขที่งวดนี้เคยให้: ' + al.hot.map(function (h) { return h.d + ' (' + h.n + '/' + h.of + ')'; }).join(' '));
  if (al.cold.length && al.cold.length <= 4) L.push('   ไม่เคยออกในงวดนี้: ' + al.cold.join(' '));
  if (al.changes.length) L.push('🔄 เปลี่ยนงวดจาก ' + dt(al.prevDate) + ': ' + al.changes.slice(0, 6).join(' · '));
  if (al.hams.length) L.push('⛓ เลขหาม: ' + al.hams.join(' '));
  if (al.dead.length) L.push('🚫 เลขดับ: ' + al.dead.map(function (x) { return x.d; }).join(' ') + ' (' + al.dead[0].why + ')');
  if (!L.length) return '';
  return '⭐ แกะดาว ' + K.name + ' งวด ' + dt(al.iso) + ' (ดาว ' + dt(al.chartDate) + ')\n' + L.join('\n') +
    '\n(งวดเก่ามีไม่กี่งวด ใช้ประกอบ ไม่ใช่ทีเด็ด)';
}

/* ---------------- ดาวสัมพันธ์กัน เหมือนงวดไหน (เจ้าของสั่ง 7 ธ.ค. 69) ----------------
   ดาวที่อยู่ตรงข้ามกันผ่านกลางดวง (เล็ง) / ห้องเดียวกัน (กุม) / ห่าง 4 ห้อง (ตรีโกณ กับจันทร์) = ส่งผลถึงกัน
   → ไล่ทุกคู่ในดาวนี้ แล้วบอกว่างวดเก่างวดไหนมีคู่เดียวกัน ออกอะไร */
function scRelLabel_(key) {
  var nm = function (d) { return SC_PL[d] + '(' + d + ')'; };
  var m = /^เล็ง (\S)-(\S)$/.exec(key);
  if (m) return 'เล็ง ' + nm(m[1]) + ' ↔ ' + nm(m[2]);
  m = /^กุม (\S(?:\+\S)+)$/.exec(key);
  if (m) return 'กุม ' + m[1].split('+').map(nm).join(' + ');
  return key;
}
var SC_REL_RE = /^(เล็ง |กุม |จันทร์(กุม|เล็ง|ตรีโกณ)|ลัคนากุม)/;
function scRelMatches_(kind, chart, charts, results) {
  var mine = scFeat_(chart), past = [];
  (charts || []).forEach(function (c) {
    if (c === chart || (c.date === chart.date && c.kind === chart.kind) || !scFits_(c, kind) || !results[c.date]) return;
    past.push({ date: c.date, res: results[c.date].join(''), f: scFeat_(c) });
  });
  past.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return Object.keys(mine).filter(function (k) { return SC_REL_RE.test(k); }).map(function (k) {
    var hits = past.filter(function (p) { return p.f[k]; }).map(function (p) { return { date: p.date, res: p.res }; });
    return { key: k, label: scRelLabel_(k), hits: hits };
  }).sort(function (a, b) { return b.hits.length - a.hits.length || (a.key < b.key ? -1 : 1); });
}

/* ---------------- เทียบลัคนาราศีจากผลทั้งหมด (เจ้าของสั่ง 7 ธ.ค. 69) ----------------
   งวดที่มีดาว = ลัคนาจริงจากดาว
   งวดที่ไม่มีดาว = ยืมลัคนาจากวันที่เดียวกัน (วัน-เดือน) ของปีที่มีดาว — เวลาเดิมทุกงวด ลัคนาขึ้นกับตำแหน่งอาทิตย์ซึ่งวนซ้ำทุกปี
   ยืมได้เมื่อ: มีดาววัน-เดือนนั้นตรงตัว หรือดาวก่อน/หลังที่ใกล้สุด (ห่างกันไม่เกิน 10 วัน) ลัคนาเดียวกัน
   ดาววันเดียวกันแต่วันข้าง ๆ (±1) ลัคนาต่างกัน = อยู่รอยต่อ ไม่ยืม (เดาผิดง่าย) */
var SC_DOY0 = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
function scDoy_(iso) { var a = scYmd_(iso); return SC_DOY0[a[1] - 1] + Math.min(a[2], a[1] === 2 ? 28 : 31); }
function scLagnaOf_(kind, iso, charts) {
  var exact = null, ref = [];
  (charts || []).forEach(function (c) {
    if (!(c.lagna >= 0) || !scFits_(c, kind)) return;
    if (c.date === iso && (!exact || c.kind === kind)) exact = c;
    if (c.kind === kind || !c.kind) ref.push({ doy: scDoy_(c.date), lagna: c.lagna });
  });
  if (exact) return { lagna: exact.lagna, est: false };
  var d = scDoy_(iso), lo = null, hi = null;
  ref.forEach(function (r) {
    if (r.doy <= d && (!lo || r.doy > lo.doy)) lo = r;
    if (r.doy >= d && (!hi || r.doy < hi.doy)) hi = r;
  });
  if (!lo || !hi || lo.lagna !== hi.lagna || hi.doy - lo.doy > 10) return null;
  var edge = ref.some(function (r) { return Math.abs(r.doy - d) === 1 && r.lagna !== lo.lagna; });
  return edge ? null : { lagna: lo.lagna, est: true };
}
function scLagnaBook_(kind, charts, results) {
  var K = SC_KIND[kind], g = [], none = 0;
  for (var i = 0; i < 12; i++) g.push({ rasi: i, name: SC_RASI[i], rows: [], exact: 0, est: 0, cnt: K.pos.map(function () { return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }) });
  Object.keys(results).sort().reverse().forEach(function (iso) {
    var L = scLagnaOf_(kind, iso, charts);
    if (!L) { none++; return; }
    var x = g[L.lagna], r = results[iso];
    x.rows.push({ date: iso, res: r.join(''), est: L.est });
    if (L.est) x.est++; else x.exact++;
    r.forEach(function (dg, p) { x.cnt[p][+dg]++; });
  });
  g.forEach(function (x) {
    x.n = x.rows.length;
    /* เลขเด่นต่อหลัก: ออกบ่อยสุด ≥2 ครั้ง และมากกว่าค่าเฉลี่ย (n/10) */
    x.hot = x.cnt.map(function (c) {
      var mx = Math.max.apply(null, c);
      if (mx < 2 || mx <= x.n / 10) return [];
      return c.map(function (v, dg) { return v === mx ? String(dg) : ''; }).filter(String);
    });
    x.max = x.cnt.map(function (c) { return Math.max.apply(null, c); });
  });
  return { groups: g, none: none, total: Object.keys(results).length };
}

if (typeof module !== 'undefined') {
  module.exports = { SC_STAT: SC_STAT, scStatParse_: scStatParse_, scStatRel_: scStatRel_, scStatPairs_: scStatPairs_, SC_KIND: SC_KIND, SC_PL: SC_PL, SC_RASI: SC_RASI, SC_METHODS: SC_METHODS,
    scWd_: scWd_, scDayBranch_: scDayBranch_, scLunarGuess_: scLunarGuess_, scLunarParse_: scLunarParse_,
    scDayStar_: scDayStar_, scKalakini_: scKalakini_, scResultMap_: scResultMap_, scMethods_: scMethods_,
    scBeforeClose_: scBeforeClose_, scWeights_: scWeights_, scWeightsSeq_: scWeightsSeq_, scLunarFor_: scLunarFor_, scPredict_: scPredict_, scBacktest_: scBacktest_, scStats_: scStats_,
    scNextDraw_: scNextDraw_, scPickChart_: scPickChart_, scFits_: scFits_, scIsDraw_: scIsDraw_, scLastDraw_: scLastDraw_, scMissingDraws_: scMissingDraws_, scAddDays_: scAddDays_, scDead_: scDead_, scCtx_: scCtx_, scLunarText_: scLunarText_,
    scFeat_: scFeat_, scSim_: scSim_, scPrevChart_: scPrevChart_, scChanges_: scChanges_, scAlerts_: scAlerts_, scAlertText_: scAlertText_,
    scRelLabel_: scRelLabel_, scRelMatches_: scRelMatches_, scDoy_: scDoy_, scLagnaOf_: scLagnaOf_, scLagnaBook_: scLagnaBook_ };
}
// Experimental replay only. Keep the primary rank and its bounds intact.
function scTrialWeight_(hit,expected){
  return Math.max(0.3,Math.min(3,(hit+5)/(expected+5)));
}
function scTrialWeights_(kind,charts,prior,day){
  const weights=scWeights_(kind,scBeforeClose_(kind,charts),prior,day);
  Object.values(weights.w).forEach(list=>list.forEach(x=>{x.w=scTrialWeight_(x.hit,x.exp);}));
  return weights;
}
