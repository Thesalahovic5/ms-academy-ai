/* MS ACADEMY — تعديل بيانات الطالب (إضافة مستقلة)
   بيضيف زرار «تعديل» جنب كل طالب في صفحة إدارة الطلاب، بيفتح نموذج صغير
   للاسم والصف والمجموعة، وبيحفظ في نفس قاعدة البرنامج بجلسة الدخول بتاعتك.
   لو النسخة الجديدة من البرنامج فيها الزرار أصلاً، الملف ده مابيعملش حاجة. */
(function () {
  'use strict';
  var SB = 'https://nvgjoudgbycktynujbin.supabase.co';
  var KEY = 'sb_publishable_I8OGzqzm6ly1_iewi5AmOQ_BvhZAJ2e';
  var GRADES = ['Prim 3', 'Prim 4', 'Prim 5', 'Prim 6', 'Prep 1', 'Prep 2', 'Prep 3', 'Sec 1', 'Sec 2', 'Sec 3'];

  function token() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i), v = null;
        try { v = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { continue; }
        if (!v || typeof v !== 'object') continue;
        if (typeof v.access_token === 'string' && v.access_token) return v.access_token;
        if (v.session && typeof v.session.access_token === 'string' && v.session.access_token) return v.session.access_token;
        if (v.currentSession && v.currentSession.access_token) return v.currentSession.access_token;
      }
    } catch (e) {}
    return null;
  }

  function api(path, opts) {
    var t = token();
    if (!t) return Promise.reject(new Error('no-session'));
    opts = opts || {};
    var headers = { apikey: KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
    if (opts.headers) { for (var h in opts.headers) headers[h] = opts.headers[h]; }
    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.body) init.body = opts.body;
    return fetch(SB + '/rest/v1/' + path, init);
  }

  var students = null;
  function loadStudents() {
    return api('students?select=id,full_name,grade,group_name,parent_phone,status&order=created_at.desc')
      .then(function (r) { if (!r.ok) throw new Error('read ' + r.status); return r.json(); })
      .then(function (rows) { students = rows || []; return students; });
  }

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  function modal(student) {
    var old = document.getElementById('ms-edit-overlay');
    if (old) old.remove();
    var ov = el('div');
    ov.id = 'ms-edit-overlay';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(4,8,20,.72);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl';
    var card = el('div');
    card.style.cssText = 'background:#0d1424;color:#e8eefc;border:1px solid #24304a;border-radius:14px;padding:18px;max-width:420px;width:100%;font-family:inherit;box-shadow:0 20px 50px rgba(0,0,0,.5)';
    card.appendChild(el('h3', null, 'تعديل بيانات الطالب')).style.cssText = 'margin:0 0 12px;font-size:17px';
    var nameI = el('input'); nameI.value = student.full_name || ''; nameI.placeholder = 'الاسم';
    var gradeS = el('select');
    var o0 = el('option', null, 'اختار'); o0.value = ''; gradeS.appendChild(o0);
    GRADES.forEach(function (g) { var o = el('option', null, g); o.value = g; gradeS.appendChild(o); });
    gradeS.value = student.grade || '';
    var groupI = el('input'); groupI.value = student.group_name || ''; groupI.placeholder = 'المجموعة';
    [nameI, gradeS, groupI].forEach(function (f) {
      f.style.cssText = 'width:100%;box-sizing:border-box;margin:0 0 10px;padding:10px;border-radius:9px;border:1px solid #2b3853;background:#111a2d;color:#e8eefc;font-family:inherit;font-size:14px';
      card.appendChild(f);
    });
    var msg = el('p', null, ''); msg.style.cssText = 'margin:0 0 10px;font-size:13px;color:#f2b8b5';
    card.appendChild(msg);
    var row = el('div'); row.style.cssText = 'display:flex;gap:8px';
    var save = el('button', null, 'احفظ التعديل');
    save.style.cssText = 'flex:1;padding:11px;border:0;border-radius:9px;background:#2563eb;color:#fff;font-family:inherit;font-size:14px;cursor:pointer';
    var cancel = el('button', null, 'إلغاء');
    cancel.style.cssText = 'padding:11px 16px;border:1px solid #2b3853;border-radius:9px;background:transparent;color:#cfd9ee;font-family:inherit;font-size:14px;cursor:pointer';
    row.appendChild(save); row.appendChild(cancel); card.appendChild(row);
    ov.appendChild(card); document.body.appendChild(ov);
    cancel.onclick = function () { ov.remove(); };
    ov.onclick = function (ev) { if (ev.target === ov) ov.remove(); };
    save.onclick = function () {
      var nm = nameI.value.trim();
      if (!nm) { msg.textContent = 'اكتب الاسم.'; return; }
      save.disabled = true; save.textContent = 'بيحفظ...'; msg.textContent = '';
      api('students?id=eq.' + encodeURIComponent(student.id), {
        method: 'PATCH',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ full_name: nm, grade: gradeS.value || null, group_name: groupI.value.trim() || null })
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 120)); });
        ov.remove();
        location.reload();
      }).catch(function (e) {
        save.disabled = false; save.textContent = 'احفظ التعديل';
        msg.textContent = 'مقدرتش أحفظ: ' + (e && e.message ? e.message : 'خطأ');
      });
    };
  }

  function openFor(name) {
    var go = students ? Promise.resolve(students) : loadStudents();
    go.then(function (list) {
      var s = list.filter(function (x) { return (x.full_name || '').trim() === name; })[0];
      if (!s) { alert('مش لاقي الطالب في القاعدة. حدّث الصفحة وجرّب تاني.'); return; }
      modal(s);
    }).catch(function (e) { alert('مقدرتش أقرا بيانات الطالب: ' + (e && e.message ? e.message : '')); });
  }

  function inject() {
    var rows = [].slice.call(document.querySelectorAll('.ms-ledger-row'));
    if (!rows.length) return;
    rows.forEach(function (r) {
      if (r.getAttribute('data-ms-edit')) return;
      var btns = [].slice.call(r.querySelectorAll('button'));
      var hasEdit = btns.filter(function (b) { return b.textContent.trim() === 'تعديل'; })[0];
      var nameEl = r.querySelector('.ms-ledger-amount');
      if (!nameEl) return;
      if (hasEdit) { r.setAttribute('data-ms-edit', '1'); return; }
      var name = nameEl.textContent.trim();
      var b = el('button', 'ms-btn ms-btn-ghost', 'تعديل');
      b.type = 'button';
      b.onclick = function () { openFor(name); };
      if (btns.length) r.insertBefore(b, btns[0]); else r.appendChild(b);
      r.setAttribute('data-ms-edit', '1');
    });
  }

  var t = null;
  function schedule() { clearTimeout(t); t = setTimeout(inject, 300); }
  function boot() {
    inject();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', schedule);
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(boot, 800);
  else window.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 800); });
})();
