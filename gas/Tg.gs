/* Tg.gs — บอทเทเลแกรมของโปรเจกต์นี้ (คนละตัวกับ PIKTAX ห้ามปนกัน)

   มีไว้ทำอะไร: สั่งงานจากมือถือโดยไม่ต้องเปิดหน้าเว็บ
     - ดูบิลที่ยังไม่รู้ผล / สรุปกำไรขาดทุน / คู่ที่จะเตะวันนี้
     - ใส่สกอร์จบเกม แล้วมันคิดเงินให้ทันที (ทางเดียวกับ ?p=score)

   กฎของไฟล์นี้:
   1. โทเคนอยู่ใน Script Property `TG_TOKEN` เท่านั้น ห้ามโผล่ในไฟล์/ในข้อความตอบ
   2. ทางเข้า webhook มีกุญแจของตัวเอง `TG_HOOK_KEY` — คนละดอกกับ APP_KEY
      เพราะที่อยู่ webhook ไปนอนอยู่บนเซิร์ฟเวอร์เทเลแกรม จะเอากุญแจหน้าเว็บไปฝากไม่ได้
   3. ยังไม่ตั้งกุญแจ = ปิดตาย ไม่ใช่เปิดหมด (บทเรียน ADMIN_KEY ของ PIKTAX)
   4. คุยด้วยได้คนเดียวคือเจ้าของ (`TG_CHAT`) — ยังไม่ตั้ง ตอบได้แค่บอกเลขห้องให้ไปตั้ง
   5. ตอบไม่ได้ก็ต้องบอกว่าทำไม ห้ามเงียบ ห้ามเดาตัวเลขเงิน
*/

var TG_API_ = 'https://api.telegram.org/bot';

function tgTok_()  { return prop_('TG_TOKEN'); }
function tgChat_() { return prop_('TG_CHAT'); }

/** ยิงคำสั่งไปหาเทเลแกรม — พังก็คืนก้อนบอกเหตุ ห้าม throw ออกไปให้ webhook ตอบ 500
    (เทเลแกรมเห็น 500 แล้วจะยิงซ้ำ ๆ จนกลายเป็นข้อความซ้ำ) */
function tgApi_(method, payload) {
  var tok = tgTok_();
  if (!tok) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_TOKEN' };
  try {
    var res = UrlFetchApp.fetch(TG_API_ + tok + '/' + method, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload || {}),
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    var body = {};
    try { body = JSON.parse(res.getContentText()) || {}; } catch (e) { body = {}; }
    return { ok: code === 200 && body.ok === true, code: code,
             error: body.description || '', result: body.result || null };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/** แตกข้อความยาวเป็นหลายก้อน
    เทเลแกรมเกิน 4096 ตัวอักษร = "ไม่ส่งให้เลย" (ไม่ใช่ตัดท้ายให้) เจ้าของจะเห็นเป็นบอทเงียบ
    ตัดตรงขึ้นบรรทัดใหม่ก่อน ถ้าบรรทัดยาวผิดปกติค่อยตัดดิบ ๆ */
function tgChunks_(text, lim) {
  var NLC = String.fromCharCode(10);   /* เขียนเป็นรหัสตัวอักษร กันตัวหนีบรรทัดหายตอนแก้ไฟล์ */
  var s   = String(text == null ? '' : text);
  var max = lim || 3900;
  var out = [];
  while (s.length > max) {
    var cut = s.lastIndexOf(NLC, max);
    if (cut < max / 2) cut = max;
    out.push(s.slice(0, cut));
    s = s.slice(cut);
    if (s.charAt(0) === NLC) s = s.slice(1);
  }
  out.push(s);
  return out;
}

function tgSend_(chatId, text, opt) {
  /* reply_markup ติดไปทุกข้อความ - เทเลแกรมจำปุ่มชุดล่าสุดของห้อง
     ถ้าส่งบางข้อความไม่ติด ปุ่มจะหายไปเฉยๆ ตอนเจ้าของกำลังใช้อยู่
     ยาวเกินลิมิตก็แตกให้ที่นี่จุดเดียว ทางเรียกทุกทางจะได้ไม่ต้องนับเอง */
  var parts = tgChunks_(text, 3900);
  var res   = { ok: false, error: 'ไม่มีข้อความให้ส่ง' };
  for (var i = 0; i < parts.length; i++) {
    var body = { chat_id: chatId, text: parts[i], disable_web_page_preview: true,
                 reply_markup: JSON.stringify(tgKeyboard_()) };
    /* html เฉพาะคนเรียกที่ขอเอง (ตอนนี้มีแค่ /talkfootball) และต้อง escape มาเองแล้ว
       ก้อนถูกตัดตรงขึ้นบรรทัดใหม่ → แท็กที่เปิด-ปิดในบรรทัดเดียวไม่ขาดกลางก้อน */
    if (opt && opt.html) body.parse_mode = 'HTML';
    res = tgApi_('sendMessage', body);
    if (!res.ok) return res;   /* ก้อนแรกไม่ไป ก้อนหลังก็ไม่ต้องยิงให้เปลือง */
  }
  return res;
}

/** ส่งหาเจ้าของ — ใช้ตอนบอทอยากบอกเองโดยไม่มีใครถาม */
function tgTell_(text) {
  var c = tgChat_();
  if (!c) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_CHAT' };
  return tgSend_(c, text);
}

/* ---------- ผูก webhook ----------
   เรียกจากลิงก์ที่เจ้าของกดเอง (?p=hook) เพราะโปรเจกต์นี้ไม่มี trigger
   url = ที่อยู่เว็บแอปตัวนี้ ไม่ใช่ความลับ (อยู่ในไฟล์หน้าเว็บอยู่แล้ว) */
function tgHookUrl_(execUrl) {
  var s = prop_('TG_HOOK_KEY');
  if (!s) return '';
  return String(execUrl || '') + '?p=tg&s=' + encodeURIComponent(s);
}

function tgSetHook_(execUrl) {
  if (!tgTok_()) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_TOKEN ที่ Script Properties' };
  if (!prop_('TG_HOOK_KEY')) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_HOOK_KEY ที่ Script Properties' };
  /* จำที่อยู่เว็บแอปไว้ตั้งแต่ครั้งแรก ครั้งต่อไปกด ?p=hook เปล่า ๆ ก็ผูกใหม่ได้
     เพราะเวลาบอทเงียบ เจ้าของอยู่หน้ามือถือ พิมพ์ที่อยู่ยาว ๆ ใหม่ไม่ไหว
     (ถามตัวเองไม่ได้ว่าที่อยู่ตัวเองคืออะไร ต้องใช้สิทธิ์ script.scriptapp ซึ่งจะบังคับให้กดอนุญาตใหม่ทั้งชุด) */
  var u = String(execUrl || '').trim() || String(prop_('EXEC_URL') || '');
  if (!u) return { ok: false, error: 'ไม่รู้ที่อยู่เว็บแอป ส่ง &url= มาด้วย' };
  execUrl = u;
  var r = tgApi_('setWebhook', {
    url: tgHookUrl_(execUrl),
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true
  });
  if (r.ok === true) {
    try { PropertiesService.getScriptProperties().setProperty('EXEC_URL', execUrl); } catch (e) { /* จำไม่ได้ก็ไม่เป็นไร */ }
  }
  /* ห้ามคาย url กลับออกไป เพราะในนั้นมีกุญแจ */
  return { ok: r.ok, error: r.error || '', 'ผูกแล้ว': r.ok === true };
}

/** สวิตช์ปิดบอท — ถอน webhook ทิ้ง เทเลแกรมจะเลิกยิงมาหาเราทันที
    ทำเป็นลิงก์เพราะเจ้าของอยู่บนมือถือ หน้า Script Properties กดยาก
    เปิดใหม่ = ยิง ?p=hook&url=... เหมือนเดิม ไม่ต้องตั้งอะไรใหม่
    drop_pending_updates = ล้างคิวที่ค้างอยู่ด้วย ไม่งั้นเปิดกลับมาแล้วของเก่าเด้งตาม */
function tgOffHook_() {
  if (!tgTok_()) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_TOKEN ที่ Script Properties' };
  var r = tgApi_('deleteWebhook', { drop_pending_updates: true });
  return { ok: r.ok, error: r.error || '', 'ปิดแล้ว': r.ok === true };
}

/* ---------- โหมดรับสาย: "ดึงเอง" แทนให้เทเลแกรมยิงมา ----------
   ทำไมต้องมี: Apps Script ตอบ POST เป็น 302 เสมอ เทเลแกรมนับว่าส่งไม่ถึง
   เลยยิงใบเดิมซ้ำไม่เลิกจนคิวตัน = บอทเงียบ (ต้นเหตุเดียวกับที่ tgFixQueue_ คอยล้าง)
   บอทเก่า (PIKTAX) ไม่เคยเจอปัญหานี้เลย เพราะมัน "ไม่มี webhook" —
   มันเดินไปถามเทเลแกรมเองเป็นรอบ ๆ ฝั่งโน้นจึงไม่แคร์ว่าเราตอบโค้ดอะไรกลับ
   ที่นี่ไม่มี trigger (ตั้งใจ ไม่ใส่สิทธิ์ script.scriptapp) จึงให้ตัวเฝ้าข้างนอก
   (fb-watch บน GitHub Actions) เป็นคนกดนาฬิกาแทน: ยิง ?p=poll ทุก ~30 วินาที
   กติกา:
     - webhook กับ getUpdates อยู่ด้วยกันไม่ได้ (เทเลแกรมตอบ 409) เปิดโหมดนี้ = ถอนฮุกทิ้ง
     - ถอนแบบ "ไม่ล้างคิว" เพราะของที่ค้างคือของที่ยังไม่ได้ตอบ ปล่อยให้ getUpdates มาเก็บ
       (ใบที่ตอบไปแล้วมีด่าน tgFresh_ กันซ้ำอยู่)
     - offset ต้องจด "ก่อน" ลงมือตอบ ไม่งั้นใบที่ทำให้พังจะวนกลับมาพังซ้ำทุกรอบตลอดกาล */
var TG_POLL_MAX_ = 20;   /* ต่อรอบ — เหลือค้างก็รอบหน้ามาเก็บ ห้ามยาวจนชนเพดานเวลาของ GAS */

function tgMode_() { return String(prop_('TG_MODE') || '') === 'poll' ? 'poll' : 'hook'; }

/** เปิดโหมดดึงเอง — ถอน webhook ทิ้งแล้วจำโหมดไว้ */
function tgPollOn_() {
  if (!tgTok_()) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_TOKEN ที่ Script Properties' };
  var r = tgApi_('deleteWebhook', {});   /* ห้ามใส่ drop_pending_updates ของค้างยังไม่ได้ตอบ */
  if (!r.ok) return { ok: false, error: r.error || 'ถอน webhook ไม่ได้' };
  try { PropertiesService.getScriptProperties().setProperty('TG_MODE', 'poll'); } catch (e) {}
  return { ok: true, 'โหมด': 'ดึงเอง' };
}

/** กลับไปโหมดให้เทเลแกรมยิงมา (ของเดิม) */
function tgPollOff_() {
  var u = String(prop_('EXEC_URL') || '');
  if (!u) return { ok: false, error: 'ยังไม่รู้ที่อยู่เว็บแอป ยิง ?p=hook&url=... หนึ่งครั้งก่อน' };
  try { PropertiesService.getScriptProperties().setProperty('TG_MODE', 'hook'); } catch (e) {}
  var r = tgSetHook_(u);
  return { ok: r.ok, error: r.error || '', 'โหมด': 'ฮุก' };
}

/** เดินไปถามเทเลแกรมเองหนึ่งรอบ แล้วตอบให้ครบทุกใบที่ค้าง */
function tgPoll_() {
  if (!tgTok_()) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_TOKEN ที่ Script Properties' };
  if (tgMode_() !== 'poll') return { ok: false, error: 'ยังไม่ได้เปิดโหมดดึงเอง (?p=pollon)' };
  /* ตัวเฝ้าข้างนอกยิงถี่ ๆ ได้ ห้ามให้ 2 รอบทำงานทับกัน ไม่งั้นตอบซ้ำ */
  var lock = null;
  try { lock = LockService.getScriptLock(); } catch (e) { lock = null; }
  if (lock && !lock.tryLock(2000)) return { ok: true, 'ข้าม': 'รอบก่อนยังไม่เสร็จ', 'อ่าน': 0 };
  try {
    var ps = PropertiesService.getScriptProperties();
    var off = Number(ps.getProperty('TG_OFFSET') || 0) || 0;
    var r = tgApi_('getUpdates', { offset: off, limit: TG_POLL_MAX_, timeout: 0,
                                   allowed_updates: ['message', 'callback_query'] });
    if (!r.ok) return { ok: false, error: r.error || 'ถามเทเลแกรมไม่ได้' };
    var ups = r.result || [], n = 0, bad = 0;
    for (var i = 0; i < ups.length; i++) {
      var u = ups[i], id = Number(u && u.update_id) || 0;
      if (id >= off) { off = id + 1; try { ps.setProperty('TG_OFFSET', String(off)); } catch (e2) {} }
      try { tgMark_('ดึงเอง'); tgHandle_(u, Date.now()); n++; }
      catch (e3) { bad++; try { logEvent_('WARN', 'ตอบข้อความไม่สำเร็จ (ดึงเอง)'); } catch (e4) {} }
    }
    /* โปรเจกต์นี้ไม่มี trigger (ไม่ขอสิทธิ์ script.scriptapp) ตัวถามผลหวยจึงเกาะรอบนี้
       ตัวมันเช็คเวลา/งวดค้างเอง ไม่มีงานก็คืนเงียบ และห้ามทำให้การดึงข้อความพัง */
    try { lotAutoAsk_(); } catch (e6) {}
    return { ok: true, 'อ่าน': n, 'พลาด': bad, 'ยังมีต่อ': ups.length >= TG_POLL_MAX_ };
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (e5) {} }
  }
}

/** สภาพ webhook ตอนนี้ — ตัด url ทิ้งก่อนคาย เพราะมีกุญแจอยู่ในนั้น */
function tgHookInfo_() {
  var r = tgApi_('getWebhookInfo', {});
  if (!r.ok) return { ok: false, error: r.error || 'ถามไม่ได้' };
  var w = r.result || {};
  var u = String(w.url || ''), s = prop_('TG_HOOK_KEY');
  /* 'กุญแจตรง' = กุญแจที่ฝากไว้กับเทเลแกรม ตรงกับกุญแจตอนนี้ไหม
     ถ้าไม่ตรง = ทุกข้อความที่คนส่งมาโดนด่านตีกลับ {ok:false} บอทเลยเงียบสนิท
     เทียบข้างในนี้แล้วคืนแค่ จริง/เท็จ — ห้ามคายทั้ง url และกุญแจออกไป */
  return { ok: true,
    'ผูกอยู่': !!u,
    'กุญแจตรง': !!s && !!u && u.indexOf('s=' + encodeURIComponent(s)) >= 0,
    'คิวค้าง': Number(w.pending_update_count) || 0,
    'พลาดล่าสุด': String(w.last_error_message || ''),
    /* เวลาที่พลาด สำคัญพอ ๆ กับตัวข้อความ — เทเลแกรมเก็บ last_error ค้างไว้ไม่ล้างเอง
       ของเมื่อวานกับของเมื่อกี้หน้าตาเหมือนกันเป๊ะ ถ้าไม่ดูเวลา */
    'พลาดเมื่อ': w.last_error_date ? new Date(Number(w.last_error_date) * 1000).toISOString() : '' };
}

/* ---------- ล้างคิวค้างเอง ----------
   ต้นเหตุถาวร: Apps Script ตอบ POST เป็น 302 เสมอ (เด้งไป googleusercontent)
   เทเลแกรมนับ 302 = ส่งไม่ถึง เลยยิงใบเดิมซ้ำไม่เลิก ทั้งที่เราทำงานให้ไปแล้ว
   คิวโตขึ้นเรื่อย ๆ ของใหม่ต่อท้ายของเก่า สุดท้ายพิมพ์อะไรไปบอทก็เงียบ
   (ของจริง 2 ก.ย. 69: คิวค้าง 10 นิ่ง 7 นาที · พลาดล่าสุด "302 Found" ขยับทุกนาที
    · ฮุกล่าสุดขึ้น "ข้อความซ้ำ" = ใบหัวคิวคือใบที่เราจับไปทำแล้ว)
   แก้ที่ต้นเหตุไม่ได้ถ้าไม่มีเซิร์ฟเวอร์ตัวกลางมาตอบ 200 แทน จึงล้างคิวเป็นรอบแทน
   การล้างทิ้งของที่ยังไม่ได้อ่านไปด้วย เงื่อนไขเลยแน่นไว้ก่อน:
     คิวต้องถึง 5 ใบ · เงียบมาแล้ว 3 นาที (ไม่ล้างตอนของกำลังไหล) · ล้างถี่สุด 10 นาทีครั้ง */
var TGQ_MIN_ = 5, TGQ_QUIET_MS_ = 3 * 60 * 1000, TGQ_COOL_MS_ = 10 * 60 * 1000;

function tgFixQueue_(force) {
  if (!tgTok_()) return { ok: false, error: 'ยังไม่ได้ตั้ง TG_TOKEN ที่ Script Properties' };
  /* โหมดดึงเองไม่มี webhook ให้ล้าง และถ้าขืนไปผูกใหม่ getUpdates จะโดน 409 ทันที */
  if (tgMode_() === 'poll') return { ok: true, 'โหมด': 'ดึงเอง', 'ล้าง': false, 'เหตุผล': 'โหมดดึงเอง ไม่ได้ใช้ webhook' };
  var w = tgHookInfo_();
  if (!w.ok) return { ok: false, error: w.error || 'ถามสภาพ webhook ไม่ได้' };

  var q = Number(w['คิวค้าง']) || 0;
  var out = { ok: true, 'คิวค้าง': q, 'ล้าง': false, 'เหตุผล': '' };

  if (String(force || '') !== '1') {
    if (q < TGQ_MIN_) { out['เหตุผล'] = 'คิวยังไม่ถึง ' + TGQ_MIN_ + ' ใบ'; return out; }
    var hit = tgLastHit_(), t = hit && hit['เมื่อ'] ? Date.parse(hit['เมื่อ']) : 0;
    if (t && (Date.now() - t) < TGQ_QUIET_MS_) { out['เหตุผล'] = 'เพิ่งมีสายเข้า รอให้เงียบก่อน'; return out; }
    var at = Number(prop_('TG_FIX_AT') || 0);
    if (at && (Date.now() - at) < TGQ_COOL_MS_) { out['เหตุผล'] = 'เพิ่งล้างไป ยังไม่ครบรอบ'; return out; }
  }

  var u = String(prop_('EXEC_URL') || '');
  if (!u) { out.ok = false; out.error = 'ยังไม่รู้ที่อยู่เว็บแอป ยิง ?p=hook&url=... หนึ่งครั้งก่อน'; return out; }

  var r = tgSetHook_(u);   /* ตัวเดิม ข้างในมี drop_pending_updates อยู่แล้ว */
  if (!r.ok) { out.ok = false; out.error = r.error || 'ล้างไม่สำเร็จ'; return out; }

  try { PropertiesService.getScriptProperties().setProperty('TG_FIX_AT', String(Date.now())); } catch (e) {}
  out['ล้าง'] = true;
  out['เหตุผล'] = 'ล้างคิวค้าง ' + q + ' ใบแล้ว';
  try { logEvent_('INFO', 'ล้างคิวเทเลแกรม ' + q + ' ใบ'); } catch (e) {}
  return out;
}

/** ไล่ปัญหา "กดปุ่มแล้วบอทเงียบ" โดยไม่ต้องขอกุญแจ APP_KEY จากเจ้าของ
    บอทเงียบสนิทได้ 4 ทาง: ยังไม่ตั้งโทเคน · webhook หลุด · กุญแจฮุกไม่ตรง · ยังไม่ตั้งเจ้าของ
    ทั้ง 4 ทางตอบได้ด้วย จริง/เท็จ ล้วน ๆ — ห้ามคายโทเคน เลขห้อง หรือ url (มีกุญแจอยู่ในนั้น) */
/* ---------- กล่องดำ: จดว่าสายจากเทเลแกรมมาถึงไหนแล้วตาย ----------
   "กดปุ่มแล้วบอทเงียบ" ตายได้หลายจุด และจากข้างนอกมันหน้าตาเหมือนกันหมด
     ไม่มีรอยเลย = เทเลแกรมไม่ได้ยิงเข้ามา (คิวค้าง/ตีกลับ 302)
     กุญแจไม่ตรง · ข้อความซ้ำ · ไม่ใช่เจ้าของ · ถึงตัวตอบ
   จดแค่ "เวลา + ชื่อจุด" ห้ามจดเนื้อข้อความ ห้ามจดโทเคน
   เลขห้องเก็บแยกไว้ที่ TG_LASTCHAT ให้ ?p=setchat&id=last หยิบไปตั้งได้ — ห้ามคายออกทาง ping */
function tgMark_(stage, chat) {
  try {
    var ps = PropertiesService.getScriptProperties();
    ps.setProperty('TG_LASTHIT', JSON.stringify({ 'เมื่อ': nowIso_(), 'จุด': String(stage || '') }));
    if (chat) ps.setProperty('TG_LASTCHAT', String(chat));
  } catch (e) { /* จดไม่ได้ ห้ามทำให้บอทตายตาม */ }
}

function tgLastHit_() {
  try {
    var raw = prop_('TG_LASTHIT');
    if (!raw) return { 'เคยมีสายเข้า': false };
    var o = JSON.parse(raw) || {};
    return { 'เคยมีสายเข้า': true, 'เมื่อ': String(o['เมื่อ'] || ''), 'จุด': String(o['จุด'] || '') };
  } catch (e) { return { 'เคยมีสายเข้า': false }; }
}
function tgDiag_() {
  var d = {
    'ตั้งโทเคนแล้ว': !!tgTok_(),
    'ตั้งกุญแจฮุกแล้ว': !!prop_('TG_HOOK_KEY'),
    'ตั้งเจ้าของแล้ว': !!tgChat_(),
    'โหมด': tgMode_() === 'poll' ? 'ดึงเอง' : 'ฮุก'
  };
  if (!d['ตั้งโทเคนแล้ว']) { d.ok = false; d.error = 'ยังไม่ได้ตั้ง TG_TOKEN'; return d; }
  var w = tgHookInfo_();
  if (!w.ok) { d.ok = false; d.error = w.error || 'ถาม webhook ไม่ได้'; return d; }
  d.ok = true;
  d['ผูกอยู่'] = w['ผูกอยู่'];
  d['กุญแจตรง'] = w['กุญแจตรง'];
  d['คิวค้าง'] = w['คิวค้าง'];
  d['พลาดล่าสุด'] = w['พลาดล่าสุด'];
  d['พลาดเมื่อ'] = w['พลาดเมื่อ'];
  d['ฮุกล่าสุด'] = tgLastHit_();
  return d;
}

/* ---------- เนื้อความที่บอทตอบ ---------- */

var TG_MENU_ =
  'หวยลาวB · หวยไทยB  /laob  /thaib\n' +
  'คำสั่งที่ใช้ได้\n' +
  '/บิล — บิลที่ยังไม่รู้ผล\n' +
  '/สรุป — กำไรขาดทุนสะสม\n' +
  '/ทีเด็ด — ทีเด็ดที่ผ่านเกณฑ์ เรียงตามมั่นใจสุด\n' +
  '/คู่ — คู่ที่ยังไม่เตะ\n' +
  '/คิดผล — ไล่หาสกอร์จบเกมเองรอบเดียว\n' +
  '/หาคู่ [เลข] — สแกน Live coef. จาก forebet (เลข = ค่าคุ้มขั้นต่ำ)\n' +
  '/talkfootball — คำทำนายเว็บ talkfootball (ครึ่งแรก 80%+ · SH/OU2.5/BTTS เสริม)\n' +
  '/tfสถิติ [วัน] — ความแม่นของ talkfootball ย้อนหลัง (ไม่ใส่ = 30 วัน)\n' +
  '/สถิติค่าคุ้ม — ผลจริงของใบค่าคุ้มก่อนเกม (เข้ากี่ % · กำไร/ไม้)\n' +
  '/สถิติเตือน — ผลจริงของใบเตือนบอลสด FABEL5 (เกรดเอง ไม่ต้องตอบสกอร์)\n' +
  '/สถิติบอล [วัน] — ความแม่นทีเด็ด FootballTips ย้อนหลัง (ไม่ใส่ = 30 วัน)\n' +
  '/รายงาน — หน้าเดียวจบ ทุกคู่ทุกด่าน ลิงก์เดิมตลอด ("/รายงาน ใหม่" = บังคับทำใหม่)\n' +
  '/หุ้น [us] — หุ้นเด่นวันนี้ (ไม่ใส่ = ตลาดไทย)\n' +
  'หวยไทย · หวยลาว — ผลหวย + ตำราเลขเด่น แล้วตามด้วยเลขฐาน B 6 ตัว (ได้ 2 ใบ · พิมพ์ "หวยไทย ช่วย" ดูคำสั่งย่อย)\n' +
  'หวย — เมนูรวมหวย ปฏิทินงวด + เลขเด่นตามตำรา\n' +
  '/เมนู — เมนูคำสั่งทั้งหมด\n' +
  '/id — เลขห้องแชตนี้\n\n' +
  'ใส่สกอร์เอง: พิมพ์ "รหัสบิล สกอร์" เช่น  B7 2-1';

function tgResThai_(res) {
  return ({ WIN_FULL: 'ชนะเต็ม', WIN_HALF: 'ชนะครึ่ง', PUSH: 'คืนทุน',
            LOSS_HALF: 'แพ้ครึ่ง', LOSS_FULL: 'แพ้เต็ม' })[String(res || '')] || String(res || '');
}

function tgMoney_(n) {
  var v = Number(n) || 0;
  return (v > 0 ? '+' : '') + (Math.round(v * 100) / 100);
}

/** บิลที่ยังไม่รู้ผล — เอาเฉพาะใบแม่ ใบลูกคิดรวมอยู่ในใบแม่แล้ว */
function tgBills_() {
  var rows = readObjects_(SHEETS.BETS), out = [], i;
  for (i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r['ผล'] || '') !== '') continue;
    if (String(r['Parent_ID'] || '') !== '') continue;
    out.push(r);
  }
  if (!out.length) return 'ไม่มีบิลค้าง ทุกใบรู้ผลหมดแล้ว';
  var lines = ['บิลที่ยังไม่รู้ผล ' + out.length + ' ใบ', ''];
  for (i = 0; i < out.length && i < 15; i++) {
    var b = out[i];
    lines.push(String(b['ID']) + '  ' + String(b['ทีมเหย้า'] || '') + ' พบ ' + String(b['ทีมเยือน'] || ''));
    lines.push('   ' + fbYmd_(b['วันที่']) + ' ' + fbHm_(b['เวลาเตะ']) +
               ' · ' + String(b['ตลาด'] || '') + ' · เลือก ' + String(b['ทีมที่เลือก'] || '-'));
  }
  if (out.length > 15) lines.push('… อีก ' + (out.length - 15) + ' ใบ');
  lines.push('', 'ใส่สกอร์: พิมพ์  ' + String(out[0]['ID']) + ' 2-1');
  return lines.join('\n');
}

function tgSummary_() {
  var s = ledgerStats_(readObjects_(SHEETS.BETS));
  if (!s['จำนวนใบ']) return 'ยังไม่มีบิลที่รู้ผล เลยยังไม่มีอะไรให้สรุป';
  var wr = s['อัตราชนะ'] === null ? '-' : (Math.round(s['อัตราชนะ'] * 1000) / 10) + '%';
  return ['สรุปยอด',
          'กำไรสะสม  ' + tgMoney_(s['กำไรสะสม']),
          'ลงไปแล้ว   ' + s['ลงไปทั้งหมด'],
          'จำนวนใบ    ' + s['จำนวนใบ'],
          'อัตราชนะ   ' + wr].join('\n');
}

function tgPicks_(nowMs) {
  var live = fbUpcoming_(readObjects_(SHEETS.PICKS), nowMs || Date.now());
  if (!live.length) return 'ยังไม่มีคู่ที่รอเตะในชีต ลองเปิดหน้าเว็บให้มันดึงรอบใหม่';
  var lines = ['คู่ที่ยังไม่เตะ ' + live.length + ' คู่', ''];
  for (var i = 0; i < live.length && i < 12; i++) {
    var p = live[i];
    lines.push(fbHm_(p['เวลาเตะ']) + '  ' + String(p['ทีมเหย้า'] || '') + ' พบ ' + String(p['ทีมเยือน'] || ''));
    lines.push('   ' + String(p['ลีก'] || '') + ' · เดา ' + String(p['เดาผล'] || '-') +
               ' ' + (Number(p['เปอร์เซ็นต์']) || 0) + '%');
  }
  if (live.length > 12) lines.push('… อีก ' + (live.length - 12) + ' คู่');
  return lines.join('\n');
}

/* ---------- ใส่สกอร์ผ่านแชท ----------
   รูปแบบเดียว: "<รหัสบิล> 2-1"  ถอดไม่ออก = คืน null ไม่เดา
   เพราะเดาผิดแปลว่าลงผลผิดใบ แล้วเงินในสรุปเพี้ยนตามไปหมด */
function tgParseScore_(text) {
  var s = String(text || '').trim();
  var m = s.match(/^([A-Za-z0-9_-]{1,32})[\s]+(\d{1,2})\s*[-:x ]\s*(\d{1,2})$/);
  if (!m) return null;
  return { id: m[1], h: m[2], a: m[3] };
}

function tgDoScore_(cmd) {
  var res;
  try {
    res = stlWrite_(cmd.id, cmd.h, cmd.a);
  } catch (err) {
    return 'ลงผลไม่ได้ — ' + (err && err.message ? err.message : err);
  }
  if (!res || !res['ลง']) {
    var why = (res && res['ข้าม'] && res['ข้าม'].length) ? res['ข้าม'].join(' · ') : 'คิดผลจากบิลนี้ไม่ได้';
    return 'ลงไม่ได้ — ' + why;
  }
  var lines = ['ลงผลแล้ว ' + cmd.id + '  ' + cmd.h + '-' + cmd.a, ''];
  var rows = res['ใบ'] || [];
  for (var i = 0; i < rows.length; i++) {
    lines.push(String(rows[i]['ID']) + '  ' + tgResThai_(rows[i]['ผล']) + '  ' + tgMoney_(rows[i]['กำไร']));
  }
  return lines.join('\n');
}

/* ---------- ตัวรับสาย ----------
   คืนค่าเป็น "ข้อความที่ตอบไปแล้ว" เอาไว้ให้เทสต์ดู · คืน '' = เงียบ ไม่ตอบใคร */
/* ---------- ด่านกันเด้งซ้ำ ----------
   เทเลแกรมยิงข้อความเดิมซ้ำได้เรื่อยๆ ถ้ามันไม่แน่ใจว่าเราได้รับ (ตอบช้า/เน็ตสะดุด)
   ทุกข้อความมีเลข update_id ประจำตัว — เห็นเลขเดิมซ้ำ = ทิ้งเงียบ ไม่ตอบซ้ำ
   จำไว้ 6 ชม. ในแคช (ไม่ใช้ชีต เพราะของแบบนี้ควรหมดอายุเอง)
   บทเรียนเดียวกับ PIKTAX v171 — ตอนนั้นข้อความเด้งซ้อนเพราะไม่มีด่านนี้ */
function tgFresh_(uid) {
  if (uid === null || uid === undefined || uid === '') return true;
  try {
    var c = CacheService.getScriptCache();
    var k = 'tgu:' + uid;
    if (c.get(k)) return false;
    c.put(k, '1', 21600);
    return true;
  } catch (e) { return true; }        /* แคชพัง = ปล่อยผ่าน ดีกว่าบอทใบ้ */
}

function tgHandle_(update, nowMs) {
  var cb = update && update.callback_query;
  if (cb) {
    var room = String(cb.message && cb.message.chat && cb.message.chat.id || '');
    if (room && room === tgChat_() && tgFresh_(update.update_id))
      ccbRoute_(room, String(cb.from && cb.from.id || ''), '', cb);
    return '';
  }
  var msg = (update && update.message) || null;
  if (!msg) return '';
  if (!tgFresh_(update && update.update_id)) { tgMark_('ข้อความซ้ำ'); return ''; }
  var chat = String((msg.chat && msg.chat.id) || '');
  var text = String(msg.text || '').trim();
  text = tgAlias_(text);   // /lotthai -> หวยไทย (เมนู "/" ของเทเลแกรมรับได้แต่ a-z)
  if (!chat) return '';

  var owner = tgChat_();
  if (!owner) {
    /* ยังไม่ตั้งเจ้าของ — บอกเลขห้องให้ไปใส่เอง แล้วจบ ไม่ทำอย่างอื่น */
    tgMark_('ยังไม่ตั้งเจ้าของ', chat);
    var t0 = 'ยังไม่ได้ตั้งเจ้าของ\n\nเอาเลขนี้ไปใส่ใน Script Property ชื่อ TG_CHAT\n\n' + chat;
    tgSend_(chat, t0);
    return t0;
  }
  if (chat !== owner) { tgMark_('ไม่ใช่เจ้าของ', chat); return ''; }   /* คนอื่นทัก = เงียบสนิท ไม่บอกว่ามีบอทอยู่ */
  tgMark_('ถึงตัวตอบ', chat);

  if (typeof ccbRoute_ === 'function' && ccbRoute_(chat, String(msg.from && msg.from.id || ''), text, null)) return '';
  /* ตอบใต้ใบถามผลหวย (Reply) = เลขหวยแน่นอน ต้องจบที่ทางหวยเท่านั้น
     ด่านนี้ห้ามย้ายลงไปอยู่ใต้คำสั่งอื่น — บทเรียน PIKTAX 16 ส.ค. 69
     เจ้าของตอบ "4615" มาตัวเดียว แล้วมันไหลไปตัวอ่านรายการเงิน ลงบิลถอน 4,615 บาท */
  if (msg.reply_to_message) {
    try { if (lotCatchReply_(chat, msg)) return ''; }
    catch (e0) {
      tgSend_(chat, 'บันทึกผลหวยไม่สำเร็จ: ' + truncate_(String(e0 && e0.message ? e0.message : e0), 200));
      return '';
    }
    /* ตอบสกอร์ใต้ใบเตือนบอลสด FABEL5 → เกรดใบนั้นเลย (ใบเตือนขึ้นต้นด้วย ⚽ เสมอ)
       ต้องอยู่ตรงนี้ ก่อนตัวอ่าน "รหัสบิล สกอร์" ข้างล่าง ไม่งั้น "2-1" ที่ตอบใต้ใบเตือน
       จะไหลไปเข้าตัวคิดผลบิลแทน — บทเรียนเดียวกับหวย */
    try { if (f5CatchReply_(chat, msg)) return ''; }
    catch (e1) {
      tgSend_(chat, 'เกรดใบเตือนไม่สำเร็จ: ' + truncate_(String(e1 && e1.message ? e1.message : e1), 200));
      return '';
    }
    /* ตอบสกอร์ใต้ใบค่าคุ้มก่อนเกม (แท็บ FBVALUE) — ขึ้นต้น ⚽ เหมือนกันแต่คนละแท็บ */
    try { if (fvCatchReply_(chat, msg)) return ''; }
    catch (e2) {
      tgSend_(chat, 'เกรดใบค่าคุ้มไม่สำเร็จ: ' + truncate_(String(e2 && e2.message ? e2.message : e2), 200));
      return '';
    }
  }

  var out;
  if (text === '/start' || text === '/help' || text === '/เมนู') out = TG_MENU_;
  else if (text === '/id') out = 'เลขห้องนี้คือ ' + chat;
  else if (text === '/บิล') out = tgBills_();
  else if (text === '/สรุป') out = tgSummary_();
  else if (text === '/คู่') out = tgPicks_(nowMs || Date.now());
  else if (/^\/หาคู่(\s|$)/.test(text)) {
    /* ตัวนี้ส่งเอง "หลายข้อความ" (ตอบรับ + การ์ดเป็นชุด) จึง return ตรงนี้เลย
       ถ้าปล่อยตกไปท้ายฟังก์ชัน tgSend_(chat, out) จะยิงซ้ำอีกใบเปล่าๆ */
    try { fsHandleCmd_(chat, text); }
    catch (e) { tgSend_(chat, 'สแกนไม่สำเร็จ: ' + truncate_(String(e && e.message ? e.message : e), 200)); }
    return '';
  }
  else if (/^\/?talkfootball$/i.test(text)) {
    /* ดึงสด 4 หน้าพร้อมกัน ช้าได้ถึงสิบวินาที — พังต้องบอกว่าพังตรงไหน ไม่ใช่เงียบ */
    /* tfText_ คืน HTML (แถวตลาดใน <code> ให้คอลัมน์ตรง) → ส่งเองแบบ html แล้วจบตรงนี้ ไม่ตกไป tgSend_ ท้ายฟังก์ชัน */
    try { out = tfText_(); }
    catch (e) { out = 'talkfootball ดึงไม่ได้: ' + tfEsc_(truncate_(String(e && e.message ? e.message : e), 200)); }
    tgSend_(chat, out, { html: true });
    return out;
  }
  else if (/^\/?tfสถิติ(\s|$)/.test(text)) {
    var dArg = (text.split(/\s+/)[1] || '').replace(/[^0-9]/g, '');
    try { out = tfStatsText_(dArg || 30); }
    catch (e) { out = 'อ่านสถิติไม่ได้: ' + truncate_(String(e && e.message ? e.message : e), 200); }
  }
  else if (/^\/?สถิติค่าคุ้ม$/.test(text)) {
    /* อ่านชีตอย่างเดียว ไม่ยิงเน็ต — ใบมาจาก fb_value.py ทาง ?p=fvalert */
    try { out = fvStatsText_(); }
    catch (e) { out = 'อ่านสถิติค่าคุ้มไม่ได้: ' + truncate_(String(e && e.message ? e.message : e), 200); }
  }
  /* === 3 ตัวนี้ย้ายมาจากบอทเก่า (PIKTAX) — คนละเล่มกันทั้งหมด ห้ามเอามารวมกัน ===
     /สถิติเตือน  = ใบเตือนบอลสด FABEL5 (แท็บ FABEL5 · ตัวเฝ้ายิงเข้ามาทาง ?p=f5alert)
     /สถิติบอล    = ทีเด็ดก่อนเกม FootballTips (แท็บ FootballTips · เกรดจากสกอร์จริง)
     /รายงาน      = หน้าเว็บรวมบน GitHub Pages ลิงก์เดิมตลอด
     /สถิติบอล ห้ามปิดท้ายด้วย $ เพราะรับเลขวันต่อท้ายได้ (เช่น "/สถิติบอล 7") */
  else if (/^\/?สถิติเตือน$/.test(text)) {
    try { out = f5StatsText_(); }
    catch (e) { out = 'อ่านสถิติเตือนไม่ได้: ' + truncate_(String(e && e.message ? e.message : e), 200); }
  }
  else if (/^\/?สถิติบอล/.test(text)) {
    try { out = fbtStatsText_((text.match(/(\d+)/) || [])[1] || 30); }
    catch (e) { out = 'อ่านสถิติบอลไม่ได้: ' + truncate_(String(e && e.message ? e.message : e), 200); }
  }
  else if (/^\/?(รายงาน|report)/i.test(text)) {
    /* ตัวนี้ส่งข้อความเอง (เช็คหน้าเว็บ + อาจสั่ง workflow ทำใหม่) จึง return ตรงนี้
       ปล่อยตกไปท้ายฟังก์ชันจะยิงซ้ำอีกใบเปล่า — แบบเดียวกับ /หาคู่ */
    try { f5HandleReportCmd_(chat, text); }
    catch (e) { tgSend_(chat, 'เปิดรายงานไม่ได้: ' + truncate_(String(e && e.message ? e.message : e), 200)); }
    return '';
  }
  else if (/^\/?หุ้น(\s|$)/.test(text)) {
    /* ยิงเน็ตออกนอก ช้าได้หลายวินาที — พังต้องบอกว่าพัง ไม่ใช่เงียบ */
    var mkt = text.replace(/^\/?หุ้น\s*/, '');
    try { out = stocksText_(mkt); }
    catch (e) { out = 'ค้นหุ้นไม่ได้: ' + truncate_(String(e && e.message ? e.message : e), 200); }
  }
  /* === หวย — ต้องเรียง ลาว → ไทย → เมนูรวม (ตัวยาวกว่าดักก่อน กันโดนกลืน) ===
     สามตัวนี้ส่งข้อความเอง (บางคำสั่งส่งหลายใบ) จึง return '' ตรงนี้
     ถ้าปล่อยตกไปท้ายฟังก์ชัน tgSend_(chat, out) จะยิงใบเปล่าซ้ำ — แบบเดียวกับ /หาคู่
     คำสั่งเป็นคำไทยล้วน ไม่มี / นำหน้า (ของเดิมในบอทเก่าเป็นแบบนี้ เจ้าของพิมพ์จนชิน) */
  else if (/^(ผล)?หวยลาว/.test(text)) {
    try { handleLaoLottery_(chat, text.replace(/^ผลหวยลาว/, 'หวยลาว')); }
    catch (e) { tgSend_(chat, 'หวยลาวพัง: ' + truncate_(String(e && e.message ? e.message : e), 200)); }
    return '';
  }
  else if (/^(ผล)?หวยไทย/.test(text)) {
    try { handleThaiLottery_(chat, text.replace(/^ผลหวยไทย/, 'หวยไทย')); }
    catch (e) { tgSend_(chat, 'หวยไทยพัง: ' + truncate_(String(e && e.message ? e.message : e), 200)); }
    return '';
  }
  else if (/^(หวย|เลขเด็ด|เลขเด่น)/.test(text)) {
    try { out = lotteryMenuText_(); }
    catch (e) { out = 'เปิดเมนูหวยไม่ได้: ' + truncate_(String(e && e.message ? e.message : e), 200); }
  }
  else if (text === '/picktips' || text === '/ทีเด็ด') out = tgPickTips_(nowMs || Date.now());
  else if (text === '/คิดผล') {
    /* ตัวไล่คิดผลมีตัวกันยิงถี่ 10 นาที · null = ยังไม่ถึงรอบ ไม่ใช่ "หาไม่เจอ"
       ต้องแยกให้ออก ไม่งั้นเจ้าของนึกว่าฟีดพัง */
    var t;
    try { t = stlAutoTick_(nowMs || Date.now()); } catch (e) { t = null; }
    if (!t) out = 'เพิ่งไล่ไปเมื่อกี้ รออีกสักครู่ค่อยสั่งใหม่';
    else if (t['ลง']) out = 'ไล่คิดผลแล้ว ลงไป ' + t['ลง'] + ' ใบ';
    else if (!t['ตรวจ']) out = 'ไม่มีบิลค้างให้ไล่';
    else out = 'ไล่แล้ว ' + t['ตรวจ'] + ' ใบ ยังหาสกอร์ไม่เจอสักใบ ใส่เองได้ที่  <รหัสบิล> 2-1';
  } else {
    var cmd = tgParseScore_(text);
    if (cmd) out = tgDoScore_(cmd);
    /* ตั้งใจตอบสั้น ไม่กางเมนูทั้งใบ — พิมพ์ผิดทีนึงแล้วเมนูเด้งเต็มจอ เจ้าของรำคาญ
       อยากดูเมนูค่อยพิมพ์ /help เอง */
    else out = 'ไม่เข้าใจ — พิมพ์ /help ดูคำสั่ง';
  }
  tgSend_(chat, out);
  return out;
}

/* ---------- บอทชื่ออะไร ----------
   ไว้ตอนหาบอทในเทเลแกรมไม่เจอ · ถามเทเลแกรมตรงๆ ว่าโทเคนนี้เป็นของบอทตัวไหน
   ตอบแค่ชื่อ ไม่คายโทเคน · ถามได้แปลว่าโทเคนใช้ได้จริงด้วย */
function tgMe_() {
  var r = tgApi_('getMe', {});
  if (!r.ok) return { ok: false, error: r.error || ('เทเลแกรมตอบ ' + (r.code || '?')) };
  var u = String((r.result && r.result.username) || '');
  return { ok: true,
           'ชื่อบอท': u ? '@' + u : '(บอทนี้ยังไม่มีชื่อผู้ใช้)',
           'ชื่อที่โชว์': String((r.result && r.result.first_name) || ''),
           'ลิงก์เปิดแชท': u ? 'https://t.me/' + u : '' };
}

/* ---------- ตั้งเจ้าของจากมือถือ ----------
   หน้า Script Properties ในเอดิเตอร์หายากบนจอเล็ก · ทางนี้ตั้งผ่านลิงก์ได้เลย
   อยู่หลังด่านกุญแจ APP_KEY เสมอ (ดู Api.gs) เพราะมันเปลี่ยนว่าใครเป็นเจ้าของบอท
   ตั้งเสร็จทักไปหาห้องนั้นทันที — ถ้าข้อความไม่เด้ง แปลว่าเลขผิด รู้ได้ตรงนั้นเลย */
function tgSetChat_(id) {
  var s = String(id || '').trim();
  /* id=last = เอาห้องที่เพิ่งทักบอทมาตั้งเป็นเจ้าของ
     มีไว้เพราะเลขห้องหาจากมือถือยาก และเวลา TG_CHAT ผิด บอทจะเงียบสนิทจนไม่รู้ว่าผิดตรงไหน */
  if (s === 'last') {
    s = String(prop_('TG_LASTCHAT') || '');
    if (!s) return { ok: false, error: 'ยังไม่มีใครทักบอทมาเลย — ทักบอทสัก 1 ข้อความก่อน แล้วเปิดลิงก์นี้ซ้ำ' };
  }
  if (!/^-?\d{5,}$/.test(s)) {
    return { ok: false, error: 'เลขห้องไม่ถูกแบบ ต้องเป็นตัวเลขล้วน (ห้องกลุ่มมีขีดนำหน้าได้)' };
  }
  /* ตั้งเลขเดิมซ้ำ = ไม่ต้องทักอีก
     ลิงก์นี้ไปนอนอยู่ในเบราว์เซอร์มือถือ พอแท็บมันรีเฟรชเองข้อความก็เด้งทุกที */
  if (tgChat_() === s) {
    return { ok: true, 'ตั้งแล้ว': true, 'ข้อความทดสอบ': 'ตั้งเลขนี้ไว้อยู่แล้ว ไม่ได้ทักซ้ำ' };
  }
  PropertiesService.getScriptProperties().setProperty('TG_CHAT', s);
  var r = tgSend_(s, 'ตั้งเจ้าของเรียบร้อย ห้องนี้คุยกับบอทได้แล้ว\n\n' + TG_MENU_);
  if (!r || !r.ok) {
    return { ok: false, 'ตั้งแล้ว': true,
             error: 'ตั้งเลขให้แล้ว แต่ทักเข้าไปไม่ได้ — ถ้ายังไม่เคยกด Start ในแชทบอท กดก่อนแล้วเปิดลิงก์นี้ซ้ำ' };
  }
  return { ok: true, 'ตั้งแล้ว': true, 'ข้อความทดสอบ': 'ส่งไปแล้ว ไปดูในแชทบอทได้เลย' };
}

/* ---------- เมนูลัด (ปุ่มถาวรใต้ช่องพิมพ์) ----------
   ย้ายแนวคิดมาจาก PIKTAX `tgKeyboard_()` — เจ้าของอยู่บนมือถือ พิมพ์คำสั่งไทยทีละตัวช้า
   กฎเดิมจาก PIKTAX: ใส่เฉพาะปุ่มที่ "กดบ่อยจริง" ตัวที่นานๆ ใช้ทีให้พิมพ์เอา
   is_persistent = ปุ่มไม่หายหลังกด (ไม่งั้นต้องกดไอคอนเรียกคืนทุกที) */
/* เมนู "/" ของเทเลแกรม (setMyCommands) รับได้แต่ a-z 0-9 _ เท่านั้น
   คำสั่งจริงของบอทเป็นไทย เลยต้องมีชื่ออังกฤษคู่กันไว้ แล้วแปลงกลับตอนรับข้อความ
   ปุ่มลัด (tgKeyboard_) กับเมนูตัวหนังสือ (TG_MENU_) ยังเป็นไทยเหมือนเดิม */
var TG_CMDS_ = [
  { command: 'thaib', thai: 'หวยไทยB', desc: 'CC Lottery B ไทย' },
  { command: 'laob', thai: 'หวยลาวB', desc: 'CC Lottery B ลาว' },
  { command: 'help',         thai: '/เมนู',        desc: 'เมนูคำสั่งทั้งหมด' },
  { command: 'picktips',     thai: '/ทีเด็ด',      desc: 'ทีเด็ดที่ผ่านเกณฑ์' },
  { command: 'matches',      thai: '/คู่',          desc: 'คู่ที่ยังไม่เตะ' },
  { command: 'bills',        thai: '/บิล',          desc: 'บิลที่ยังไม่รู้ผล' },
  { command: 'summary',      thai: '/สรุป',         desc: 'กำไรขาดทุนสะสม' },
  { command: 'settle',       thai: '/คิดผล',        desc: 'ไล่หาสกอร์จบเกม' },
  { command: 'scan',         thai: '/หาคู่',        desc: 'สแกน Live coef. forebet' },
  { command: 'talkfootball', thai: '/talkfootball', desc: 'คำทำนาย talkfootball' },
  { command: 'tfstat',       thai: '/tfสถิติ',      desc: 'ความแม่น talkfootball' },
  { command: 'fvstat',       thai: '/สถิติค่าคุ้ม',   desc: 'ความแม่นใบค่าคุ้มก่อนเกม' },
  { command: 'f5stat',       thai: '/สถิติเตือน',    desc: 'ความแม่นใบเตือนบอลสด FABEL5' },
  { command: 'fbstat',       thai: '/สถิติบอล',     desc: 'ความแม่นทีเด็ด FootballTips' },
  { command: 'report',       thai: '/รายงาน',       desc: 'หน้ารายงานรวม' },
  { command: 'stocks',       thai: '/หุ้น',         desc: 'หุ้นเด่นวันนี้' },
  { command: 'lotthai',      thai: 'หวยไทย',        desc: 'หวยไทย — ผล + ตำรา + เลขฐาน B (2 ใบ)' },
  { command: 'lotlao',       thai: 'หวยลาว',        desc: 'หวยลาว — ผล + ตำรา + เลขฐาน B (2 ใบ)' },
  { command: 'lotto',        thai: 'หวย',           desc: 'เมนูรวมหวย + ปฏิทินงวด' },
  { command: 'id',           thai: '/id',           desc: 'เลขห้องแชตนี้' }
];

/** /lotthai -> หวยไทย  ·  /tfstat 7 -> /tfสถิติ 7  (ของเดิมที่พิมพ์ไทยอยู่แล้วไม่โดนแตะ) */
function tgAlias_(text) {
  var s = String(text || '').trim();
  if (s.charAt(0) !== '/') return s;
  var sp = s.search(/[\s]/);
  var head = sp < 0 ? s.slice(1) : s.slice(1, sp);
  var rest = sp < 0 ? '' : s.slice(sp);
  var at = head.indexOf('@');
  if (at >= 0) head = head.slice(0, at);
  if (!/^[a-zA-Z0-9_]{1,32}$/.test(head)) return s;
  var name = head.toLowerCase();
  for (var i = 0; i < TG_CMDS_.length; i++) {
    if (TG_CMDS_[i].command === name) return TG_CMDS_[i].thai + rest;
  }
  return s;
}

/** ลงทะเบียนเมนู "/" กับเทเลแกรม — สั่งจากลิงก์ ?p=setcmds เพราะโปรเจกต์นี้ไม่มี trigger */
function tgSetCommands_() {
  var cmds = TG_CMDS_.map(function (c) { return { command: c.command, description: c.desc }; });
  var r = tgApi_('setMyCommands', { commands: JSON.stringify(cmds) });
  return r;
}

function tgKeyboard_() {
  return {
    keyboard: [
      [{ text: 'หวยลาวB' }, { text: 'หวยไทยB' }],
      [{ text: '/ทีเด็ด' }, { text: '/คู่' }],
      [{ text: '/บิล' }, { text: '/สรุป' }],
      [{ text: '/คิดผล' }, { text: '/หาคู่' }],
      [{ text: '/talkfootball' }, { text: '/tfสถิติ' }],
      [{ text: '/รายงาน' }, { text: '/สถิติเตือน' }, { text: '/สถิติบอล' }],
      [{ text: '/สถิติค่าคุ้ม' }, { text: '/หุ้น' }],
      [{ text: 'หวยไทย' }, { text: 'หวยลาว' }, { text: 'หวย' }],
      [{ text: '/เมนู' }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };
}

/* ---------- /picktips — ทีเด็ดที่คัดแล้ว ----------
   ต่างจาก /คู่ ตรงที่ /คู่ เรียงตามเวลา (ดูว่าคืนนี้มีอะไรเตะบ้าง)
   ส่วนอันนี้เรียงตาม "มั่นใจสุด" และตัดคู่ที่ไม่ถึงเกณฑ์ทิ้ง — ไว้ตัดสินใจ ไม่ใช่ไว้ดูตาราง

   เกณฑ์อยู่ที่ Script Property `TIP_MIN_PCT` (ไม่ตั้ง = 70)
   ทำเป็น property เพราะเจ้าของจะขยับเกณฑ์เองจากมือถือได้ ไม่ต้องรอ push

   ⚠️ เปอร์เซ็นต์พวกนี้เป็น "ของที่ forebet เดา" ยังไม่ใช่สถิติที่วัดผลแล้ว
      เลยต้องมีบรรทัดกำกับท้ายใบ ห้ามให้อ่านเป็นทีเด็ดที่พิสูจน์แล้ว
      (บทเรียนหน้า /รายงาน ของ FABEL5 — ด่านแรกไม่ใช่ hit rate) */
function tipMinPct_() {
  var raw = prop_('TIP_MIN_PCT');
  if (raw === '' || raw === null || raw === undefined) return 70;
  var n = Number(raw);
  return isFinite(n) && n > 0 ? n : 70;
}

/** ดึงตลาดที่ผ่านเกณฑ์ของคู่นั้นออกมาเป็นรายการ — คู่ไหนไม่ผ่านสักตลาด คืนอาร์เรย์ว่าง */
function tipMarkets_(p, minPct) {
  var out = [];
  var push = function (name, pick, pct) {
    var n = Number(pct);
    if (!isFinite(n) || n < minPct) return;
    var t = String(pick || '').trim();
    out.push({ 'ตลาด': name, 'เลือก': t, '%': n });
  };
  push('1X2', p['เดาผล'], p['เปอร์เซ็นต์']);
  push('Over/Under', 'Over', p['Over %']);
  push('ทั้งคู่ยิง', 'YES', p['BTTS YES %']);
  push('สองโอกาส', p['DB เดาผล'], p['DB %']);
  push('ครึ่งแรก/จบ', p['HT/FT เดาผล'], p['HT/FT %']);
  out.sort(function (a, b) { return b['%'] - a['%']; });
  return out;
}

function tgPickTips_(nowMs) {
  var minPct = tipMinPct_();
  var live = fbUpcoming_(readObjects_(SHEETS.PICKS), nowMs || Date.now());
  if (!live.length) return 'ยังไม่มีคู่ที่รอเตะในชีต ลองเปิดหน้าเว็บให้มันดึงรอบใหม่';

  var picked = [], i;
  for (i = 0; i < live.length; i++) {
    var mk = tipMarkets_(live[i], minPct);
    if (mk.length) picked.push({ p: live[i], mk: mk, top: mk[0]['%'] });
  }
  /* ไม่มีอะไรผ่านเกณฑ์ = บอกตรงๆ พร้อมเกณฑ์ที่ใช้ ห้ามลดเกณฑ์เองให้มีของโชว์
     (ถ้าลดเอง เจ้าของจะนึกว่าวันนี้มีทีเด็ด ทั้งที่จริงไม่มี) */
  if (!picked.length) {
    return 'วันนี้ไม่มีคู่ไหนถึงเกณฑ์ ' + minPct + '%\n' +
           'ดูทั้งหมดได้ที่ /คู่ · อยากขยับเกณฑ์ตั้ง TIP_MIN_PCT';
  }
  picked.sort(function (a, b) { return b.top - a.top; });

  var lines = ['ทีเด็ด ' + picked.length + ' คู่ (เกณฑ์ ' + minPct + '%)', ''];
  for (i = 0; i < picked.length && i < 10; i++) {
    var p = picked[i].p, mk = picked[i].mk, k;
    lines.push(fbHm_(p['เวลาเตะ']) + '  ' + String(p['ทีมเหย้า'] || '') + ' พบ ' + String(p['ทีมเยือน'] || ''));
    lines.push('   ' + String(p['ลีก'] || ''));
    for (k = 0; k < mk.length; k++) {
      lines.push('   ' + mk[k]['ตลาด'] + '  ' + (mk[k]['เลือก'] || '-') + '  ' + mk[k]['%'] + '%');
    }
  }
  if (picked.length > 10) lines.push('… อีก ' + (picked.length - 10) + ' คู่');
  lines.push('', 'เลขพวกนี้คือที่ forebet เดา ยังไม่ใช่สถิติที่วัดผลแล้ว');
  return lines.join('\n');
}
