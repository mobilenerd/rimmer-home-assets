'use strict';
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = 86400000;
  const parse = (d) => (d ? new Date(d + 'T00:00:00Z') : null);
  const iso = (dt) => dt.toISOString().slice(0, 10);
  const todayIso = () => { const n = new Date(); return iso(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))); };
  const fmt = (d) => d ? parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
  const fmtY = (d) => d ? parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const STATUS_CLASS = { 'Not started': 's-not', 'In progress': 's-prog', Blocked: 's-block', Done: 's-done' };

  let S = null; // server state
  let filter = 'all';
  let zoom = 'week';
  let view = 'tasks';
  let editing = null;

  // ---------- API ----------
  async function api(method, url, body) {
    const res = await fetch('api/' + url, {
      method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'ticplan' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && url !== 'login') { showLogin(); throw new Error(data.error || 'Please sign in.'); }
    if (!res.ok) { const e = new Error(data.error || 'Something went wrong.'); e.status = res.status; e.data = data; throw e; }
    return data;
  }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500);
  }

  const canEdit = () => S && (S.me.role === 'admin' || S.me.role === 'member');
  const isAdmin = () => S && S.me.role === 'admin';
  const stepName = (n) => (S.steps.find((s) => s.n === Number(n)) || {}).name || '';
  const crit = (id) => S.criteria.find((c) => c.id === Number(id));
  const people = (t) => [t.owner, ...String(t.contributors || '').split(',')].map((s) => s.trim()).filter(Boolean);

  // ---------- Login ----------
  function showLogin() { $('#app').hidden = true; $('#login').hidden = false; }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; $('#loginError').textContent = '';
    const btn = $('button', f); btn.disabled = true;
    try {
      await api('POST', 'login', { username: f.username.value, password: f.password.value });
      f.password.value = '';
      await load();
    } catch (err) { $('#loginError').textContent = err.message; }
    finally { btn.disabled = false; }
  });
  $('#logout').addEventListener('click', async () => { await api('POST', 'logout').catch(() => {}); S = null; showLogin(); });

  async function load() {
    S = await api('GET', 'state');
    $('#login').hidden = true; $('#app').hidden = false;
    document.body.classList.toggle('readonly', !canEdit());
    render();
  }

  // ---------- Render ----------
  function render() {
    $('#circleName').textContent = S.settings.circleName || 'TIC Plan';
    $('#stepPill').textContent = `Step ${S.settings.currentStep}: ${stepName(S.settings.currentStep)}`;
    $('#stepPill').disabled = !isAdmin();
    $('#whoName').textContent = S.me.display + (S.me.role === 'viewer' ? ' (read only)' : S.me.role === 'admin' ? ' (leader)' : '');
    $('#addBtn').hidden = !canEdit() || view === 'score';
    const names = new Set(['Circle', ...S.users.filter((u) => u.role !== 'viewer').map((u) => u.display)]);
    S.tasks.forEach((t) => people(t).forEach((p) => names.add(p)));
    $('#people').innerHTML = [...names].map((n) => `<option value="${esc(n)}">`).join('');
    if (view === 'tasks') renderTasks();
    if (view === 'gantt') renderGantt();
    if (view === 'score') renderScore();
  }

  function filtered() {
    const me = S.me.display.toLowerCase(); const meU = S.me.username.toLowerCase();
    return S.tasks.filter((t) => {
      if (filter === 'open') return t.status !== 'Done';
      if (filter === 'gates') return t.milestone;
      if (filter === 'mine') return people(t).some((p) => { p = p.toLowerCase(); return p === me || p === meU || p === me.split(' ')[0]; });
      return true;
    });
  }

  function renderTasks() {
    const tasks = filtered(); const today = todayIso();
    const cur = S.settings.currentStep;
    let html = '';
    for (const st of S.steps) {
      const ts = tasks.filter((t) => t.step === st.n);
      const all = S.tasks.filter((t) => t.step === st.n);
      if (!ts.length && filter !== 'all') continue;
      const done = all.filter((t) => t.status === 'Done').length;
      const open = st.n >= cur - 0 && st.n <= cur + 1;
      html += `<details class="step ${st.n === cur ? 'current' : ''} ${st.n < cur ? 'past' : ''}" ${open || filter !== 'all' ? 'open' : ''}>
        <summary><span class="num">${st.n}</span><span class="sname">${esc(st.name)}</span><span class="count">${done}/${all.length}</span></summary>
        <ul class="tasks">${ts.map((t) => taskRow(t, today)).join('') || '<li class="empty">No tasks yet.</li>'}</ul>
      </details>`;
    }
    $('#taskList').innerHTML = html || '<p class="muted">Nothing matches this filter.</p>';
  }

  function taskRow(t, today) {
    const late = t.status !== 'Done' && t.due && t.due < today;
    const c = crit(t.criterion);
    const dates = t.start && t.due && t.start !== t.due ? `${fmt(t.start)} to ${fmtY(t.due)}` : fmtY(t.due || t.start);
    const who = [t.owner, t.contributors].filter(Boolean).join(', ');
    return `<li class="task ${STATUS_CLASS[t.status]} ${late ? 'late' : ''}" data-id="${t.id}">
      <button class="tick" data-tick="${t.id}" aria-label="Mark done" ${canEdit() ? '' : 'disabled'}>${t.status === 'Done' ? '✓' : ''}</button>
      <div class="tbody" data-open="${t.id}">
        <div class="ttitle">${t.milestone ? '<span class="gate">GATE</span> ' : ''}${esc(t.title)}</div>
        <div class="tmeta">
          ${dates ? `<span class="${late ? 'latetext' : ''}">${esc(dates)}${late ? ' (overdue)' : ''}</span>` : '<span>No dates</span>'}
          ${who ? `<span>${esc(who)}</span>` : ''}
          <span class="status">${esc(t.status)}</span>
          ${c ? `<span class="crit" title="${esc(c.name)}">C${c.id} ×${c.weight}</span>` : ''}
          ${t.evidence ? '<span class="ev">Evidence ✓</span>' : ''}
        </div>
      </div>
    </li>`;
  }

  $('#taskList').addEventListener('click', async (e) => {
    const tick = e.target.closest('[data-tick]');
    if (tick && canEdit()) {
      const t = S.tasks.find((x) => x.id === Number(tick.dataset.tick));
      await saveTask(t.id, { ...t, status: t.status === 'Done' ? 'In progress' : 'Done' });
      return;
    }
    const open = e.target.closest('[data-open]');
    if (open) openEditor(S.tasks.find((x) => x.id === Number(open.dataset.open)));
  });

  $('#filters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f; $$('#filters .chip').forEach((c) => c.classList.toggle('active', c === b)); renderTasks();
  });

  // ---------- Gantt ----------
  function renderGantt() {
    const dated = S.tasks.filter((t) => t.start || t.due);
    const undated = S.tasks.length - dated.length;
    $('#undated').textContent = undated ? `${undated} task${undated > 1 ? 's have' : ' has'} no dates and ${undated > 1 ? 'are' : 'is'} not shown.` : '';
    if (!dated.length) { $('#gantt').innerHTML = '<p class="muted">Add start and due dates to tasks to see them here.</p>'; return; }
    const ppd = zoom === 'week' ? 6 : 2.2; // pixels per day
    let min = Math.min(...dated.map((t) => parse(t.start || t.due).getTime()));
    let max = Math.max(...dated.map((t) => parse(t.due || t.start).getTime()));
    const today = parse(todayIso()).getTime();
    min = Math.min(min, today); max = Math.max(max, today);
    // Start on the first of the month, end at the end of the month.
    const d0 = new Date(min); const start = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1);
    const d1 = new Date(max); const end = Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth() + 1, 1);
    const days = Math.round((end - start) / DAY);
    const width = Math.ceil(days * ppd);
    const x = (ms) => ((ms - start) / DAY) * ppd;

    // Header: months, plus week ticks (Mondays) in week zoom.
    let months = ''; let grid = '';
    for (let m = new Date(start); m.getTime() < end; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
      const next = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1);
      const label = m.toLocaleDateString('en-GB', { month: zoom === 'week' ? 'long' : 'short', year: m.getUTCMonth() === 0 || m.getTime() === start ? 'numeric' : undefined, timeZone: 'UTC' });
      months += `<div class="gm" style="left:${x(m.getTime())}px;width:${x(next) - x(m.getTime())}px">${esc(label)}</div>`;
      grid += `<div class="gl month" style="left:${x(m.getTime())}px"></div>`;
    }
    let weeks = '';
    if (zoom === 'week') {
      let w = start; while (new Date(w).getUTCDay() !== 1) w += DAY;
      for (; w < end; w += 7 * DAY) {
        weeks += `<div class="gw" style="left:${x(w)}px">${new Date(w).getUTCDate()}</div>`;
        grid += `<div class="gl" style="left:${x(w)}px"></div>`;
      }
    }
    const cur = S.settings.currentStep;
    let rows = '';
    for (const st of S.steps) {
      const ts = dated.filter((t) => t.step === st.n);
      if (!ts.length) continue;
      const s0 = Math.min(...ts.map((t) => parse(t.start || t.due).getTime()));
      const s1 = Math.max(...ts.map((t) => parse(t.due || t.start).getTime())) + DAY;
      rows += `<div class="grow gstep ${st.n === cur ? 'current' : ''}"><div class="glabel">${st.n}. ${esc(st.name)}</div>
        <div class="gtrack" style="width:${width}px"><div class="gsum" style="left:${x(s0)}px;width:${Math.max(x(s1) - x(s0), 3)}px"></div></div></div>`;
      for (const t of ts) {
        const a = parse(t.start || t.due).getTime(); const b = parse(t.due || t.start).getTime() + DAY;
        const title = `${t.title} | ${fmtY(t.start)}${t.due && t.due !== t.start ? ' to ' + fmtY(t.due) : ''} | ${t.owner || 'No owner'} | ${t.status}`;
        const bar = t.milestone
          ? `<div class="gdia ${STATUS_CLASS[t.status]}" style="left:${x(b - DAY / 2) - 7}px" title="${esc(title)}"></div>`
          : `<div class="gbar ${STATUS_CLASS[t.status]}" style="left:${x(a)}px;width:${Math.max(x(b) - x(a), 4)}px" title="${esc(title)}"></div>`;
        rows += `<div class="grow" data-open="${t.id}"><div class="glabel task">${t.milestone ? '◆ ' : ''}${esc(t.title)}<small>${esc(t.owner || '')}</small></div>
          <div class="gtrack" style="width:${width}px">${bar}</div></div>`;
      }
    }
    $('#gantt').innerHTML = `<div class="ginner" style="--w:${width}px">
      <div class="grow ghead"><div class="glabel">Task</div><div class="gtrack" style="width:${width}px">${months}${weeks}</div></div>
      <div class="gbody"><div class="ggrid" style="width:${width}px">${grid}<div class="gtoday" style="left:${x(today + DAY / 2)}px"></div></div>${rows}</div>
    </div>`;
    // Scroll so today is in view.
    const g = $('#gantt'); g.scrollLeft = Math.max(0, x(today) - 60);
  }

  $('#gantt').addEventListener('click', (e) => {
    const r = e.target.closest('[data-open]'); if (r) openEditor(S.tasks.find((x) => x.id === Number(r.dataset.open)));
  });
  $('#zoom').addEventListener('click', (e) => {
    const b = e.target.closest('[data-z]'); if (!b) return;
    zoom = b.dataset.z; $$('#zoom .chip').forEach((c) => c.classList.toggle('active', c === b)); renderGantt();
  });
  $('#printGantt').addEventListener('click', () => window.print());

  // ---------- Scorecard ----------
  function renderScore() {
    let maxTotal = 0;
    const rows = S.criteria.map((c) => {
      const ts = S.tasks.filter((t) => t.criterion === c.id);
      const done = ts.filter((t) => t.status === 'Done').length;
      const ev = ts.filter((t) => t.evidence).length;
      const max = c.weight * 5; maxTotal += max;
      const pct = ts.length ? Math.round((done / ts.length) * 100) : 0;
      const warn = !ts.length ? 'No tasks yet' : '';
      return `<details class="crit-card">
        <summary>
          <div class="cc-head"><span class="cc-name">C${c.id}. ${esc(c.name)}</span><span class="cc-max">×${c.weight} = ${max} pts</span></div>
          <div class="cc-sub">Step${c.steps.length > 1 ? 's' : ''} ${c.steps.join(' and ')} · ${done}/${ts.length} tasks done · ${ev} with evidence ${warn ? `· <b class="latetext">${warn}</b>` : ''}</div>
          <div class="meter"><span style="width:${pct}%"></span></div>
        </summary>
        <p class="small"><b>Judges ask:</b></p><ul class="qs">${c.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>
        <ul class="tasks compact">${ts.map((t) => taskRow(t, todayIso())).join('') || '<li class="empty">Tag tasks with this criterion to build evidence.</li>'}</ul>
      </details>`;
    }).join('');
    $('#scorecard').innerHTML = rows + `<p class="small muted">Weightings total ${maxTotal} points.</p>`;

    const map = new Map();
    const canon = (n) => {
      const l = n.trim().toLowerCase();
      const u = S.users.find((x) => x.username.toLowerCase() === l || x.display.toLowerCase() === l || x.display.toLowerCase().split(' ')[0] === l);
      return u ? u.display : n.trim();
    };
    const add = (name, key) => { const k = canon(name); if (!k || k === 'Circle') return; const m = map.get(k.toLowerCase()) || { name: k, owned: 0, done: 0, helped: 0 }; m[key]++; map.set(k.toLowerCase(), m); };
    S.users.filter((u) => u.role !== 'viewer').forEach((u) => { if (!map.has(u.display.toLowerCase())) map.set(u.display.toLowerCase(), { name: u.display, owned: 0, done: 0, helped: 0 }); });
    for (const t of S.tasks) {
      if (t.owner) { add(t.owner, 'owned'); if (t.status === 'Done') add(t.owner, 'done'); }
      String(t.contributors || '').split(',').forEach((p) => add(p, 'helped'));
    }
    const list = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    const circleTasks = S.tasks.filter((t) => t.owner === 'Circle').length;
    $('#contrib').innerHTML = `<table class="ctable"><thead><tr><th>Member</th><th>Owns</th><th>Done</th><th>Helped</th></tr></thead><tbody>
      ${list.map((m) => `<tr class="${m.owned + m.helped === 0 ? 'zero' : ''}"><td>${esc(m.name)}</td><td>${m.owned}</td><td>${m.done}</td><td>${m.helped}</td></tr>`).join('')}
      </tbody></table>${circleTasks ? `<p class="small muted">${circleTasks} task${circleTasks > 1 ? 's are' : ' is'} owned by "Circle". Give each a named owner once members join.</p>` : ''}`;
  }
  $('#scorecard').addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]'); if (o) openEditor(S.tasks.find((x) => x.id === Number(o.dataset.open)));
  });

  // ---------- Tabs ----------
  $$('.tabs [data-view]').forEach((b) => b.addEventListener('click', () => {
    view = b.dataset.view;
    $$('.tabs [data-view]').forEach((x) => x.classList.toggle('active', x === b));
    $$('.view').forEach((v) => { v.hidden = v.id !== 'view-' + view; });
    render();
  }));

  // ---------- Editor ----------
  const form = $('#taskForm');
  function fillSelects() {
    $('#fStep').innerHTML = S.steps.map((s) => `<option value="${s.n}">${s.n}. ${esc(s.name)}</option>`).join('');
    $('#fStatus').innerHTML = S.statuses.map((s) => `<option>${esc(s)}</option>`).join('');
  }
  function fillCriteria(step, selected) {
    const fit = S.criteria.filter((c) => c.steps.includes(Number(step)));
    const rest = S.criteria.filter((c) => !c.steps.includes(Number(step)));
    const opt = (c) => `<option value="${c.id}" ${Number(selected) === c.id ? 'selected' : ''}>C${c.id}. ${esc(c.name)} (×${c.weight})</option>`;
    $('#fCriterion').innerHTML = `<option value="">None</option><optgroup label="For this step">${fit.map(opt).join('')}</optgroup><optgroup label="Other">${rest.map(opt).join('')}</optgroup>`;
    showCritHelp();
  }
  function showCritHelp() {
    const c = crit($('#fCriterion').value);
    $('#criterionHelp').textContent = c ? 'Judges ask: ' + c.questions.join(' ') : '';
    $('#criterionHelp').hidden = !c;
  }
  $('#fStep').addEventListener('change', () => fillCriteria($('#fStep').value, $('#fCriterion').value));
  $('#fCriterion').addEventListener('change', showCritHelp);

  function openEditor(t) {
    fillSelects();
    editing = t || null;
    const d = t || { title: '', step: S.settings.currentStep, status: 'Not started', owner: S.me.display, contributors: '', start: todayIso(), due: '', milestone: 0, evidence: '', notes: '', criterion: null };
    $('#editorTitle').textContent = t ? (canEdit() ? 'Edit task' : 'Task') : 'New task';
    for (const k of ['title', 'owner', 'contributors', 'start', 'due', 'evidence', 'notes']) form[k].value = d[k] || '';
    form.step.value = d.step; form.status.value = d.status; form.milestone.checked = !!d.milestone;
    fillCriteria(d.step, d.criterion);
    $('#editedBy').innerHTML = t ? `Last changed by ${esc(t.updated_by || 'unknown')} on ${fmtY(t.updated_at.slice(0, 10))}` +
      (t.evidence && /^https?:\/\//.test(t.evidence) ? ` · <a href="${esc(t.evidence)}" target="_blank" rel="noopener">Open evidence</a>` : '') : '';
    $('#formError').textContent = '';
    $('#deleteBtn').hidden = !t || !canEdit();
    $('#saveBtn').hidden = !canEdit();
    $$('input,select,textarea', form).forEach((el) => { el.disabled = !canEdit(); });
    $('#editor').showModal();
  }

  function formData() {
    return {
      title: form.title.value, step: Number(form.step.value), status: form.status.value,
      criterion: form.criterion.value || null, owner: form.owner.value, contributors: form.contributors.value,
      start: form.start.value || null, due: form.due.value || null, milestone: form.milestone.checked,
      evidence: form.evidence.value, notes: form.notes.value,
    };
  }

  async function saveTask(id, data) {
    try {
      const saved = id ? await api('PUT', 'tasks/' + id, data) : await api('POST', 'tasks', data);
      const i = S.tasks.findIndex((t) => t.id === saved.id);
      if (i >= 0) S.tasks[i] = saved; else S.tasks.push(saved);
      S.tasks.sort((a, b) => a.step - b.step || a.sort - b.sort || a.id - b.id);
      render();
      return true;
    } catch (err) {
      if (err.status === 409) { await load(); toast(err.message); }
      else toast(err.message);
      return err;
    }
  }

  form.addEventListener('submit', async (e) => {
    if (e.submitter && e.submitter.value === 'cancel') return;
    e.preventDefault();
    const data = formData();
    if (editing) data.version = editing.version;
    const r = await saveTask(editing && editing.id, data);
    if (r === true) $('#editor').close(); else $('#formError').textContent = r.message;
  });

  $('#deleteBtn').addEventListener('click', async () => {
    if (!editing) return;
    const btn = $('#deleteBtn');
    if (btn.textContent === 'Delete') { btn.textContent = 'Tap again to delete'; return; }
    try {
      await api('DELETE', 'tasks/' + editing.id);
      S.tasks = S.tasks.filter((t) => t.id !== editing.id);
      $('#editor').close(); render();
    } catch (err) { $('#formError').textContent = err.message; }
  });
  $('#editor').addEventListener('close', () => { $('#deleteBtn').textContent = 'Delete'; });
  $('#addBtn').addEventListener('click', () => openEditor(null));

  // ---------- Current step (leader only) ----------
  $('#stepPill').addEventListener('click', () => {
    if (!isAdmin()) return;
    $('#stepSelect').innerHTML = S.steps.map((s) => `<option value="${s.n}" ${s.n === S.settings.currentStep ? 'selected' : ''}>${s.n}. ${esc(s.name)}</option>`).join('');
    $('#stepDialog').showModal();
  });
  $('#stepDialog').addEventListener('close', async () => {
    if ($('#stepDialog').returnValue !== 'save') return;
    try { S.settings = await api('PUT', 'settings', { currentStep: Number($('#stepSelect').value) }); render(); }
    catch (err) { toast(err.message); }
  });

  // Refresh when the app comes back to the foreground (phones), so edits by others show up.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S && !$('#editor').open) load().catch(() => {});
  });

  load().catch(() => showLogin());
})();
