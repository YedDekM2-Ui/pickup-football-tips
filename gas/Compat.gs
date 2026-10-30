/*******************************************************
 * Compat.gs — ตัวช่วยกลางที่ของย้ายมาจากบอทเก่า (PIKTAX) เรียกใช้
 *
 * มีไว้ทำไม: ไฟล์ที่ย้ายมา (FabScan/talkfootball/FabValue...) เขียนไว้ตอนอยู่บอทเก่า
 *   มันเรียก logEvent_ / fbDayShift_ / fbFetchJsonText_ ฯลฯ ซึ่งบอทใหม่ไม่มี
 *   → รวมไว้ที่เดียวตรงนี้ "ตัวเดียวจริง" ห้ามก๊อปซ้ำเข้าไปในไฟล์ที่ย้ายมา
 *
 * ⚠️ ทางเน็ตทุกเส้นต้องผ่าน fbProxy_() ของบอทนี้ ห้ามฝัง r.jina.ai ตรงๆ
 *    ไม่งั้นสวิตช์ FB_PROXY='-' ของเจ้าของจะปิดไม่ลง และบัตร JINA_KEY จะไม่ถูกใช้
 *******************************************************/

var CP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
var CP_LOG_KEEP = 30;   /* เก็บล็อกกี่บรรทัด — Script Property มีเพดาน 9KB ต่อค่า */

/** ล็อกที่ "อ่านได้จากมือถือ" — บอทนี้ไม่มีชีต LOG และเจ้าของเปิดเอดิเตอร์ไม่ไหว
 *  จึงเก็บเป็นวงแหวนใน Script Property RUN_LOG แล้วคาย/ดูผ่าน ?p=ping ได้ */
function logEvent_(level, message) {
  var line = '';
  try {
    line = Utilities.formatDate(new Date(), TZ, 'MM-dd HH:mm') + ' [' + String(level || '') + '] ' +
           truncate_(String(message == null ? '' : message), 300);
    var sp = PropertiesService.getScriptProperties();
    var old = sp.getProperty('RUN_LOG') || '';
    var arr = old ? old.split('\n') : [];
    arr.push(line);
    while (arr.length > CP_LOG_KEEP) arr.shift();
    sp.setProperty('RUN_LOG', arr.join('\n'));
  } catch (e) { /* ล็อกล้มห้ามล้มงานจริงตาม (กฎข้อ 1) */ }
  try { Logger.log(line); } catch (e2) { }
  return line;
}

function runLog_() {
  try { return PropertiesService.getScriptProperties().getProperty('RUN_LOG') || ''; }
  catch (e) { return ''; }
}

function truncate_(s, n) {
  var t = String(s == null ? '' : s);
  var lim = n || 200;
  return t.length <= lim ? t : t.slice(0, lim - 1) + '…';
}

/** เลื่อนวัน (string yyyy-MM-dd) — คิดบน UTC ล้วน กัน DST/เขตเวลาเลื่อนวันเอง */
function fbDayShift_(d, k) {
  var p = String(d).split('-');
  return Utilities.formatDate(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) + k * 86400000), 'UTC', 'yyyy-MM-dd');
}

/** วันนี้แบบ yyyy-MM-dd เวลาไทย */
function fbToday_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

/** หัวที่ต้องติดไปกับ "ทุก" การยิงผ่านทางอ้อม jina — ที่เดียวของทั้งโปรเจกต์
 *  ทำไมต้องรวมไว้ที่เดียว: v62 เคยใส่ X-Engine แค่ใน cpGet_ แล้วนึกว่าครบ
 *  แต่ Forebet.gs กับ TalkFootball.gs มีตัวยิงของตัวเอง จึงยังโดน Cloudflare อยู่
 *  เงียบๆ (200 แต่ไม่ใช่หน้า) — ใครเพิ่มตัวยิงใหม่ ต้องเรียกตัวนี้เท่านั้น
 *  md=true → ห้ามใส่ X-Return-Format:html (ตัวแกะของ FabScan อ่าน markdown)
 *  Cloudflare กั้นทั้ง IP ของกูเกิลและตัวดึงปกติของ jina (ตอบ 200 แต่เป็นหน้ากันบอท)
 *  วัดจริง 21 ก.ย. 69: engine browser เท่านั้นที่ได้หน้าจริง (359 KB / 44 คู่ / 9.4 วิ)
 *  ตั้ง FB_ENGINE='-' เพื่อปิด (จะกลับไปใช้ตัวดึงปกติ) */
function cpJinaHead_(head, md, noEng) {
  if (!md) head['X-Return-Format'] = 'html';
  var jk = '';
  try { jk = prop_('JINA_KEY'); } catch (e) { jk = ''; }
  if (!jk) return head;                       /* ไม่มีบัตร = ห้ามสั่ง engine (โควต้าต้องมีบัตร) */
  head['Authorization'] = 'Bearer ' + jk;
  var eng = '';
  try { eng = prop_('FB_ENGINE'); } catch (e2) { eng = ''; }
  if (!eng) eng = 'browser';
  if (eng !== '-' && !noEng) head['X-Engine'] = eng;
  return head;
}

/** ต่อที่อยู่ทางอ้อม + ติดหัวให้ถูกเจ้า — ตัวยิงทุกตัวต้องเรียกตัวนี้
 *  ทำไม: jina หมดเงิน/โดนกั้น (15 ต.ค. 69 วัดแล้ว ทุกทางฟรีตาย) ต้องสลับไปบริการ
 *  ดึงเว็บแบบมีคีย์ได้จากลิงก์ setprop FB_PROXY เลย ไม่ต้องแก้โค้ด
 *  - ลงท้าย "=" (เช่น ...?x-api-key=KEY&url=) → เข้ารหัส url ก่อนต่อ
 *  - หัวของ jina (Authorization/X-Engine) ติดไปเฉพาะตอนเป็น jina เท่านั้น
 *    ไม่งั้นคีย์ jina หลุดไปบริการอื่น */
function cpVia_(head, via, url, md, noEng) {
  var v = String(via);
  var target = /=$/.test(v) ? v + encodeURIComponent(url) : v + url;
  if (v.indexOf('jina.ai') >= 0) cpJinaHead_(head, md, noEng);
  return target;
}

/* ---------- ทางอ้อมหลายคีย์ FB_PROXY / FB_PROXY2 / FB_PROXY3 / FB_PROXY4 ----------
   ทำไม: คีย์ ScrapingAnt ฟรีได้ 10k เครดิต/เดือน เราใช้ ~930/วัน ใบเดียวหมดใน ~12 วัน
   (วัดจริง 27 ต.ค. 69 หมดแล้วตอบ 403 {"detail":"Requests quota limit reached..."} FABEL5 เงียบ 2 วัน)
   เจ้าของสั่ง 28 ต.ค. 69: 3 ใบ "สลับตามเวลา auto"
   - สลับ: แบ่งวัน (เวลาไทย) เท่า ๆ กันตามจำนวนใบ ช่วงละใบ เครดิตจะลดพร้อม ๆ กัน
     4 ใบ = 00-06 / 06-12 / 12-18 / 18-24 (เพิ่มใบ 4 ตามที่เจ้าของส่งมา 28 ต.ค. 69)
   - ใบไหนตอบ quota limit = จดว่าหมด 24 ชม. แล้วยิงซ้ำด้วยใบถัดไปทันที · ครบ 24 ชม. ลองใหม่เอง
     (ใบเครดิตกลับมาเมื่อไหร่ ก็กลับเข้าวงเอง ไม่ต้องตั้งอะไร)
   จดด้วยรอยนิ้ว (hash) ไม่ใช่ตัวคีย์ — ค่าใน FB_PROXY_DEAD ไม่ต้องกลัวหลุด */
var CP_DEAD_MS = 24 * 3600 * 1000;
var CP_DAY_MS = 24 * 3600 * 1000;

/* ใบตาย = หมดโควต้า หรือบัญชีถูกลบ ("API token is wrong" — วัดจริง 31 ต.ค. 69 ใบ 2 กับ 4
   ตอบแบบนี้ ของเดิมไม่นับเป็นใบตาย เลยวนยิงใบตายทุกครั้ง ภาระไปกองที่ใบ 1 ใบเดียว) */
function cpQuotaOut_(code, body) {
  var b = String(body || '');
  return code === 403 && (b.indexOf('quota limit') >= 0 || b.indexOf('API token is wrong') >= 0);
}

/* ---------- ScrapingAnt: forebet จับเบราว์เซอร์ได้แล้ว (31 ต.ค. 69) ----------
   ffdiag ของจริง: browser=true ตอบ 423 "Our browser was detected" ทุกครั้ง (FABEL5 เงียบ 1 วัน)
   วัดแล้ว browser=false + proxy_country ได้ฟีดเต็ม 4-5 MB ~ครึ่งหนึ่งของครั้ง 2-12 วินาที
   ใบละ 1 เครดิต (เดิม 10) · ใบที่ล้ม 423/409 ไม่คิดเครดิต → ยิงซ้ำเปลี่ยนประเทศได้ไม่เปลือง
   409 = แผนฟรียิงพร้อมกันได้ใบเดียว (อีกงานกำลังใช้คีย์อยู่) → รอแล้วยิงใหม่
   หน้าเว็บที่ได้หน้ากันบอทกลับมา → ลองแบบเบราว์เซอร์ (ลิงก์เดิมตามที่ตั้ง) ปิดท้ายครั้งเดียว */
var CP_ANT_TRIES = 6;
var CP_ANT_COUNTRY = ['US', 'GB', 'DE', 'FR', 'NL', 'CA'];

function cpIsAnt_(v) { return String(v).indexOf('scrapingant.com') >= 0; }

function cpAntVia_(v, i) {
  var s = String(v).replace(/([?&])(browser|proxy_country)=[^&]*/g, '$1')
                   .replace(/&{2,}/g, '&').replace('?&', '?');
  var j = s.lastIndexOf('url=');
  if (j < 0) return String(v);
  var add = 'browser=false&proxy_country=' + CP_ANT_COUNTRY[i % CP_ANT_COUNTRY.length] + '&';
  if (s.charAt(j - 1) !== '?' && s.charAt(j - 1) !== '&') add = '&' + add;
  return s.slice(0, j) + add + s.slice(j);
}

function cpAntRetry_(code) { return code === 423 || code === 409; }

function cpBotPage_(r) {
  return r.code === 200 && String(r.body).slice(0, 3000).indexOf('Just a moment') >= 0;
}

function cpTag_(v) {
  var s = String(v), h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function cpDeadMap_() {
  try { return JSON.parse(prop_('FB_PROXY_DEAD') || '{}') || {}; } catch (e) { return {}; }
}

function cpMarkDead_(via) {
  var m = cpDeadMap_();
  m[cpTag_(via)] = new Date().getTime();
  PropertiesService.getScriptProperties().setProperty('FB_PROXY_DEAD', JSON.stringify(m));
}

/** ใบลำดับที่เท่าไหร่ของช่วงนี้ — แบ่งวันเวลาไทยเป็น n ช่วงเท่ากัน (0 = ช่วงหลังเที่ยงคืน) */
function cpSlot_(n) {
  n = n || 1;
  var ms = (new Date().getTime() + 7 * 3600 * 1000) % CP_DAY_MS;
  return Math.floor(ms / (CP_DAY_MS / n));
}

/** ทุกใบที่ตั้งไว้ (ตัดช่องว่าง/'-' ทิ้ง) — first = ใบหลักที่ตัวเรียกเลือกมาแล้ว */
function cpProxyList_(first) {
  var raw = [first === undefined ? prop_('FB_PROXY') : first, prop_('FB_PROXY2'), prop_('FB_PROXY3'),
             prop_('FB_PROXY4')];
  var out = [];
  for (var i = 0; i < raw.length; i++) if (raw[i] && raw[i] !== '-') out.push(raw[i]);
  return out;
}

/** ใบของช่วงเวลานี้ ถ้าหมดอยู่ก็ใบถัดไปที่ยังไม่หมด · หมดทุกใบ = ใบของช่วงนี้ (ได้ 403 ไปเป็นหลักฐาน) */
function cpPickLive_(list) {
  var n = list.length;
  if (!n) return '';
  var dead = cpDeadMap_(), now = new Date().getTime(), s = cpSlot_(n) % n;
  for (var i = 0; i < n; i++) {
    var v = list[(s + i) % n];
    var t = dead[cpTag_(v)];
    if (!t || now - t > CP_DEAD_MS) return v;
  }
  return list[s];
}

/** ยิงผ่านทางอ้อม — ใบนี้หมดโควต้า = จดไว้แล้วไล่ยิงใบถัดไปจนกว่าจะเจอใบที่ยังมีเครดิต
 *  (ตัวยิงทั้ง 3 ใช้ตัวนี้: cpGet_ / fbFetch_ / tfGet_) */
function cpFetchVia_(baseHead, via, url, md, noEng) {
  function hit(v) {
    var head = {};
    for (var k in baseHead) head[k] = baseHead[k];
    var r = UrlFetchApp.fetch(cpVia_(head, v, url, md, noEng), { method: 'get',
      muteHttpExceptions: true, followRedirects: true, headers: head });
    return { code: r.getResponseCode(), body: r.getContentText() };
  }
  function once(v) {
    if (!cpIsAnt_(v)) return hit(v);
    var r;
    for (var i = 0; i < CP_ANT_TRIES; i++) {
      if (i && r.code === 409) Utilities.sleep(3000);
      r = hit(cpAntVia_(v, i));
      if (!cpAntRetry_(r.code)) break;
    }
    if (cpBotPage_(r) && /browser=true/.test(v)) r = hit(v);
    return r;
  }
  var res = once(via), tried = {};
  tried[via] = 1;
  while (cpQuotaOut_(res.code, res.body)) {
    cpMarkDead_(via);
    via = cpPickLive_(cpProxyList_());
    if (!via || tried[via]) break;
    tried[via] = 1;
    res = once(via);
  }
  return res;
}

/** ยิงเอา "ข้อความดิบ" มา 1 หน้า — ใช้กับฟีด JSON และหน้า markdown
 *  md=true  → ห้ามใส่ X-Return-Format:html เพราะตัวแกะของ FabScan อ่าน markdown
 *  ตรงก่อน แล้วค่อยอ้อม: ฟีด getrs.php ยิงตรงติดบ่อย (ไม่ใช่หน้าเว็บ Cloudflare ไม่ค่อยกั้น) */
function cpGet_(url, via, md, noEng) {
  var head = { 'User-Agent': CP_UA, 'Accept': '*/*' };
  if (via) {
    var v = cpFetchVia_(head, via, url, md, noEng);
    return { code: v.code, body: cpUnwrap_(v.body) };
  }
  head['Referer'] = 'https://www.forebet.com/';
  var r = UrlFetchApp.fetch(url, { method: 'get', muteHttpExceptions: true,
                                   followRedirects: true, headers: head });
  return { code: r.getResponseCode(), body: cpUnwrap_(r.getContentText()) };
}

/** แกะห่อ HTML ที่ตัวดึงแบบเบราว์เซอร์ (ScrapingAnt) ครอบฟีด JSON มา
 *  วัดจริง 15 ต.ค. 69: ได้ <html><head></head><body>[[{...}]]</body></html> 649 KB
 *  ของครบแต่ fbFeedOk_ ตกเพราะไม่จบด้วย ']' — แกะเฉพาะใบที่ข้างในขึ้นต้นด้วย '[['
 *  หน้าเว็บจริง (มี <head> ไม่ว่าง) ไม่แตะ */
function cpUnwrap_(t) {
  var s = String(t || '');
  var A = '<html><head></head><body>', Z = '</body></html>';
  var i = s.indexOf(A);
  if (i < 0 || s.slice(0, i).trim() !== '') return s;
  var j = s.lastIndexOf(Z);
  if (j < i || s.slice(j + Z.length).trim() !== '') return s;
  var x = s.slice(i + A.length, j).trim();
  if (x.slice(0, 5).toLowerCase() === '<pre>') x = x.slice(5).trim();
  if (x.slice(-6).toLowerCase() === '</pre>') x = x.slice(0, -6).trim();
  if (x.slice(0, 2) !== '[[') return s;
  return x.split('&lt;').join('<').split('&gt;').join('>')
          .split('&nbsp;').join(' ').split('&amp;').join('&');
}

/** ฟีดครบใบไหม — HTTP 200 เชื่อไม่ได้
 *  วัดจริง 21 ก.ย. 69: ทางอ้อมคายมาครึ่งใบ ~526 ไบต์ ตัดกลางคำ (`"insight_link`)
 *  ตัวแกะเลยได้ 0 คู่ แล้วตัวเกรดไปฟ้อง "หาไม่เจอ" ทั้งที่ของมีอยู่
 *  ใบจริงปิดท้ายด้วย ']' เสมอ — ใบขาดจบกลางคำ */
function fbFeedOk_(t) {
  var s = String(t || '').trim();
  return s.indexOf('[[') >= 0 && s.charAt(s.length - 1) === ']';
}

/** ฟีด getrs.php — ยิงตรงก่อน (เร็ว) โดนกั้นค่อยอ้อม
 *  ✅ วัดความครบทุกใบ ไม่ใช่แค่ code 200 (ดู fbFeedOk_)
 *  ✅ ใบขาดยิงซ้ำได้ 1 ครั้ง — วัดแล้วมันพังเป็นใบ ๆ (09-17 ได้ 526 แล้วยิงซ้ำได้ 367,230) */
/** ครึ่งใบที่ยาวที่สุดที่เก็บได้ — หน้าเออเร่อ/หน้ากันบอท (ไม่มี '[[') ไม่นับ */
function fbFeedPart_(body, best) {
  var s = String(body || '');
  return (s.indexOf('[[') >= 0 && s.length > best.length) ? s : best;
}

function fbFetchJsonText_(url) {
  var best = '';
  try {
    var r = cpGet_(url, '', true);
    if (r.code === 200 && fbFeedOk_(r.body)) return r.body;
    if (r.code === 200) best = fbFeedPart_(r.body, best);
  } catch (e) { }
  var via = fbProxy_();
  if (!via) return best;
  var n = cpIsAnt_(via) ? 1 : 2;   /* ScrapingAnt ยิงซ้ำในตัวแล้ว (cpFetchVia_) รอบสองแค่กินเวลา */
  for (var i = 0; i < n; i++) {
    try {
      var r2 = cpGet_(url, via, true, i === 1);
      if (r2.code === 200 && fbFeedOk_(r2.body)) return r2.body;
      if (r2.code === 200) best = fbFeedPart_(r2.body, best);
    } catch (e2) { }
  }
  return best;   /* ได้ครึ่งใบดีกว่าไม่ได้เลย — แต่ไม่เงียบ ตัวเรียกเห็นของน้อยผิดปกติเอง */
}

/** หน้าเว็บ forebet แบบ markdown (ผ่านทางอ้อม) — ยิงตรงไม่มีประโยชน์ วัดแล้วโดน 403 ทุกครั้ง */
function fbFetchForebetText_(url) {
  var via = fbProxy_();
  if (!via) return '';
  try {
    var r = cpGet_(url, via, true);
    return r.code === 200 ? r.body : '';
  } catch (e) { return ''; }
}

/* ==========================================================
   ตัวแกะสกอร์จริงจากหน้า forebet — ย้ายมาจาก PIKTAX FootballTips.gs
   ใช้เกรดผล /talkfootball · หน้าที่กินคือ markdown ที่ได้จาก fbFetchForebetText_
   ========================================================== */

function fbNorm_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
}

/* โครงจริงของบล็อกหนึ่งคู่ (นับจากบรรทัดลิงก์):
     +0  [ชื่อบ้านชื่อเยือน MM/DD/YYYY h:mm AM](https://www.forebet.com/en/football/matches/slug-2419777)
     +16 '90' / 'HT' / ''      ← สถานะ
     +18 '**2 - 2**(2 - 1)'    ← ผลจริงเต็มเวลา (ในวงเล็บ = ครึ่งแรก) ตัวหนาเสมอ
   slug มีตัวใหญ่/%xx ได้ (เคยตกหล่นไป 3 คู่/หน้า) */
var FB_LINK_RE = /\[(.+?)\s+\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}\s*(?:[AP]M)?\]\(https:\/\/www\.forebet\.com\/en\/football\/matches\/[A-Za-z0-9.%\-]+?-(\d+)\)/;

/** คืน map 2 ชนิดคีย์: '#<id>' (แม่นสุด) และ '<ชื่อบ้าน+ชื่อเยือน ตัดอักขระ>' (สำรอง) */
function fbParseScores_(text) {
  var map = {};
  if (!text) return map;
  var lines = String(text).split('\n');
  for (var i = 0; i < lines.length; i++) {
    var lm = lines[i].match(FB_LINK_RE);
    if (!lm) continue;
    var names = lm[1].trim(), mid = lm[2];
    var status = '', sc = null;
    for (var j = i + 1; j < Math.min(i + 26, lines.length); j++) {
      if (FB_LINK_RE.test(lines[j])) break;         // ถึงคู่ถัดไปแล้ว
      var ln = lines[j].trim();
      if (!ln) continue;
      var sm = ln.match(/^\*\*(\d+)\s*[-–]\s*(\d+)\*\*\s*(?:\((\d+)\s*[-–]\s*(\d+)\))?/);
      if (sm) {
        sc = [parseInt(sm[1], 10), parseInt(sm[2], 10)];
        if (sm[3] != null) { sc[2] = parseInt(sm[3], 10); sc[3] = parseInt(sm[4], 10); }
        break;
      }
      if (/^(FT|AET|AP|Pen\.?|HT|\d{1,3})$/i.test(ln)) status = ln;
    }
    if (!sc) continue;                               // ยังไม่เตะ/ไม่มีสกอร์
    // เอาเฉพาะที่ "จบแล้ว" — กำลังเตะอยู่ห้ามเกรด (นำ 2-0 ครึ่งแรก จบจริง 2-1 คนละเรื่อง)
    if (!/^(90|FT|AET|AP|Pen\.?)$/i.test(status)) continue;
    map['#' + mid] = sc;
    var nk = fbNorm_(names);
    if (nk && !(nk in map)) map[nk] = sc;
  }
  return map;
}

/** หาสกอร์: id ก่อน (แม่นสุด) → ชื่อบ้าน+เยือนต่อกัน → เผื่อชื่อเป็น substring กัน */
function fbLookupScore_(scores, home, away, mid) {
  if (mid && scores['#' + mid]) return scores['#' + mid];
  var h = fbNorm_(home), a = fbNorm_(away);
  if (!h || !a) return null;
  if (scores[h + a]) return scores[h + a];
  for (var k in scores) {
    if (k.charAt(0) === '#') continue;
    if (k.indexOf(h) === 0 && k.length > h.length && k.substring(k.length - a.length) === a) return scores[k];
  }
  return null;
}

/* ==========================================================
   ตัวช่วยของฝั่งหวย (ย้ายมาจาก PIKTAX) — ตัวเดียวจริงอยู่ที่นี่
   ========================================================== */

/** ปีอะไรก็ได้ → ค.ศ. 4 หลัก · 69 → 2569 → 2026 · คืน 0 ถ้าอ่านไม่ออก
 *  ต้นเหตุเดิม: ผู้ใช้พิมพ์ปีไทย 2 หลัก ("21/7/69") แล้วโค้ดเอาไปทำ Date ตรงๆ */
function ceYear_(y) {
  y = parseInt(y, 10);
  if (isNaN(y)) return 0;
  if (y < 100) y += 2500;      // 69 → พ.ศ. 2569
  if (y > 2400) y -= 543;      // พ.ศ. → ค.ศ.
  return (y >= 1900 && y <= 2200) ? y : 0;
}

/** ห้องแชทเจ้าของ — บอทเก่ามีหลายคน บอทนี้มีคนเดียว (TG_CHAT) */
function getTgChatId_() { return tgChat_(); }

/** ส่งข้อความแบบ "บังคับให้ตอบกลับ" — ใช้ตอนบอทถามผลหวย
 *  ต้อง force_reply เพราะตัวรับผล (lotCatchReply_) ดูจากบรรทัดที่ผู้ใช้ Reply มา
 *  ถ้าส่งธรรมดา ผู้ใช้พิมพ์เลขลอยๆ จะไม่รู้ว่าเป็นของหวยตัวไหน */
function tgSendForceReply_(chatId, text) {
  return tgApi_('sendMessage', {
    chat_id: String(chatId || tgChat_()),
    text: String(text),
    reply_markup: JSON.stringify({ force_reply: true, selective: false })
  });
}

/* ==========================================================
   ทางที่ "เครื่องขูดบน GitHub Actions" เรียก — ย้ายมาจากบอทเก่า (PIKTAX)
   เครื่องขูดพูดภาษาเก่า: ?admin=<กุญแจ>&action=<ชื่อ>  และ  ?ff=<url>
   ตัวแปลภาษาอยู่หัว doGet ใน Api.gs — ที่นี่มีแต่เนื้องาน
   ========================================================== */

/* ?ff= เป็นทางเดียวที่ "ไม่มีกุญแจ" (ฝั่ง python ไม่ได้ส่งมาแต่ไหนแต่ไร)
   จึงต้องล็อกไว้ที่ forebet.com เท่านั้น ไม่งั้นมันคือพร็อกซีเปิดให้คนทั้งโลกใช้ */
var FF_HOST = 'forebet.com';

function ffAllowed_(url) {
  var m = String(url || '').match(/^https:\/\/([^\/?#]+)/i);
  if (!m) return false;
  var host = m[1].toLowerCase().replace(/:\d+$/, '');
  return host === FF_HOST || host.slice(-(FF_HOST.length + 1)) === '.' + FF_HOST;
}

/* ตรวจว่าทางดึงทางไหนพัง — คายแค่ code/ยาว/หัวข้อความ ห้ามคายกุญแจ */
function ffDiag_(url) {
  url = String(url || '').trim();
  if (!ffAllowed_(url)) return { ok: false, เหตุ: 'BAD_URL' };
  var via = fbProxy_(), out = [];
  function one(name, v, noEng) {
    var t0 = new Date().getTime();
    try {
      var r = cpGet_(url, v, true, noEng);
      var b = String(r.body || '');
      out.push({ ทาง: name, code: r.code, ยาว: b.length,
                 ใบจริง: fbFeedOk_(b), หัว: b.slice(0, 120),
                 วินาที: Math.round((new Date().getTime() - t0) / 1000) });
    } catch (e) {
      out.push({ ทาง: name, code: 0, หัว: String(e).slice(0, 120) });
    }
  }
  one('ตรง', '', false);
  if (via) { one('อ้อม+engine', via, false); one('อ้อมเปล่า', via, true); }
  return { ok: true, มีกุญแจ: !!prop_('JINA_KEY'), ผล: out };
}

/** คืน "ข้อความดิบ" ของหน้า forebet · ล้มแล้วคืนป้ายสั้น ๆ
 *  ป้าย BAD_URL / FETCH_ERR คือสัญญาเดิมกับฝั่ง python (มันเช็กคำขึ้นต้นพวกนี้)
 *  และสั้นกว่า 500 ตัวอักษร ฝั่ง forebet_api จึงนับเป็นล้มแล้วยิงซ้ำเอง */
function ffFetch_(url) {
  url = String(url || '').trim();
  if (!ffAllowed_(url)) return 'BAD_URL';
  var t = fbFetchJsonText_(url);            /* ตรงก่อน (ฟีด getrs.php) แล้วค่อยอ้อม markdown */
  if (t) return t;
  t = fbFetchForebetText_(url);             /* ยิงซ้ำทางอ้อม — กัน 429 ชั่วคราว */
  return t || 'FETCH_ERR';
}

/** ?action=notify&text=.. — ทางสำรองของ fb_watch และทางเดียวของ fb_pick
 *  ต้องมีคำว่า "notify OK" ในคำตอบ ฝั่ง python เช็กคำนี้ตรง ๆ */
function notify_(text) {
  text = String(text || '').trim();
  if (!text) return 'notify: ไม่มี text';
  if (!tgChat_()) return 'notify: ยังไม่มี TELEGRAM_CHAT_ID (ทัก /start ก่อน)';
  var mid = f5Send_(text);
  if (!mid) return 'notify: ส่ง Telegram ไม่ผ่าน';
  return 'notify OK ' + mid;
}

/* ---------- ตั้งค่าลับจากลิงก์ (อยู่หลังด่านกุญแจแล้ว) ----------
   บทเรียนจากบอทเก่า: หน้า Script Properties แทบกดไม่ได้บนมือถือ
   ของที่ต้องตั้งจึงต้องมีทางตั้งผ่านลิงก์เสมอ
   ⚠️ คายกลับได้แค่ "ตั้งแล้ว / ยาวกี่ตัว" ห้ามคายค่าจริงออกไป
   ⚠️ APP_KEY ไม่อยู่ในรายชื่อ — ทับกุญแจประตูตัวเองไม่ได้ */
var CFG_ALLOW = ['GH_TOKEN', 'JINA_KEY', 'FB_PROXY', 'FB_PROXY2', 'FB_PROXY3', 'FB_PROXY4', 'FB_ENGINE', 'FB_TZ_SHIFT', 'FOREBET_URL',
                 'TG_TOKEN', 'TG_HOOK_KEY', 'SCRAPER_KEY', 'API_FOOTBALL_KEY', 'STAR_KEY', 'STAR_VIEW_KEY'];

/* ตั้งกุญแจใบที่ 2 (SCRAPER_KEY) ได้ "ครั้งเดียว" ตอนที่ยังว่างอยู่
   ทำไมต้องมี: กุญแจตัวจริง APP_KEY อยู่ใน Script Properties อ่านจากข้างนอกไม่ได้เลย
   เครื่องขูดบน GitHub Actions จึงต้องมีกุญแจของตัวเองที่ตั้งได้จากข้างนอก 1 ครั้ง
   ตั้งแล้วประตูนี้ปิดถาวร (ตอบ "ตั้งไปแล้ว") จะเปลี่ยนต้องมีกุญแจเดิมแล้วใช้ ?p=setprop
   ห้ามคายค่ากลับ คายแค่ยาวกี่ตัว */
function claimKey_(v) {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('SCRAPER_KEY')) return { ok: false, error: 'ตั้งไปแล้ว เปลี่ยนทางนี้ไม่ได้' };
  v = String(v == null ? '' : v).trim();
  if (v.length < 24) return { ok: false, error: 'กุญแจสั้นเกินไป ต้องอย่างน้อย 24 ตัว' };
  p.setProperty('SCRAPER_KEY', v);
  return { ok: true, ผล: 'ตั้งแล้ว', ยาว: v.length };
}

function setProp_(name, val) {
  name = String(name || '').trim();
  if (CFG_ALLOW.indexOf(name) < 0) return { ok: false, error: 'ตั้งได้เฉพาะ ' + CFG_ALLOW.join(' / ') };
  var p = PropertiesService.getScriptProperties();
  var v = String(val == null ? '' : val);
  if (v === '') { p.deleteProperty(name); return { ok: true, ชื่อ: name, ผล: 'ลบแล้ว' }; }
  p.setProperty(name, v);
  return { ok: true, ชื่อ: name, ผล: 'ตั้งแล้ว', ยาว: v.length };
}

function cfgStat_() {
  var p = PropertiesService.getScriptProperties();
  var o = {};
  CFG_ALLOW.concat(['APP_KEY', 'SHEET_ID', 'TG_CHAT']).forEach(function (k) {
    /* คายแค่ "ตั้งแล้ว/ยังไม่ได้ตั้ง" กับความยาว ห้ามคายค่าจริง */
    var v = p.getProperty(k);
    o[k] = v ? ('ตั้งแล้ว (' + String(v).length + ' ตัว)') : 'ยังไม่ได้ตั้ง';
  });
  /* โหมดรับข้อความ (ดึงเอง/webhook) ไม่ใช่ความลับ แต่เป็นตัวชี้เป็นชี้ตายของงานอัตโนมัติ
     ไม่โชว์ไว้ตรงนี้ เวลาบอทเงียบจะไล่ไม่ถูกว่าโหมดมันเปลี่ยนไปหรือเปล่า */
  try { o['TG_MODE'] = tgMode_(); } catch (e) { o['TG_MODE'] = '?'; }
  return { ok: true, ค่า: o };
}

/** ลองยิง API บอลเจ้าอื่นตรงจาก GAS (ไม่ผ่านพร็อกซี) — คายแค่ code/ขนาด/หัว 120 ตัว */
function apiProbe_() {
  var d = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  var urls = {
    sportscore: 'https://sportscore.com/api/v1/fixtures/?sport=football&status=finished&limit=5&date=' + d,
    sportscore_live: 'https://sportscore.com/api/widget/matches/?sport=football&limit=3',
    moviodds: 'https://moviodds.com/odds?groups=40',
    moviodds_res: 'https://moviodds.com/results?sport=soccer'
  };
  var out = {};
  Object.keys(urls).forEach(function (k) {
    var t0 = new Date().getTime();
    try {
      var r = UrlFetchApp.fetch(urls[k], { muteHttpExceptions: true, followRedirects: true,
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' } });
      var b = r.getContentText();
      out[k] = { code: r.getResponseCode(), ยาว: b.length, หัว: b.slice(0, 120),
                 วินาที: Math.round((new Date().getTime() - t0) / 1000) };
    } catch (e) { out[k] = { code: 0, หัว: String(e).slice(0, 120) }; }
  });
  return { ok: true, ผล: out };
}
