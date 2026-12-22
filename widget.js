// Time card dots. Paste into the free Scriptable app, then add a medium Scriptable widget.
const URL_ = __URL__, NAME = __NAME__, PIN = __PIN__;
const fm = FileManager.local(), cache = fm.joinPath(fm.documentsDirectory(), 'timecard.json');
let days = {};
try {
  const req = new Request(URL_);
  req.method = 'POST';
  req.body = JSON.stringify({ name: NAME, pin: PIN, days: {} });
  const res = await req.loadJSON();
  if (!res.ok) throw new Error(res.error);
  days = res.days;
  fm.writeString(cache, JSON.stringify(days));
} catch (e) { if (fm.fileExists(cache)) days = JSON.parse(fm.readString(cache)); }

const now = new Date(), year = now.getFullYear(), pad = n => String(n).padStart(2, '0');
const worked = k => !!(days[k] && days[k].shifts.length);
const ctx = new DrawContext();
ctx.size = new Size(620, 240); ctx.opaque = false; ctx.respectScreenScale = true;
let count = 0;
for (let m = 0; m < 12; m++) {
  const length = new Date(year, m + 1, 0).getDate();
  for (let d = 1; d <= length; d++) {
    const on = worked(year + '-' + pad(m + 1) + '-' + pad(d)), date = new Date(year, m, d);
    if (on) count++;
    ctx.setFillColor(new Color(on ? '#e63c14' : date <= now ? '#8f8f87' : '#c3c3bc'));
    const x = (d - 1) * 20 + 4, y = m * 20 + 4;
    ctx.fillEllipse(new Rect(x, y, 12, 12));
    if (date.toDateString() === now.toDateString()) {
      ctx.setStrokeColor(new Color('#171716')); ctx.setLineWidth(3);
      ctx.strokeEllipse(new Rect(x - 3, y - 3, 18, 18));
    }
  }
}
const w = new ListWidget();
w.backgroundColor = new Color('#dcdcd6');
w.setPadding(12, 14, 12, 14);
const head = w.addStack();
const a = head.addText(String(year)); a.font = Font.boldSystemFont(14); a.textColor = new Color('#171716');
head.addSpacer();
const b = head.addText(count + (count === 1 ? ' day worked' : ' days worked')); b.font = Font.mediumSystemFont(13); b.textColor = new Color('#55554f');
w.addSpacer(8);
const img = w.addImage(ctx.getImage()); img.centerAlignImage();
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();
