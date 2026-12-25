/**
 * 가족 일정 → 네이버 캘린더 단방향 동기화 (CalDAV)
 * 기존 코드는 수정하지 않습니다. 기존 loadAll() 결과의 plans 를 읽습니다.
 *
 * 스크립트 속성: NAVER_ID, NAVER_APP_PW(애플리케이션 비밀번호), NAVER_CAL_URL
 * 최초 1회 setupNaverSync() 를 실행하면 5분마다 자동 동기화됩니다.
 */
var NAVER_PREFIX_ = 'NV_';

function setupNaverSync() {
  var cfg = naverConfig_();
  // 시험 일정을 등록했다가 바로 지워 접속을 확인합니다.
  var test = { title: '연동 시험', date: '2030-01-01', time: '', memo: '', who: '', rep: '' };
  naverSend_(cfg, 'put', 'connection-test', test);
  naverSend_(cfg, 'delete', 'connection-test');
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncNaver') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncNaver').timeBased().everyMinutes(5).create();
  syncNaver();
}

function syncNaver() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var cfg = naverConfig_();
    var plans = JSON.parse(loadAll()).plans;
    // 일정 목록을 읽지 못하면 아무것도 지우지 않습니다.
    if (!plans || typeof plans !== 'object') throw new Error('plans 를 읽지 못했습니다.');
    var props = PropertiesService.getScriptProperties();
    var done = props.getProperties();
    var errors = [];
    var count = { put: 0, del: 0 };

    Object.keys(plans).forEach(function (id) {
      var p = plans[id];
      if (!p || !/^\d{4}-\d\d-\d\d$/.test(p.date)) return;
      var hash = naverHash_(p);
      if (done[NAVER_PREFIX_ + id] === hash) return;
      try {
        naverSend_(cfg, 'put', id, p);
        props.setProperty(NAVER_PREFIX_ + id, hash);
        count.put++;
      } catch (e) {
        if (e.auth) throw e; // 비밀번호 오류는 반복 시도하지 않습니다.
        errors.push(e.message);
      }
    });

    Object.keys(done).forEach(function (key) {
      if (key.indexOf(NAVER_PREFIX_) !== 0) return;
      var id = key.slice(NAVER_PREFIX_.length);
      if (plans[id]) return;
      try {
        naverSend_(cfg, 'delete', id);
        props.deleteProperty(key);
        count.del++;
      } catch (e) {
        if (e.auth) throw e;
        errors.push(e.message);
      }
    });

    console.log('네이버 반영: 등록·수정 ' + count.put + '건, 삭제 ' + count.del + '건');
    if (errors.length) throw new Error('네이버 반영 실패 ' + errors.length + '건: ' + errors[0]);
  } finally {
    lock.releaseLock();
  }
}

/** 전체를 다시 올릴 때 실행합니다. 다음 syncNaver() 에서 모두 다시 등록합니다. */
function resetNaverSync() {
  var props = PropertiesService.getScriptProperties();
  Object.keys(props.getProperties()).forEach(function (k) {
    if (k.indexOf(NAVER_PREFIX_) === 0) props.setProperty(k, '');
  });
}

function naverConfig_() {
  var p = PropertiesService.getScriptProperties();
  var cfg = {
    id: p.getProperty('NAVER_ID'),
    pw: p.getProperty('NAVER_APP_PW'),
    url: p.getProperty('NAVER_CAL_URL')
  };
  if (!cfg.id || !cfg.pw || !cfg.url) {
    throw new Error('스크립트 속성 NAVER_ID, NAVER_APP_PW, NAVER_CAL_URL 을 입력해 주세요.');
  }
  if (cfg.url.indexOf('https://caldav.calendar.naver.com') !== 0) {
    throw new Error('NAVER_CAL_URL 은 https://caldav.calendar.naver.com 으로 시작해야 합니다.');
  }
  cfg.url = cfg.url.replace(/\/*$/, '/');
  return cfg;
}

function naverSend_(cfg, method, id, plan) {
  var options = {
    method: method,
    muteHttpExceptions: true,
    followRedirects: false,
    headers: {
      Authorization: 'Basic ' + Utilities.base64Encode(cfg.id + ':' + cfg.pw, Utilities.Charset.UTF_8)
    }
  };
  if (method === 'put') {
    options.contentType = 'text/calendar; charset=utf-8';
    options.payload = Utilities.newBlob(naverIcs_(id, plan)).getBytes();
  }
  var res = UrlFetchApp.fetch(cfg.url + 'yh-' + encodeURIComponent(id) + '.ics', options);
  var code = res.getResponseCode();
  var ok = (code >= 200 && code < 300) || (method === 'delete' && code === 404);
  if (!ok) {
    var err = new Error('네이버 ' + method.toUpperCase() + ' 응답 ' + code);
    err.auth = code === 401;
    throw err;
  }
}

function naverHash_(p) {
  var s = JSON.stringify([p.title, p.date, p.time, p.memo, p.who, p.rep]);
  return Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
}

function naverIcs_(id, p) {
  var esc = function (s) {
    return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;')
      .replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  };
  var d = p.date.split('-').map(Number);
  var t = /^(\d\d):(\d\d)$/.exec(p.time || '');
  var fmt = function (ms) { return new Date(ms).toISOString().replace(/[-:]|\.\d{3}|Z/g, ''); };
  var start = Date.UTC(d[0], d[1] - 1, d[2], t ? +t[1] : 0, t ? +t[2] : 0);
  var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//family-plan//KR'];
  if (t) {
    lines.push('BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE');
  }
  lines.push('BEGIN:VEVENT', 'UID:yh-' + id + '@family-plan',
    'DTSTAMP:' + fmt(Date.now()) + 'Z',
    t ? 'DTSTART;TZID=Asia/Seoul:' + fmt(start) : 'DTSTART;VALUE=DATE:' + fmt(start).slice(0, 8),
    t ? 'DTEND;TZID=Asia/Seoul:' + fmt(start + 36e5) : 'DTEND;VALUE=DATE:' + fmt(start + 864e5).slice(0, 8),
    'SUMMARY:' + esc('[' + (p.who || '가족') + '] ' + p.title));
  if (p.memo) lines.push('DESCRIPTION:' + esc(p.memo));
  if (p.rep === 'w') lines.push('RRULE:FREQ=WEEKLY');
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(naverFold_).join('\r\n') + '\r\n';
}

/** iCalendar 규격: 한 줄은 75바이트 이하 */
function naverFold_(line) {
  var out = '', n = 0;
  Array.from(line).forEach(function (c) {
    var b = c.codePointAt(0);
    var size = b < 128 ? 1 : b < 2048 ? 2 : b < 65536 ? 3 : 4;
    if (n + size > 75) { out += '\r\n '; n = 1; }
    out += c;
    n += size;
  });
  return out;
}
