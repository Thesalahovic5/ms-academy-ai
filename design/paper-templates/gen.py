# -*- coding: utf-8 -*-
import os, re
OUT = "/tmp/papers"

BASE = """
@page { size: A4; margin: 14mm 12mm 18mm 12mm; }
* { box-sizing: border-box; }
body { margin:0; font-family: "Cairo","Segoe UI",Arial,sans-serif; color:#12131a; direction: rtl; }
.hdr { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid #b3122f; padding-bottom:6px; }
.hdr .who { font-weight:800; font-size:19px; color:#b3122f; line-height:1.25; }
.hdr .who small { display:block; font-size:12.5px; color:#1a1a1a; font-weight:700; direction:ltr; letter-spacing:.4px; }
.hdr .co { font-weight:800; font-size:13px; color:#0b1b3a; }
.foot { position: fixed; bottom: 0; left:0; right:0; display:flex; justify-content:space-between; font-size:10px; color:#7a7f8c; border-top:1px solid #e2d8c8; padding-top:4px; }
.title { margin:10px 0 2px; font-size:22px; font-weight:800; color:#0b1b3a; }
.sub { font-size:12.5px; color:#5b6273; margin-bottom:8px; }
"""

DATA = {
    "title": "Present Perfect",
    "grade": "تالتة إعدادي",
    "intro": "المضارع التام بيوصف حاجة بدأت في الماضي ولسه نتيجتها موجودة دلوقتي، أو حاجة حصلت في وقت مش محدد.",
    "rule": [
        "التكوين: have / has + التصريف التالت للفعل.",
        "مع he, she, it بنستخدم has، ومع I, you, we, they بنستخدم have.",
        "بنستخدم since مع نقطة زمنية، و for مع مدة زمنية.",
    ],
    "examples": [
        "I have finished my homework. — خلصت الواجب.",
        "She has lived in Alexandria since 2019. — ساكنة في إسكندرية من 2019.",
        "They have studied for three hours. — ذاكروا لمدة تلات ساعات.",
    ],
    "vocab": [
        ("since", "منذ", "She has worked here since 2020."),
        ("for", "لمدة", "He has slept for eight hours."),
        ("already", "بالفعل", "I have already eaten."),
        ("yet", "لسه", "She hasn't arrived yet."),
        ("just", "لسه حالاً", "They have just left."),
        ("ever", "في أي وقت", "Have you ever been to Cairo?"),
    ],
    "questions": [
        ("She ______ in Alexandria since 2019.", ["lives", "has lived", "lived", "is living"], 2),
        ("I ______ my homework already.", ["finish", "finished", "have finished", "finishing"], 3),
        ("They ______ for three hours.", ["study", "studied", "have studied", "studying"], 3),
        ("He ______ yet.", ["didn't arrive", "hasn't arrived", "doesn't arrive", "isn't arriving"], 2),
    ],
    "exercise": [
        "اكتب جملة عن نفسك فيها since.",
        "اكتب جملة عن نفسك فيها for.",
        "حوّل: He plays football. (إلى المضارع التام)",
        "صحّح: I have went to school.",
    ],
}

def header():
    return """<div class="hdr">
  <div class="who">مستر محمد صلاح<small>01555537241</small></div>
  <div class="co">شركة مستر محمد صلاح التعليمية</div>
</div>"""

def footer():
    return """<div class="foot"><span>شركة مستر محمد صلاح التعليمية · 01555537241</span><span>صفحة ١</span></div>"""

def page(extra_css, body, name):
    html = f"""<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>{BASE}{extra_css}</style></head><body>
{header()}
{body}
{footer()}
</body></html>"""
    open(os.path.join(OUT, name), "w", encoding="utf-8").write(html)

D = DATA

def is_en(t):
    return len(re.findall(r"[A-Za-z]", t)) > len(re.findall(r"[\u0600-\u06FF]", t))

def dattr(t):
    return ' dir="ltr" style="text-align:right"' if is_en(t) else ''


css1 = """
.ginfo { display:flex; justify-content:space-between; gap:10px; border:1.6px solid #b3122f; border-radius:8px; padding:7px 12px; margin:10px 0 12px; font-weight:700; font-size:13px; }
.ginfo span { flex:1; border-bottom:1px dotted #9aa1b1; padding-bottom:2px; }
.bar { background:#b3122f; color:#fff; font-weight:800; font-size:14px; padding:6px 12px; border-radius:6px; margin:14px 0 8px; display:flex; justify-content:space-between; }
.bar .pts { font-size:11px; font-weight:700; opacity:.9; }
.q { margin:0 0 12px; }
.q .stem { font-size:14px; font-weight:700; margin-bottom:6px; }
.opts { display:flex; flex-direction:column; gap:3px; font-size:13.5px; direction:ltr; text-align:right; align-items:flex-end; }
.opts span:before { content:"◻ "; color:#b3122f; font-size:12px; }\n.opts span { display:inline-block; direction:ltr; }
.lines div { border-bottom:1px dotted #9aa1b1; height:22px; }
.note { font-size:12.5px; background:#fdf6e9; border-inline-start:4px solid #0e6e6b; padding:8px 12px; border-radius:6px; }
"""
q_html = ""
for i, (stem, opts, _) in enumerate(D["questions"], 1):
    o = "".join(f"<span{dattr(x)}>{chr(97+i)}. {x}</span>" for i, x in enumerate(opts))
    q_html += f'<div class="q"><div class="stem"{dattr(stem)}>{i}) {stem}</div><div class="opts">{o}</div></div>'
body1 = f"""<div class="title">امتحان {D['title']} — {D['grade']}</div>
<div class="sub">الزمن: ٣٠ دقيقة · الدرجة الكلية: ٢٠</div>
<div class="ginfo"><span>الاسم: </span><span>الفصل: </span><span>التاريخ: </span></div>
<div class="note">{D['intro']}</div>
<div class="bar"><span>السؤال الأول: اختر الإجابة الصحيحة</span><span class="pts">١٢ درجة</span></div>
{q_html}
<div class="bar"><span>السؤال الثاني: اكتب بنفسك</span><span class="pts">٨ درجات</span></div>
{''.join(f'<div class="q"><div class="stem"{dattr(x)}>{i}) {x}</div><div class="lines"><div></div><div></div></div></div>' for i,x in enumerate(D['exercise'],1))}
"""
page(css1, body1, "1-classic.html")

css2 = """
.lead { display:grid; grid-template-columns:1.6fr 1fr; gap:10px; margin:10px 0 4px; }
.lead .txt { background:#fdf6e9; border-radius:10px; padding:10px 14px; font-size:13.5px; line-height:1.9; }
.lead .sum { background:#0b1b3a; color:#fff; border-radius:10px; padding:10px 14px; }
.lead .sum h4 { margin:0 0 6px; font-size:13px; color:#f0c987; }
.lead .sum ul { margin:0; padding-inline-start:16px; font-size:12.5px; line-height:1.9; }
h3.sec { font-size:15px; color:#0e6e6b; margin:16px 0 6px; padding-bottom:3px; border-bottom:1.5px solid #cfe4e2; }
.ex { background:#fff; border:1px solid #e6dfd0; border-radius:9px; padding:8px 12px; margin:6px 0; font-size:13.5px; }
table.v { width:100%; border-collapse:collapse; font-size:13px; margin-top:4px; }
table.v th { background:#0e6e6b; color:#fff; padding:5px 8px; text-align:start; font-size:12px; }
table.v td { border-bottom:1px solid #eee5d6; padding:5px 8px; }
table.v td:first-child { font-weight:800; color:#0b1b3a; direction:ltr; text-align:start; }
"""
body2 = f"""<div class="title">مذكرة {D['title']}</div>
<div class="sub">{D['grade']} · شرح مبسّط بأمثلة وكلمات مهمة</div>
<div class="lead">
  <div class="txt">{D['intro']}</div>
  <div class="sum"><h4>خلاصة في سطرين</h4><ul>{''.join(f'<li>{x}</li>' for x in D['rule'])}</ul></div>
</div>
<h3 class="sec">أمثلة على القاعدة</h3>
{''.join(f'<div class="ex">{x}</div>' for x in D['examples'])}
<h3 class="sec">كلمات لازم تعرفها</h3>
<table class="v"><tr><th>الكلمة</th><th>المعنى</th><th>مثال</th></tr>
{''.join(f'<tr><td>{w}</td><td>{m}</td><td dir="ltr" style="text-align:right">{e}</td></tr>' for w,m,e in D['vocab'])}</table>
"""
page(css2, body2, "2-lesson.html")

css3 = """
.vhead { background:#0b1b3a; color:#fff; border-radius:10px; padding:10px 14px; margin:10px 0 12px; display:flex; justify-content:space-between; align-items:center; }
.vhead b { font-size:15px; }
.vhead span { font-size:11.5px; color:#f0c987; }
table.vb { width:100%; border-collapse:collapse; font-size:13px; }
table.vb th { background:#b3122f; color:#fff; font-size:11.5px; padding:6px; text-align:start; }
table.vb td { padding:8px 6px; border-bottom:1px solid #eee; }
table.vb tr:nth-child(even) td { background:#fdf6e9; }
table.vb td.n { color:#b3122f; font-weight:800; width:26px; }
table.vb td.w { font-weight:800; direction:ltr; text-align:start; width:26%; }
table.vb td.e { direction:ltr; text-align:start; color:#5b6273; font-size:12px; }
"""
rows = "".join(f'<tr><td class="n">{i}</td><td class="w">{w}</td><td>{m}</td><td class="e">{e}</td></tr>' for i,(w,m,e) in enumerate(D['vocab']*2,1))
body3 = f"""<div class="title">قائمة كلمات — {D['title']}</div>
<div class="sub">{D['grade']} · احفظ الكلمة ومعناها</div>
<div class="vhead"><b>{len(D['vocab'])*2} كلمة في القائمة</b><span>راجع الكلمات كل يوم ١٠ دقايق</span></div>
<table class="vb"><tr><th></th><th>الكلمة</th><th>المعنى</th><th>مثال</th></tr>{rows}</table>
"""
page(css3, body3, "3-vocab.html")

css4 = """
.grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px; }
.box { border:1.6px dashed #b3122f; border-radius:10px; padding:10px 12px; min-height:96px; }
.box h4 { margin:0 0 6px; font-size:13px; color:#b3122f; }
.box .lines div { border-bottom:1px dotted #9aa1b1; height:22px; }
.wide { grid-column: 1 / -1; }
.opts { font-size:13px; display:flex; gap:14px; flex-wrap:wrap; margin-top:4px; direction:ltr; justify-content:flex-end; }
.opts span:before { content:"◻ "; color:#0e6e6b; }
.tip { background:#eef7f6; border-radius:10px; padding:9px 13px; font-size:12.5px; color:#0b3b3a; margin-top:10px; }
"""
qboxes = ""
for i,(stem,opts,_) in enumerate(D["questions"],1):
    o = "".join(f"<span{dattr(x)}>{x}</span>" for x in opts)
    qboxes += f'<div class="box"><h4>سؤال {i}</h4><div{dattr(stem)} style="font-size:13px;font-weight:700">{stem}</div><div class="opts">{o}</div></div>'
body4 = f"""<div class="title">ورقة تدريبات — {D['title']}</div>
<div class="sub">{D['grade']} · حلّ في الصندوق، ولو مش عارف ارجع للقاعدة الأول</div>
<div class="tip">{D['intro']}</div>
<div class="grid">{qboxes}</div>
<div class="grid"><div class="box wide"><h4>اكتب بنفسك</h4><div class="lines">{''.join('<div></div>' for _ in range(4))}</div></div></div>
"""
page(css4, body4, "4-worksheet.html")

css5 = """
.rib { display:flex; gap:0; margin:12px 0 0; border-radius:10px; overflow:hidden; border:1px solid #e6dfd0; }
.rib .tag { background:#0e6e6b; color:#fff; font-weight:800; font-size:12.5px; padding:9px 12px; min-width:96px; display:flex; align-items:center; }
.rib.red .tag { background:#b3122f; }
.rib.navy .tag { background:#0b1b3a; }
.rib .body { padding:9px 14px; font-size:13.5px; line-height:1.95; flex:1; background:#fff; }
.rib .body ul { margin:0; padding-inline-start:16px; }
.rib .body li { margin:2px 0; }
.kv { display:flex; gap:8px; flex-wrap:wrap; margin-top:8px; }
.kv div { background:#fdf6e9; border-radius:8px; padding:6px 10px; font-size:12.5px; }
.kv b { color:#b3122f; direction:ltr; }
"""
body5 = f"""<div class="title">{D['title']} — {D['grade']}</div>
<div class="sub">ورقة مراجعة سريعة قبل الامتحان</div>
<div class="rib navy"><div class="tag">الفكرة</div><div class="body">{D['intro']}</div></div>
<div class="rib"><div class="tag">القاعدة</div><div class="body"><ul>{''.join(f'<li>{x}</li>' for x in D['rule'])}</ul></div></div>
<div class="rib red"><div class="tag">أمثلة</div><div class="body"><ul>{''.join(f'<li>{x}</li>' for x in D['examples'])}</ul></div></div>
<div class="rib"><div class="tag">كلمات</div><div class="body"><div class="kv">{''.join(f'<div><b>{w}</b> = {m}</div>' for w,m,e in D['vocab'])}</div></div></div>
<div class="rib navy"><div class="tag">جرّب</div><div class="body"><ul>{''.join(f'<li>{x}</li>' for x in D['exercise'])}</ul></div></div>
"""
page(css5, body5, "5-bars.html")
print("written")
