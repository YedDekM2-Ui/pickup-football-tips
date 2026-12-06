/**
 * TalkFootball.gs — /talkfootball : คำทำนายจากเว็บ talkfootball.co.uk อย่างเดียว
 * ย้ายมาจาก PIKTAX (talkfootball.gs) 27 ส.ค. 69 — บอทเก่าเหลือแค่ภาษี+กรรชัย
 *
 * 6 ธ.ค. 69 — เว็บเปลี่ยนหน้าใหม่ (ตาราง <tr> หายหมด เหลือการ์ด <li class=fixture-info>)
 *   เจ้าของสั่ง: อ่าน TODAY ของ First half / Second half / BTTS / Over 2.5
 *   "คู่ไหนซ้ำทุกฟังก์ชันแสดงผลรวมมาทีเดียว อันไหนไม่มีให้แสดง -" + "ระวังเรื่องเวลา"
 *   → 4 หน้ามีศักดิ์เท่ากันแล้ว (เดิม HT เป็นตัวหลัก) · คู่ไหนมีตลาดใดถึง 80% = โชว์
 *     แถวเดียวรวม 4 ตลาด · ตลาดที่ถึง 80% ติด 🔥 · หน้าไหนไม่มีคู่นั้น = "-"
 *   → "สถิติทุกหน้า": เกรดทุกตลาดที่มี % (ไม่ใช่แค่คู่ HT 80%+) · สถิติเน้นตัวที่ถึง 80%
 *
 * เวลา (กับดักที่ต้องระวัง):
 *   - หน้า Today = "วันตาม UTC" = 07:00 ไทย ถึง 06:59 ไทยของวันถัดไป
 *   - หลังเที่ยงคืนไทย (UTC ≥ 17:00) คู่ที่เหลือของ "วันไทย" ไปอยู่หน้า Tomorrow แล้ว
 *     → ช่วงนั้นดึงหน้า tomorrow ด้วย ไม่งั้นกดตอนตี 1 ได้แต่คู่ที่ใกล้จบวัน UTC
 *   - เวลาเตะเอาจาก datetime="...+00:00" เท่านั้น (คิด offset เอง) ห้ามอ่านข้อความ "Sun 06 Dec, 12:15 UTC"
 *   - โชว์เป็นเวลาไทยผ่าน TZ (Config.gs)
 */

var TF_URL_HT   = 'https://talkfootball.co.uk/predictions/first-half-goals';
var TF_URL_SH   = 'https://talkfootball.co.uk/predictions/second-half-goals';
var TF_URL_25   = 'https://talkfootball.co.uk/predictions/match-goals-over-2.5';
var TF_URL_BTTS = 'https://talkfootball.co.uk/predictions/btts';
var TF_MKTS = [
  /* tag = ชื่อบนการ์ด 2 ตัวอักษรเท่ากันหมด → คอลัมน์ตรงกันทุกคู่ (เจ้าของสั่ง 6 ธ.ค. 69) · label = ชื่อในสถิติ/ร่องรอย (คงเดิม) */
  { k: 'ht', label: 'HT',    tag: 'HT', url: TF_URL_HT },
  { k: 'sh', label: 'SH',    tag: 'SH', url: TF_URL_SH },
  { k: 'ou', label: 'OU2.5', tag: 'OV', url: TF_URL_25 },
  { k: 'bt', label: 'BTTS',  tag: 'BT', url: TF_URL_BTTS }
];
var TF_MIN_PCT  = 80;   // ตลาดไหนถึง 80% = คู่นั้นโชว์ (เจ้าของสั่งลดจาก 90 → 80 · 21 ก.ย. 69)
var TF_MAX_ROWS = 150;  // หน้าใหม่รวม 4 ตลาดได้ ~130 คู่/วัน · tgSend_ แตกข้อความเกิน 4096 ให้เอง
var TF_TOMORROW_UTC_HOUR = 17;   // 17:00 UTC = 00:00 ไทย → เริ่มดึงหน้า tomorrow ด้วย

// จุดเริ่มตาราง นับจากตอนกด (นาที) — ติดลบ = ย้อนหลัง เอาคู่ที่เพิ่งเตะมาโชว์ด้วย
// เจ้าของสั่ง 11 ส.ค. 69: "กดขอไปตอนไหน มันก็มีแต่ที่จะใกล้ถึง บอลน้อยๆมันดูไม่ทัน" -> +60
// เจ้าของสั่ง 21 ก.ย. 69: "เปลี่ยนให้เร็วขึ้นอีก 2 ชั่วโมง" -> 60 - 120 = -60 (เริ่มที่ 1 ชม.ก่อนตอนกด)
var TF_LEAD_MIN = -60;

/** ทางเข้าเว็บ — ยิงตรงก่อน โดนกั้นค่อยอ้อมผ่าน fbProxy_()
 *  กฎ: วัดที่ "แกะได้กี่แถว" ไม่ใช่แค่โค้ด 200 แล้วจดทางที่ลองไว้ให้รู้ว่าใครปิดประตูใส่เรา */
var TF_TRAIL = '';

function tfFetchRows_(url) {
  var ways = [''], via = '';
  try { via = fbProxy_(); } catch (e0) { via = ''; }
  if (via) ways.push(via);

  var trail = [], hardErr = null, got200 = false;
  for (var w = 0; w < ways.length; w++) {
    var tag = ways[w] ? 'อ้อม' : 'ตรง', r = null;
    try { r = tfGet_(url, ways[w]); }
    catch (e) { trail.push(tag + ':ล้ม'); hardErr = hardErr || e; continue; }
    if (r.code !== 200) {
      trail.push(tag + ':' + r.code);
      hardErr = hardErr || new Error('HTTP ' + r.code);
      continue;
    }
    got200 = true;
    var rows = tfParse_(r.body);
    trail.push(tag + ':200/' + rows.length + 'แถว');
    if (rows.length) { TF_TRAIL = trail.join(' '); return rows; }
  }
  TF_TRAIL = trail.join(' ');
  if (!got200 && hardErr) throw hardErr;   /* ไม่มีทางไหนถึงหน้าเลย = โยนขึ้นไปบอกเหตุผล */
  return [];
}

function tfGet_(url, via) {
  var head = {
    'User-Agent': CP_UA,
    'Accept': 'text/html,application/xhtml+xml',
    'Accept-Language': 'en-US,en;q=0.9'
  };
  /* หัวทางอ้อม + สลับใบสำรองตอนโควต้าหมด รวมไว้ที่เดียว (Compat.gs) — ขาด X-Engine = ได้หน้ากันบอท 200 */
  if (via) return cpFetchVia_(head, via, url, false);
  var res = UrlFetchApp.fetch(url, {
    method: 'get', muteHttpExceptions: true, followRedirects: true, headers: head
  });
  return { code: res.getResponseCode(), body: res.getContentText() };
}

/** แกะหน้าเว็บ → [{kickUtc, match:'บ้าน - เยือน', league, pct}]
 *  หน้าใหม่ (ธ.ค. 69) = การ์ด <li> · หน้าเก่า = ตาราง <tr> 7 ช่อง (เก็บไว้เผื่อเขาสลับกลับ) */
function tfParse_(html) {
  html = String(html || '');
  var out = tfParseCards_(html);
  if (!out.length) out = tfParseTable_(html);

  // คู่เดียวกันโผล่ 2 รอบ (หน้าเก่ามีตารางซ้อน) → เก็บตัวที่ % สูงกว่า
  var seen = {}, uniq = [];
  out.forEach(function (r) {
    var k = tfKey_(r);
    if (!(k in seen)) { seen[k] = uniq.length; uniq.push(r); }
    else if (r.pct > uniq[seen[k]].pct) uniq[seen[k]] = r;
  });
  return uniq;
}

/** หน้าใหม่: <li><div class="fixture-info"> ... <a class="teams">A <span>vs</span> B</a>
 *  <time datetime="2026-12-06T12:15:00.0000000&#x2B;00:00"> ... <dl class="estimates">
 *  % ที่ใช้ = ช่อง "Over / first outcome" (หน้า BTTS ชื่อ "Yes") = โอกาสที่ "จะมีประตู/ยิงกันทั้งคู่"
 *  ตรงกับสิ่งที่ตัวเกรดตัดสิน · "Not available" = ข้ามคู่นั้น ห้ามเดาเป็น 0 */
function tfParseCards_(html) {
  var lis = html.match(/<li[^>]*>\s*<div[^>]*class=["'][^"']*fixture-info[\s\S]*?<\/li>/g) || [];
  var out = [];
  for (var i = 0; i < lis.length; i++) {
    var li = lis[i];
    var tm = li.match(/<a[^>]*class=["'][^"']*teams[^"']*["'][^>]*>([\s\S]*?)<\/a>/);
    if (!tm) continue;
    var sides = tm[1].split(/<span[^>]*>\s*vs\s*<\/span>/i);
    if (sides.length < 2) continue;
    var home = tfClean_(sides[0]), away = tfClean_(sides.slice(1).join(' '));
    if (!home || !away) continue;

    var dt = li.match(/<time[^>]*datetime=["']([^"']+)["']/);
    var ms = dt ? tfIsoMs_(tfClean_(dt[1])) : 0;
    if (!ms) continue;

    var lg = li.match(/<span[^>]*class=["'][^"']*competition[^"']*["'][^>]*>([\s\S]*?)<\/span>/);

    var pct = NaN, model = NaN, pairs = li.match(/<dt>[\s\S]*?<\/dt>\s*<dd>[\s\S]*?<\/dd>/g) || [];
    pairs.forEach(function (p) {
      var m = p.match(/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/);
      var name = tfClean_(m[1]).toLowerCase(), val = parseInt(tfClean_(m[2]), 10);
      if (isNaN(pct) && (name.indexOf('over') === 0 || name === 'yes')) pct = val;
      if (name.indexOf('model score') === 0) model = val;
    });
    if (isNaN(pct)) pct = model;
    if (isNaN(pct)) continue;

    out.push({ kickUtc: ms, match: home + ' - ' + away,
               league: lg ? tfClean_(lg[1]) : '', pct: pct });
  }
  return out;
}

/** "2026-12-06T12:15:00.0000000+00:00" → ms UTC (คิด offset เอง ไม่ฝากให้ Date ของ GAS เดา) */
function tfIsoMs_(s) {
  var m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?/);
  if (!m) return 0;
  var ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0);
  if (m[6] && m[6] !== 'Z') {
    var sign = m[6].charAt(0) === '-' ? -1 : 1, d = m[6].replace(/[^0-9]/g, '');
    ms -= sign * ((+d.slice(0, 2)) * 60 + (+d.slice(2, 4))) * 60000;
  }
  return ms;
}

/** หน้าเก่า: ตาราง 7 ช่อง c[0]="07/31 13:00" c[1]="Vietnam - Singapore" c[2]=ลีก c[3]/c[5]=% */
function tfParseTable_(html) {
  var trs = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [];
  var out = [];
  for (var i = 0; i < trs.length; i++) {
    var tds = trs[i].match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) || [];
    if (tds.length < 7) continue;
    var c = tds.map(function (x) { return tfClean_(x); });
    var ms = tfKickMs_(tds[0], c[0]);
    if (!ms) continue;
    var pct = parseInt(String(c[5]).replace('%', ''), 10);
    if (isNaN(pct)) pct = parseInt(String(c[3]).replace('%', ''), 10);
    if (isNaN(pct)) continue;
    out.push({ kickUtc: ms, match: c[1], league: c[2], pct: pct });
  }
  return out;
}

/** เวลาเตะของแถวตารางเก่า — microdata startDate ก่อน (มีปีเต็ม) ไม่มีค่อยอ่าน MM/DD hh:mm */
function tfKickMs_(rawTd, cleanTd) {
  var sd = String(rawTd || '').match(/itemprop=["']startDate["'][^>]*content=["'](\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (sd) return Date.UTC(+sd[1], +sd[2] - 1, +sd[3], +sd[4], +sd[5], 0);
  var dt = String(cleanTd || '').match(/(\d{1,2})\/(\d{1,2})\D+(\d{1,2}):(\d{2})/);
  if (!dt) return 0;
  return tfUtcMs_(+dt[1], +dt[2], +dt[3], +dt[4]);
}
function tfKey_(r) { return r.kickUtc + '|' + r.match; }

/** ดึงหน้า Today ของตลาดหนึ่ง (+ หน้า tomorrow ตอนหลังเที่ยงคืนไทย)
 *  หน้า tomorrow ล่ม = ช่างมัน (ของวันนี้ยังอยู่) · หน้า Today ล่ม = โยนขึ้นไป */
function tfFetchDay_(url, nowMs) {
  var rows = tfFetchRows_(url), trail = TF_TRAIL;
  if (new Date(nowMs || Date.now()).getUTCHours() >= TF_TOMORROW_UTC_HOUR) {
    try {
      var more = tfFetchRows_(url + '/tomorrow');
      trail += ' +พรุ่งนี้:' + more.length;
      rows = rows.concat(more);
    } catch (e) { trail += ' +พรุ่งนี้:ล้ม'; }
  }
  TF_TRAIL = trail;
  return rows;
}

/** รวม 4 ตลาดเป็นคู่ละ 1 ก้อน { key, kickUtc, match, league, ht, sh, ou, bt } (ไม่มี = '')
 *  คืน { list, err, trail } · ทั้ง 4 หน้าล่ม = err · บางหน้าล่ม = ตลาดนั้นเป็น '' */
function tfMerge_(nowMs) {
  var by = {}, list = [], err = null, okPages = 0, reached = 0, trails = [];
  TF_MKTS.forEach(function (mk) {
    var rows;
    try { rows = tfFetchDay_(mk.url, nowMs); }
    catch (e) { err = err || e; trails.push(mk.label + '[' + TF_TRAIL + ']'); return; }
    trails.push(mk.label + '[' + TF_TRAIL + ']');
    reached++;                       /* ถึงหน้าแล้ว (แม้ 0 แถว) = ไม่ใช่ "เว็บล่ม" แต่ "อ่านไม่ออก" */
    if (rows.length) okPages++;
    rows.forEach(function (r) {
      var k = tfKey_(r);
      if (!(k in by)) {
        by[k] = list.length;
        list.push({ key: k, kickUtc: r.kickUtc, match: r.match, league: r.league,
                    ht: '', sh: '', ou: '', bt: '' });
      }
      var o = list[by[k]];
      if (o[mk.k] === '' || r.pct > o[mk.k]) o[mk.k] = r.pct;
      if (!o.league && r.league) o.league = r.league;
    });
  });
  return { list: list, okPages: okPages, err: reached ? null : err, trail: trails.join(' ') };
}

/** คู่นี้มีตลาดไหนถึงเกณฑ์ไหม */
function tfHot_(o) {
  return TF_MKTS.some(function (mk) { return o[mk.k] !== '' && o[mk.k] >= TF_MIN_PCT; });
}
function tfBest_(o) {
  var b = -1;
  TF_MKTS.forEach(function (mk) { if (o[mk.k] !== '' && o[mk.k] > b) b = o[mk.k]; });
  return b;
}

/** ถอดแท็ก + คืนอักขระจาก HTML entity (เว็บส่ง &#xE0; แทน à ชื่อทีมยุโรป/เวียดนามจะเพี้ยน) */
function tfClean_(s) {
  return String(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
    .replace(/&quot;/g, '"').replace(/&rsquo;|&apos;/g, "'")
    .replace(/&amp;/g, '&')       // ต้องท้ายสุด กัน &amp;#245; ถอดสองชั้นผิด
    .replace(/\s+/g, ' ').trim();
}

/** เวลาเว็บเก่า (UTC, มีแค่ MM/DD) → มิลลิวินาที · เดาปีเอง กันคาบเกี่ยวสิ้นปี */
function tfUtcMs_(mm, dd, hh, mi) {
  var now = new Date(), y = now.getUTCFullYear(), cur = now.getUTCMonth() + 1;
  if (cur === 12 && mm === 1) y += 1;         // ธ.ค. เห็นคู่ ม.ค. = ปีหน้า
  else if (cur === 1 && mm === 12) y -= 1;    // ม.ค. เห็นคู่ ธ.ค. = ปีที่แล้ว
  return Date.UTC(y, mm - 1, dd, hh, mi, 0);
}

/** ข้อความหลักของ /talkfootball */
function tfText_() {
  var nowMs = Date.now();
  var mg = tfMerge_(nowMs);
  var nowTh = Utilities.formatDate(new Date(nowMs), TZ, 'HH:mm');
  if (mg.err) {
    try { logEvent_('warn', 'tf ดึงไม่ได้ ' + mg.trail + ' | ' + mg.err.message); } catch (e) { }
    return '⚽ talkfootball\n❌ ดึงข้อมูลไม่ได้: ' + tfEsc_(mg.err.message) +
           '\n🛣️ ทางที่ลอง: ' + tfEsc_(mg.trail) + '\nลองใหม่อีกครั้งนะ';
  }
  if (!mg.list.length) {
    /* ถึงหน้าแล้วแต่ไม่ได้แถว = โดนหน้ากั้น หรือเขาเปลี่ยนโครงหน้าอีกรอบ */
    try { logEvent_('warn', 'tf ได้ 0 แถว ' + mg.trail); } catch (e) { }
    return '⚽ talkfootball\n❌ อ่านตารางจากเว็บไม่ได้' +
           '\n🛣️ ทางที่ลอง: ' + tfEsc_(mg.trail) +
           '\n(เจอ 200/0แถว = เว็บส่งหน้ากั้นมา หรือเปลี่ยนหน้าตาอีกแล้ว)';
  }

  var startMs = nowMs + TF_LEAD_MIN * 60 * 1000;        // จุดเริ่มตาราง (ค่าติดลบ = ย้อนหลัง)
  var startTh = Utilities.formatDate(new Date(startMs), TZ, 'HH:mm');
  var hot = mg.list.filter(tfHot_);
  var hit = hot.filter(function (o) { return o.kickUtc >= startMs; })
               .sort(function (a, b) { return (a.kickUtc - b.kickUtc) || (tfBest_(b) - tfBest_(a)); });

  if (!hit.length) {
    /* เทียบกับ startMs ตัวเดียว ห้ามเทียบกับ "ตอนนี้" — พอ TF_LEAD_MIN ติดลบ
       คู่ที่เตะไปแล้วแต่ยังอยู่ในตาราง จะถูกนับเป็นเหตุผลที่ไม่โชว์ ทั้งที่มันโชว์อยู่ */
    var passed = hot.length;
    return '⚽ talkfootball · เวลาไทย ' + nowTh + '\n' +
           'ไม่มีบอลน่าสนใจในตอนนี้' +
           (passed ? '\n(วันนี้มี ' + passed + ' คู่ที่ถึง ' + TF_MIN_PCT + '% — ' +
                     passed + ' คู่เตะไปก่อน ' + startTh + ' แล้ว)' : '');
  }

  // ข้อความนี้ส่งแบบ HTML (Tg.gs ส่ง {html:true}) — แถวตลาดอยู่ใน <code> ตัวอักษรกว้างเท่ากัน คอลัมน์จึงตรงกันทุกคู่
  // ⚠️ ของที่มาจากเว็บ (ชื่อทีม/ข้อความ error) ต้องผ่าน tfEsc_ เสมอ ไม่งั้น & < > ทำเทเลแกรมปฏิเสธทั้งข้อความ
  var shown = hit.slice(0, TF_MAX_ROWS);
  var lines = ['⚽ talkfootball · เวลาไทย ' + nowTh + ' · เตะตั้งแต่ ' + startTh + ' ขึ้นไป',
               TF_LEGEND, ''];

  shown.forEach(function (o, i) {
    if (i) lines.push(TF_SEP);   // เส้นคั่นคู่ (เจ้าของสั่ง 6 ธ.ค. 69)
    var th  = Utilities.formatDate(new Date(o.kickUtc), TZ, 'HH:mm');
    /* เจ้าของวางแบบมา 6 ธ.ค. 69: "22:45 ⏱ NAC Breda - Volendam" · ไม่ใส่วันที่ (เจ้าของสั่ง · สถิติไม่ได้อ่านจากการ์ด) */
    lines.push(th + ' ⏱ ' + tfEsc_(o.match));
    lines.push('<code>' + TF_MKTS.map(function (mk) { return tfCell_(mk.tag, o[mk.k]); }).join(' ') + '</code>');
  });
  if (hit.length > shown.length) lines.push('', '… อีก ' + (hit.length - shown.length) + ' คู่');
  return lines.join('\n');
}

/** ช่องตลาดเดียว — เจ้าของสั่ง 6 ธ.ค. 69:
 *  🔥 95-100% · 🎯 90-94% · ต่ำกว่า 90 = ไม่มีป้าย · ไม่มีคู่นี้ในหน้านั้น (หรือหน้าล่ม) = - */
/* เส้นคั่นระหว่างคู่ — เจ้าของสั่ง 6 ธ.ค. 69: เส้นยาวเท่าเดิม ━ 15 ตัว "อยู่กลาง" แถวตลาด
   แถวตลาดกว้าง ~35 ช่อง (4 ช่อง × อีโมจิ2+6 + เว้น 3) → เว้นหน้า 10 = กึ่งกลาง
   อยู่ใน <code> ให้ช่องว่างกว้างเท่ากับแถวตลาด (นอก code ช่องว่างแคบ เส้นจะไม่อยู่กลาง) */
var TF_SEP = '<code>' + new Array(11).join(' ') + '━━━━━━━━━━━━━━━</code>';
var TF_LEGEND = '🔥 95-100% · 🎯 90-94% · - = หน้านั้นไม่มีคู่นี้\nOV = สูง 2.5 · BT = ยิงทั้งคู่';
/* ทุกช่องกว้างเท่ากันเป๊ะ: ป้าย 1 อีโมจิเสมอ (ต่ำกว่า 90 ใช้ ▫️ จองที่) + ชื่อ 2 ตัว + ค่า 4 ตัวชิดขวา
   '🔥HT 96%' · '▫️OV   -' · '🔥BT100%' → อยู่ใน <code> คอลัมน์ตรงกันทุกแถว */
function tfCell_(label, v) {
  var none = (v === '' || v == null);
  var ic = none ? '▫️' : v >= 95 ? '🔥' : v >= 90 ? '🎯' : '▫️';
  var val = none ? '-' : v + '%';
  return ic + label + ('    ' + val).slice(-4);
}
function tfEsc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ============================================================
// สถิติของเว็บนี้โดยเฉพาะ — แยกตารางจาก PICKS ของ forebet
//   เอา "ผลสกอร์จริง" จาก Forebet (fbParseScores_ ใน Compat.gs)
//   มาตัดสิน 4 ตลาดของ talkfootball: HT / SH / OU2.5 / BTTS
//   ⚠️ คู่ไหนยังไม่มีผล = ไม่บันทึก (เจ้าของสั่งชัด) → ตารางนี้มีแต่แถวที่ตัดสินได้แล้ว
//   ⚠️ ตลาดที่หน้าเว็บไม่มี % ของคู่นั้น = ไม่ตัดสิน (ช่องว่าง) — ไม่งั้นสถิติตลาดนั้นปนคู่ที่เขาไม่ได้ทาย
//
//   เกรดเองวันละ 2 รอบผ่าน ?p=poll (tfTimedGrade_) · สั่งมือ ?p=tfgrade ได้เสมอ
//   รอบสำคัญ = 22:00-23:59 UTC (05:00-06:59 ไทย) หน้า Today ยังเป็นวันเดิม เห็นคู่ที่จบครบทั้งวัน
//   พ้น 07:00 ไทย หน้า Today กลายเป็นวันใหม่ → คู่ที่ไม่ได้เกรดทันหายจากหน้าเว็บ
// ============================================================

var TF_SCORE_URLS = [
  'https://www.forebet.com/en/football-tips-and-predictions-for-today/asian-handicap/finished',
  'https://www.forebet.com/en/football-tips-and-predictions-for-today/predictions-1x2/finished',
  'https://www.forebet.com/en/football-predictions-from-yesterday'
];

/** คู่ที่ต้องเกรด = ทุกคู่ที่มีตลาดไหนถึง 80% (ตัวเดียวกับที่ /talkfootball โชว์) */
function tfCollect_() {
  var mg = tfMerge_(Date.now());
  if (mg.err) throw mg.err;
  return mg.list.filter(tfHot_);
}

/** ตัดสิน + บันทึกลงแท็บ TalkFootball · คืนข้อความสรุปสั้นๆ */
function tfGradeLog_() {
  var rows;
  try { rows = tfCollect_(); } catch (err) { return 'tf: ดึงเว็บไม่ได้ ' + err.message; }
  if (!rows.length) return 'tf: ไม่มีคู่ ' + TF_MIN_PCT + '%+ บนหน้าเว็บรอบนี้';

  var sheet = sheetEnsure_(SHEETS.TF, HEADERS.TF);

  // คีย์ที่บันทึกไปแล้ว — กันบันทึกซ้ำเวลาสั่งหลายรอบ
  var have = {};
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 16, sheet.getLastRow() - 1, 1).getValues()
         .forEach(function (v) { have[String(v[0])] = 1; });
  }
  var todo = rows.filter(function (r) { return !have[r.key]; });
  if (!todo.length) return 'tf: บันทึก 0 คู่ (ยังไม่มีผล 0 · เคยบันทึกแล้ว ' + rows.length + ')';

  // สกอร์จริงจาก Forebet (จบแล้ววันนี้ + เมื่อวานทั้งวัน)
  var scores = {};
  TF_SCORE_URLS.forEach(function (u) {
    var one = fbParseScores_(fbFetchForebetText_(u));
    for (var k in one) if (!(k in scores)) scores[k] = one[k];
  });
  if (!Object.keys(scores).length) return 'tf: ดึงผลจาก Forebet ไม่ได้เลย (ยังไม่บันทึก)';

  var add = [], noResult = 0;
  todo.forEach(function (r) {
    var p = r.match.split(' - ');
    if (p.length < 2) return;
    var home = p[0].trim(), away = p.slice(1).join(' - ').trim();
    var sc = fbLookupScore_(scores, home, away, null);
    if (!sc) { noResult++; return; }                 // ยังไม่มีผล → ไม่บันทึก (เจ้าของสั่ง)

    var hg = sc[0], ag = sc[1], hh = sc[2], ha = sc[3];
    var hasHalf = (hh != null && ha != null);
    // HT = ครึ่งแรกมีสกอร์ไหม · SH = เต็มเวลาลบครึ่งแรก (ต้องมีสกอร์ครึ่งแรกถึงตัดสินได้)
    // Forebet ไม่ให้สกอร์ครึ่งแรก = ปล่อยว่าง ห้ามเดา (เดี๋ยวสถิติเพี้ยน)
    add.push([
      Utilities.formatDate(new Date(r.kickUtc), TZ, 'yyyy-MM-dd'),
      Utilities.formatDate(new Date(r.kickUtc), TZ, 'HH:mm'),
      home, away, r.league,
      r.ht, r.sh, r.ou, r.bt,
      hg + '-' + ag, hasHalf ? (hh + '-' + ha) : '',
      (r.ht === '' || !hasHalf) ? '' : tfMark_(hh + ha >= 1),
      (r.sh === '' || !hasHalf) ? '' : tfMark_((hg - hh) + (ag - ha) >= 1),
      r.ou === '' ? '' : tfMark_(hg + ag >= 3),
      r.bt === '' ? '' : tfMark_(hg >= 1 && ag >= 1),
      r.key
    ]);
  });

  if (add.length) sheet.getRange(sheet.getLastRow() + 1, 1, add.length, 16).setValues(add);
  return 'tf: บันทึก ' + add.length + ' คู่ (ยังไม่มีผล ' + noResult + ' · เคยบันทึกแล้ว ' +
         (rows.length - todo.length) + ')';
}

function tfMark_(ok) { return ok ? 'ถูก' : 'ผิด'; }

/** เกรดเองตามเวลา — เกาะ ?p=poll (ไม่มี trigger ในโปรเจกต์นี้)
 *  2 ช่องต่อวัน UTC: 14:xx (21:xx ไทย เก็บคู่บ่าย) · 22:xx-23:xx (05-06 ไทย เก็บทั้งวันก่อนหน้าเว็บพลิกวัน)
 *  จดช่องก่อนวิ่ง กัน poll ทุก 20 วิ วิ่งซ้อนกันแล้วลงชีตซ้ำ · ห้าม throw */
function tfTimedGrade_(nowMs) {
  try {
    var d = new Date(nowMs || Date.now()), h = d.getUTCHours();
    var slot = h >= 22 ? 'B' : (h >= 14 ? 'A' : '');
    if (!slot) return false;
    var tag = d.toISOString().slice(0, 10) + slot;
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('TF_GRADE_SLOT') === tag) return false;
    props.setProperty('TF_GRADE_SLOT', tag);
    var res = tfGradeLog_();
    try { logEvent_('info', 'tf เกรดเอง ' + tag + ' ' + res); } catch (e) { }
    return res;
  } catch (err) { return false; }
}

/** สรุปความแม่นย้อนหลัง N วัน จากแถวที่เกรดไว้แล้ว
 *  เน้นตัวที่บอทโชว์ 🔥 (ตลาดนั้นถึง 80%) — นั่นคือตัวที่มีผลกับการเล่นจริง
 *  บรรทัดย่อย = ทุกคู่ที่ตลาดนั้นมี % (ไว้เทียบว่าเกณฑ์ 80% ช่วยจริงไหม) */
function tfStatsText_(days) {
  days = parseInt(days, 10) || 30;
  var sh = sheetIfExists_(SHEETS.TF);
  if (!sh || sh.getLastRow() < 2) return '📊 talkfootball · ยังไม่มีข้อมูล (รอเกรดผลรอบแรก)';
  var since = Utilities.formatDate(new Date(Date.now() - days * 86400000), TZ, 'yyyy-MM-dd');
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, 15).getValues();
  var keys = ['HT', 'SH', 'OU2.5', 'BTTS'], n = 0;
  var hot = {}, all = {};
  keys.forEach(function (k) { hot[k] = [0, 0]; all[k] = [0, 0]; });
  v.forEach(function (r) {
    // ชีตอาจคืนคอลัมน์วันที่มาเป็น Date ถ้าฟอร์แมต '@' หลุด → แปลงก่อนเทียบเสมอ
    var d = (r[0] instanceof Date) ? Utilities.formatDate(r[0], TZ, 'yyyy-MM-dd') : String(r[0]);
    if (d < since) return;
    n++;
    for (var i = 0; i < 4; i++) {
      var cell = String(r[11 + i] || '');
      if (cell !== 'ถูก' && cell !== 'ผิด') continue;
      var win = cell === 'ถูก' ? 1 : 0, pct = parseInt(r[5 + i], 10);
      all[keys[i]][0] += win; all[keys[i]][1]++;
      if (!isNaN(pct) && pct >= TF_MIN_PCT) { hot[keys[i]][0] += win; hot[keys[i]][1]++; }
    }
  });
  var rate = function (b) {
    return b[1] ? Math.round(b[0] / b[1] * 100) + '% (' + b[0] + '/' + b[1] + ')' : '-';
  };
  var L = ['📊 ความแม่น talkfootball ' + days + ' วัน (' + n + ' คู่ที่มีผลแล้ว)',
           '🔥 ตัวที่ถึง ' + TF_MIN_PCT + '% (ตัวที่บอทเน้น):'];
  keys.forEach(function (k) { L.push('  ' + k + ' : ' + rate(hot[k])); });
  L.push('', 'ทุกคู่ที่ตลาดนั้นมี %:');
  keys.forEach(function (k) { L.push('  ' + k + ' · ' + rate(all[k])); });
  return L.join('\n');
}
