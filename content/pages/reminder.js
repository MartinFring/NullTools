/* NullTools – "Notify me when ready": the button on a step that waits for a time, and the note in the game when it has come.
 * The background keeps the reminder and says when (shared/reminder.js); works with the NullTools window off too. */
(function () {
  'use strict';
  const C = self.NT.content, R = self.NT.reminder, { abs, clock, esc, now } = self.NT;
  const { load, msg } = C;
  let box = null, drawn = '', allowed = null;
  const all = () => load(R.KEY, {}) || {};
  const ask = () => msg({ type: 'canNotify' }).then((r) => { const v = !!r?.ok; if (v !== allowed) { allowed = v; C.redraw?.(true); } });

  // rec.remind: what to tell and when. The same button turns it off again
  function remindBtn(rec) {
    const r = rec?.remind; if (!r || r.at <= now()) return '';
    const on = all()[r.key], set = on && !on.fired;
    if (allowed === null) ask();
    const how = allowed ? 'as a desktop notification and in the game' : 'in the game, on any open Nullvald page';
    return `<button type="button" class="bell${set ? ' on' : ''}" data-bell="${esc(set ? '' : JSON.stringify(r))}" data-bellkey="${esc(r.key)}" aria-pressed="${!!set}" title="${esc(set ? 'Press to turn it off' : `NullTools tells you ${how}. Your browser has to be open.`)}">🔔 ${set ? `You'll be notified at ${esc(clock(on.at))} · Turn off` : 'Notify me when ready'}</button>${
      set && allowed === false ? '<small class="belln">Shown in the game only. <button type="button" class="lnk" data-bellask>Allow desktop notifications</button></small>' : ''}`;
  }
  // true when the click was for one of these buttons
  function remindClick(e) {
    if (e.target.closest('[data-bellask]')) { msg({ type: 'options' }); return true; }
    const b = e.target.closest('[data-bell]'); if (!b) return false;
    const done = () => { C.redraw(true); setTimeout(ask, 1500); };
    if (b.dataset.bell) msg({ type: 'remind', reminder: JSON.parse(b.dataset.bell), ask: !allowed }).then(done);
    else msg({ type: 'remindOff', key: b.dataset.bellkey }).then(done);
    return true;
  }
  function drawReminders() {
    const list = Object.values(all()).filter((r) => r.fired && r.note && now() < (r.until || r.fired + 6 * 3600));
    const html = list.map((r) => `<div class="h"><b>🔔 ${esc(r.note.title)}</b></div><div class="r"><span>${esc(r.note.text)}</span></div>
      <div class="f"><a href="${esc(abs(r.link))}" data-k="${esc(r.key)}">Go there</a><button type="button" data-k="${esc(r.key)}">Dismiss</button></div>`).join('');
    if (html === drawn) return; drawn = html;
    if (!html) { box?.remove(); box = null; return; }
    if (!box) {
      box = C.noteBox();
      box.addEventListener('click', (e) => { const k = e.target.closest('[data-k]'); if (k) msg({ type: 'remindOff', key: k.dataset.k }); });
    }
    box.style.cssText = C.themeVars?.() || '';
    box.innerHTML = html;
  }
  Object.assign(C, { remindBtn, remindClick, drawReminders });
})();
