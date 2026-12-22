/** Time card sync. Sign-in is a name and PIN from the People tab. @OnlyCurrentDoc */
function doPost(e) {
  var out;
  try { out = handle(JSON.parse(e.postData.contents)); }
  catch (err) { out = { ok: false, error: 'Something went wrong. Try again.' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle(req) {
  var name = String(req.name || '').trim(), pin = String(req.pin || '').trim();
  var cache = CacheService.getScriptCache(), key = 'bad:' + name.toLowerCase().slice(0, 100);
  var bad = Number(cache.get(key) || 0);
  if (bad >= 5) return { ok: false, error: 'Too many wrong tries. Wait 15 minutes.' };
  var people = SpreadsheetApp.getActive().getSheetByName('People').getDataRange().getDisplayValues().slice(1);
  var person = people.filter(function (r) {
    return r[0].trim().toLowerCase() === name.toLowerCase() && r[1].trim() === pin &&
      pin.length >= 4 && r[2].trim().toLowerCase() !== 'no';
  })[0];
  if (!person) { cache.put(key, String(bad + 1), 900); return { ok: false, error: 'That name and PIN do not match.' }; }
  cache.remove(key);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return { ok: true, name: person[0].trim(), days: sync(person[0].trim(), req.days || {}) }; }
  finally { lock.releaseLock(); }
}

function sync(name, incoming) {
  var sheet = SpreadsheetApp.getActive().getSheetByName('Punches');
  var rows = sheet.getDataRange().getDisplayValues();
  var days = {}, rowOf = {};
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] !== name) continue;
    try { days[rows[i][1]] = JSON.parse(rows[i][6]); rowOf[rows[i][1]] = i + 1; } catch (err) {}
  }
  var zone = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  var time = function (t) { return t ? Utilities.formatDate(new Date(t), zone, 'h:mm a') : ''; };
  var next = sheet.getLastRow() + 1;
  Object.keys(incoming).slice(0, 2000).forEach(function (date) {
    var day = incoming[date];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !day || !Array.isArray(day.shifts)) return;
    if (days[date] && Number(days[date].at || 0) >= Number(day.at || 0)) return;
    var clean = { date: date, at: Number(day.at || 0), shifts: day.shifts.slice(0, 20).map(function (s) {
      return { in: Number(s.in), out: s.out ? Number(s.out) : null, breaks: (s.breaks || []).slice(0, 20).map(function (b) {
        return { s: Number(b.s), e: b.e ? Number(b.e) : null }; }) };
    }) };
    var brk = 0, work = 0;
    clean.shifts.forEach(function (s) {
      if (!s.out) return;
      var off = s.breaks.reduce(function (a, b) { return a + (b.e ? b.e - b.s : 0); }, 0);
      brk += off; work += s.out - s.in - off;
    });
    var row = rowOf[date] || next++;
    var range = sheet.getRange(row, 1, 1, 8);
    range.setNumberFormats([['@', '@', '@', '@', '0', '0.00', '@', '@']]);
    range.setValues([[name, date,
      clean.shifts.map(function (s) { return time(s.in); }).join(', '),
      clean.shifts.map(function (s) { return time(s.out); }).join(', '),
      Math.round(brk / 60000), work / 3600000, JSON.stringify(clean),
      Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd h:mm a')]]);
    days[date] = clean; rowOf[date] = row;
  });
  return days;
}
