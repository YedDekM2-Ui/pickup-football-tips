/**
 * ============================================================
 * LotStar.gs — สมุดดวงปฏิทินโหร 100 ปี (แกะดาว) สำหรับหน้า star.html
 * ------------------------------------------------------------
 * หลังบ้านบางที่สุด: เก็บดวงรายวัน + ส่งผลหวยลาว/ไทยที่จดไว้แล้วให้หน้าเว็บ
 * สูตรคำนวณทั้งหมดอยู่หน้าเว็บ (web/js/star-calc.js) เพราะต้องคิดใหม่ทุกครั้งที่แก้ดวง
 *
 * ชีต Star_Chart — 1 แถว = 1 วัน (วันเดียวกันบันทึกซ้ำ = ทับแถวเดิม)
 *   dateISO | ราศี (JSON 12 ช่อง) | ลัคนา | กลางดวง | จันทรคติ | ดาวย้าย | สถานะ | หมายเหตุ | บันทึกเมื่อ
 * ทุกช่องเขียนผ่าน lotSetText_ (ข้อความล้วน) — บทเรียน 0 หน้าหาย / วันที่กลายเป็น Date
 *
 * ⚠️ prefix st* — ห้ามชนกับ fb* fs* tf* fv* lot* wb*
 * ============================================================
 */

var STAR = {
  SHEET: 'Star_Chart',
  /* ชนิด = lao / thai / '' — วันที่ 1, 16 มีทั้งไทย (ดวง 15:30) และลาว (ดวง 20:20) ลัคนาต่างกัน ต้องเก็บแยก
     แถวเก่าไม่มีคอลัมน์นี้ = '' (ใช้ได้ทั้ง 2 ชนิด) */
  HEADERS: ['dateISO', 'ราศี', 'ลัคนา', 'กลางดวง', 'จันทรคติ', 'ดาวย้าย', 'สถานะ', 'หมายเหตุ', 'บันทึกเมื่อ', 'ชนิด', 'เวลา', 'องศาดาว', 'ตำแหน่งพิเศษ']
};

/** ตรวจ + ทำความสะอาดดวงที่หน้าเว็บส่งมา — ผิดรูป = โยน error ข้อความไทย */
function stDegrees_(values) {
  var out = {};
  Object.keys(values || {}).forEach(function (d) {
    var pair = values[d];
    if (!/^[0-9L]$/.test(d) || !Array.isArray(pair) || pair.length !== 2 ||
        !/^\d{1,2}(\.\d+)?$/.test(pair[0]) || +pair[0] >= 30 ||
        !/^\d{0,2}$/.test(pair[1]) || +pair[1] >= 60 ||
        (+pair[1] && +pair[0] % 1)) throw new Error('องศาหรือลิปดาไม่ถูกต้อง');
    out[d] = [String(pair[0]), String(pair[1])];
  });
  return out;
}

function stClean_(c) {
  c = c || {};
  var iso = String(c.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error('วันที่ต้องเป็น ปปปป-ดด-วว');
  var rasi = c.rasi;
  if (!rasi || rasi.length !== 12) throw new Error('ราศีต้องมีครบ 12 ช่อง');
  var seen = {};
  rasi = rasi.map(function (cell) {
    return (cell || []).map(function (x) {
      var d = String(x).trim();
      if (!/^[0-9]$/.test(d)) throw new Error('ดาวต้องเป็นเลข 0-9 ตัวเดียว: ' + d);
      if (seen[d]) throw new Error('ดาว ' + d + ' อยู่ 2 ราศี');
      seen[d] = 1;
      return d;
    });
  });
  var lagna = Number(c.lagna);
  if (!(lagna >= 0 && lagna <= 11)) lagna = -1;
  return {
    date: iso, rasi: rasi, lagna: lagna,
    degrees: stDegrees_(c.degrees), extra: String(c.extra || '').trim().slice(0,600),
    center: String(c.center || '').replace(/[^0-9\/]/g, '').slice(0, 7),
    lunar: String(c.lunar || '').trim().slice(0, 40),
    moved: String(c.moved || '').trim().slice(0, 60),
    special: String(c.special || '').trim().slice(0, 600),   /* เดิม 60→300 · 19 ต.ค. 69 ตำแหน่งดาว 13 แบบ ขยายเป็น 600 */
    note: String(c.note || '').trim().slice(0, 300),
    /* ชนิดตัดสินจากเวลาในรูปเป็นหลัก (เจ้าของสั่ง 30 พ.ย. 69 · วันที่ 1/16 ส่ง 2 ครั้ง ไทย 15:35 / ลาว 20:25)
       ไม่มีเวลา ค่อยเชื่อชนิดที่ส่งมา */
    kind: stKindOfTime_(c.time) || ((c.kind === 'lao' || c.kind === 'thai') ? c.kind : ''),
    /* เวลาตามรูปปฏิทิน (ลาว 20:25 · ไทย 15:35) — ลัคนา/กลางดวงขึ้นกับเวลานี้ */
    time: /^\d{1,2}:\d{2}$/.test(String(c.time || '').trim()) ? String(c.time).trim() : ''
  };
}

/** เวลาที่รับ → ชนิด (ตรงกับ ST_TIME_OK ในหน้าเว็บ) */
var ST_TIME_OK_ = { '15:35': 'thai', '20:25': 'lao' };
/** เวลาในรูป → ชนิด: ก่อน 18:00 = ไทย · ตั้งแต่ 18:00 = ลาว (ใช้กับดวงเก่าที่เวลาไม่ตรง 2 ค่าข้างบนด้วย) */
function stKindOfTime_(t) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
  if (!m) return '';
  return (+m[1] * 60 + +m[2]) < 18 * 60 ? 'thai' : 'lao';
}

function stRowOf_(c) {
  return [c.date, JSON.stringify(c.rasi), String(c.lagna), c.center, c.lunar, c.moved, c.special, c.note, nowIso_(), c.kind, c.time, JSON.stringify(c.degrees || {}), c.extra || ''];
}

/** แถวชีต → ดวง (อ่านกลับให้ทนทุกแบบ วันที่อาจกลับมาเป็น Date) */
function stParse_(r) {
  var rasi = [];
  try { rasi = JSON.parse(String(r[1] || '[]')); } catch (e) { rasi = []; }
  if (!rasi || rasi.length !== 12) return null;
  var degrees = {};
  try { degrees = stDegrees_(JSON.parse(r[11] || '{}')); } catch (e) { /* legacy */ }
  return {
    date: lotIso_(r[0]), rasi: rasi, lagna: Number(r[2]), center: String(r[3] || ''),
    lunar: String(r[4] || ''), moved: String(r[5] || ''), special: String(r[6] || ''),
    note: String(r[7] || ''), saved: String(r[8] || ''), kind: String(r[9] || ''), time: stHm_(r[10]), degrees: degrees, extra: String(r[12] || '')
  };
}

/** ช่องเวลาอาจถูกชีตแปลงเป็น Date (เวลาล้วน = วันที่ 30 ธ.ค. 1899) → คืน 'HH:mm' เสมอ */
function stHm_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, 'Asia/Bangkok', 'HH:mm');
  var m = /^(\d{1,2}):(\d{2})/.exec(String(v == null ? '' : v).trim());
  return m ? (m[1].length < 2 ? '0' : '') + m[1] + ':' + m[2] : '';
}

function stCharts_() {
  var sh = sheetIfExists_(STAR.SHEET);
  if (!sh) return [];
  var v = sh.getDataRange().getValues(), map = {};
  for (var i = 1; i < v.length; i++) {
    var c = stParse_(v[i]);
    if (c && c.date) map[c.date + '|' + c.kind] = c;
  }
  return Object.keys(map).sort().map(function (k) { return map[k]; });
}

/** แถวเดิมของดวงนี้: วันเดียวกัน + ชนิดเดียวกัน · แถวเก่าที่ยังไม่มีชนิด ('') ให้ถูกทับได้ (เติมชนิดย้อนหลัง) */
function stFindRow_(v, iso, kind) {
  var loose = -1;
  for (var i = 1; i < v.length; i++) {
    if (lotIso_(v[i][0]) !== iso) continue;
    var k = String(v[i][9] || '');
    if (k === kind) return i + 1;
    if (k === '' && loose < 0) loose = i + 1;
  }
  return loose;
}

/** บันทึกดวง 1 วัน/ชนิด — ซ้ำทับแถวเดิม */
function stSave_(chart) {
  var c = stClean_(chart);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheetEnsure_(STAR.SHEET, STAR.HEADERS);
    var v = sh.getDataRange().getValues(), at = stFindRow_(v, c.date, c.kind);
    /* รับแค่ 15:35 (ไทย) / 20:25 (ลาว) — เจ้าของสั่ง 30 พ.ย. 69 · ยกเว้นแก้ดวงเก่าที่คงเวลาเดิมไว้ */
    if (!ST_TIME_OK_[c.time] && !(at > 0 && stHm_(v[at - 1][10]) === c.time && c.time)) {
      return { ok: false, error: 'คุณอัพผิดฤกษ์ — ' + (c.time || 'ไม่มีเวลา') + ' รับแค่ 15:35 (หวยไทย) หรือ 20:25 (หวยลาว)' };
    }
    var row = at > 0 ? at : Math.max(2, sh.getLastRow() + 1);
    if (at > 0) {
      var prior = stParse_(v[at-1]);
      if (prior && chart.degrees == null) c.degrees = prior.degrees;
      if (prior && chart.extra == null) c.extra = prior.extra;
    }
    lotSetText_(sh, row, 1, [stRowOf_(c)]);
    return { ok: true, date: c.date, ทับของเดิม: at > 0 };
  } finally { lock.releaseLock(); }
}

/** เตือนงวด (หน้าเว็บคิดข้อความจาก scAlertText_ แล้วส่งมาหลังเก็บดาว) → แชทเจ้าของ
 *  อยู่หลังกุญแจเขียน (ลิงก์แม่ดูอย่างเดียวส่งไม่ได้) · ยาวสุด 3500 ตัว · ข้อความว่าง = ไม่ส่ง */
function stAlert_(text) {
  var t = String(text || '').trim().slice(0, 3500);
  if (!t) return { ok: true, ส่ง: 'ไม่มีอะไรเตือน' };
  var r = notify_(t);
  return { ok: /^notify OK/.test(r), ส่ง: r };
}

function stDel_(iso, kind) {
  iso = String(iso || '').trim(); kind = String(kind || '');
  var sh = sheetIfExists_(STAR.SHEET);
  if (!sh) return { ok: false, error: 'ยังไม่มีชีตดวง' };
  var v = sh.getDataRange().getValues();
  for (var i = v.length - 1; i >= 1; i--) {
    if (lotIso_(v[i][0]) === iso && String(v[i][9] || '') === kind) { sh.deleteRow(i + 1); return { ok: true, ลบ: iso }; }
  }
  return { ok: false, error: 'ไม่พบดวงวันที่ ' + iso };
}

/** ก้อนเดียวที่หน้าเว็บต้องใช้: ดวงทั้งหมด + ผลลาว [iso, เลข4] + ผลไทย [iso, 4ตัวบน, 2ตัวล่าง] */
function stPayload_() {
  var lao = [], thai = [];
  try {
    lotResultRows_('lao').forEach(function (r) { if (r[2] && r[2].length === 4) lao.push([r[0], r[2]]); });
  } catch (e) { /* ไม่มีชีตลาวก็โชว์แค่ดวง */ }
  try {
    /* [iso, 4ตัวบน, 2ตัวล่าง, รางวัลที่1, หน้า3, ท้าย3] — คำนวณใช้แค่ 2 ช่องแรก ที่เหลือไว้โชว์ */
    lotResultRows_('thai').forEach(function (r) { if (r[2] && r[2].length === 4) thai.push([r[0], r[2], r[3] || '', r[4] || '', r[5] || '', r[6] || '']); });
  } catch (e) { /* เหมือนกัน */ }
  return { ok: true, at: nowIso_(), charts: stCharts_(), lao: lao, thai: thai };
}

/** ลงผลจากหน้าแอป — ใช้ทางเดิมของบอท (ผ่าน lotSetText_ อยู่แล้ว)
 *  หวยไทยส่งรางวัลที่ 1 เต็ม 6 หลักมาได้ (a = 6 หลัก → 4 ตัวบน = 4 ตัวท้าย)
 *  พ่วงหน้า 3 / ท้าย 3 (คั่น /) มาด้วย = เติมแถวให้ครบเหมือนงวดที่ดึงจาก thairath */
/** หน้า 3/ท้าย 3 → "402/392" · เลขติดกัน 6 ตัว (หน้าเว็บเก่าที่ค้างในมือถือส่งมาแบบนี้ 16 ต.ค. 69) = ตัด 3+3 ให้เอง */
function stTrip_(v) {
  var s = String(v || '').replace(/[^0-9\/ ]/g, '').trim().replace(/\s+/g, '/');
  if (/^\d{6}$/.test(s)) s = s.slice(0, 3) + '/' + s.slice(3);
  return s;
}

function stResult_(kind, iso, a, b, f3, b3) {
  iso = String(iso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { ok: false, error: 'วันที่ไม่ถูก' };
  var six = '';
  if (kind === 'thai') {
    var t = String(a || '').replace(/\D/g, '');
    if (t.length === 6) { six = t; a = t.slice(-4); }
  }
  var asked = null;   // บอทถามในแชทค้างอยู่ไหม — ถ้าใช่ บอกในแชทว่าได้ผลแล้ว ไม่ต้องตอบ
  try { asked = (kind === 'thai') ? getThaiPending_() : getLaoPending_(); } catch (e0) { asked = null; }
  var msg = kind === 'thai' ? recordThaiResult_(a, b, iso) : recordLaoResult_(a, iso);
  var bad = /^❌/.test(String(msg));
  if (!bad && six) {
    var fr = lotPadList_(stTrip_(f3), 3), bk = lotPadList_(stTrip_(b3), 3);
    lotMergeRows_(THAI_LOT.SHEET, THAI_LOT.HEADERS,
      [[iso, 'งวด ' + lotThaiDateLabel_(iso), six.slice(-4), lotPad_(b, 2), six, fr, bk]]);
  }
  if (!bad && asked) {
    try {
      var cid = getTgChatId_();
      if (cid) tgSend_(cid, '✅ ได้ผล' + (kind === 'thai' ? 'หวยไทย' : 'หวยลาว') + ' งวด ' + iso + ' จากหน้าดาวแล้ว — คำถามด้านบนไม่ต้องตอบครับ');
    } catch (e1) { /* ส่งแชทไม่ได้ ไม่ทำให้การลงผลล้ม */ }
  }
  return { ok: !bad, ข้อความ: String(msg).slice(0, 300), รางวัลที่1: six };
}

/** กุญแจของหน้าแกะดาว: STAR_KEY (ใบเฉพาะ เปิดได้แค่ทางของแกะดาว) หรือกุญแจหลักใบไหนก็ได้
 *  มีใบเฉพาะเพราะเจ้าของลืม APP_KEY และจะยัดลิงก์ไว้หน้าโฮม — หลุดไปก็เห็นแค่สมุดดวง ไม่ถึงบอล/บิล
 *  ยังไม่ตั้ง STAR_KEY = ใช้ได้เฉพาะกุญแจหลัก (ไม่เปิดโล่ง) */
function stKeyOk_(q) {
  var want = prop_('STAR_KEY'), got = String((q && q.k) || '');
  if (want && got && got === want) return true;
  return keyOk_(q);
}

/** กุญแจดูอย่างเดียว (STAR_VIEW_KEY) — ลิงก์ให้แม่ เปิดดูได้ แต่เขียนอะไรไม่ได้เลย (เจ้าของสั่ง 16 ต.ค. 69) */
function stViewOnly_(q) {
  var v = prop_('STAR_VIEW_KEY'), got = String((q && q.k) || '');
  return !!v && !!got && got === v;
}

/** ทางของแกะดาวทั้งหมด — คืน null = ไม่ใช่ทางของแกะดาว ให้ไหลต่อไปด่านปกติ */
function stRoute_(p, q, body) {
  if (['star', 'starsave', 'stardel', 'starresult', 'staralert'].indexOf(p) < 0) return null;
  if (stViewOnly_(q)) {
    if (p !== 'star') return { ok: false, readOnly: true, error: 'ลิงก์นี้ดูได้อย่างเดียว' };
    var pv = stPayload_(); pv.readOnly = true; return pv;
  }
  if (!stKeyOk_(q)) return { ok: false, needKey: true, error: 'กุญแจไม่ถูก' };
  if (p === 'star') return stPayload_();
  if (p === 'starsave') return stSave_(body.chart);
  if (p === 'stardel') return stDel_(body.date, body.kind);
  if (p === 'staralert') return stAlert_(body.text);
  return stResult_(String(body.kind || ''), body.date, body.a, body.b, body.f3, body.b3);
}
