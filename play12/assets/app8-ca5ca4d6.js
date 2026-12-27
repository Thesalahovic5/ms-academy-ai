
(function(){
  var d=document;
  function $(id){return d.getElementById(id);}
  var coinCache=null;
  function coinsGet(){
    if(coinCache!==null){return coinCache;}
    var n=0;try{n=Number(localStorage.getItem('ms-play-coins.v1')||0)||0;}catch(e){n=0;}
    coinCache=n;return n;
  }
  function coinsSet(n){
    coinCache=n;
    try{localStorage.setItem('ms-play-coins.v1',String(n));}catch(e){}
    showCoins();
  }
  function showCoins(){
    var v=String(coinsGet()),a=$('coins'),b=$('coins-acc');
    if(a){a.innerHTML=v;}
    if(b){b.innerHTML=v;}
  }
  showCoins();

  /* الولد: دوسة = بيتلف وبيتكلم. من غير أي حركة مطلوبة عشان الصفحة تفتح. */
  var boy=$('boy'),bubble=$('bubble'),lines=['أنا جاهز!','دوس على فرع يا بطل!','يلا نلعب!','إيه يا وحش؟'],li=0,timer=null;
  var st={flip:false,hop:false};
  function paint(){if(boy){boy.className='boy'+(st.flip?' flip':'')+(st.hop?' hop':'');}}
  if(boy){
    boy.onclick=function(){
      st.flip=!st.flip;st.hop=true;paint();
      if(bubble){bubble.innerHTML=lines[li%lines.length];li++;bubble.className='bubble show';}
      if(timer){clearTimeout(timer);}
      timer=setTimeout(function(){st.hop=false;paint();if(bubble){bubble.className='bubble';}},1500);
      return false;
    };
  }

  /* اللعبة على صفحة الوحدة: الأسئلة من كلمات الوحدة نفسها */
  var host=$('quiz'),data=$('unit-data');
  if(host&&data){
    var words=[];
    try{words=JSON.parse(data.innerHTML||'[]');}catch(e){words=[];}
    /* the game only draws from pairs reviewed word by word: third element = 1 */
    words=words.filter(function(p){return p&&p[2]===1;});
    if(words.length<4){host.innerHTML='<p>الوحدة دي مافيهاش كلمات كفاية للعبة.</p>';}
    else{
      var qs=[],i=0,score=0,picked=null;
      build();render();
      function shuffle(a){for(var k=a.length-1;k>0;k--){var j=Math.floor(Math.random()*(k+1));var t=a[k];a[k]=a[j];a[j]=t;}return a;}
      function build(){
        qs=[];var pool=words.slice();shuffle(pool);
        var pickedWords=pool.slice(0,Math.min(8,pool.length));
        for(var k=0;k<pickedWords.length;k++){
          var it=pickedWords[k],others=[];
          for(var j=0;j<pool.length;j++){
            if(pool[j][1]!==it[1]&&others.indexOf(pool[j][1])<0){others.push(pool[j][1]);}
            if(others.length===3){break;}
          }
          if(others.length<3){continue;}
          var opts=others.concat([it[1]]);shuffle(opts);
          qs.push({w:it[0],a:it[1],o:opts});
        }
        if(!qs.length){host.innerHTML='<p>الوحدة دي مافيهاش كلمات كفاية للعبة.</p>';return;}
        i=0;score=0;picked=null;
      }
      function render(){
        if(!qs.length){return;}
        if(i>=qs.length){result();return;}
        var q=qs[i],html='<p class="meta">سؤال '+(i+1)+' من '+qs.length+'</p><p class="word">'+esc(q.w)+'</p>';
        for(var k=0;k<q.o.length;k++){
          html+='<button type="button" class="opt" data-v="'+esc(q.o[k])+'">'+esc(q.o[k])+'</button>';
        }
        html+='<div id="next"></div>';
        host.innerHTML=html;
        var btns=host.getElementsByTagName('button');
        for(var b=0;b<btns.length;b++){
          btns[b].onclick=function(){
            if(picked!==null){return;}
            var val=this.getAttribute('data-v');
            picked=val;
            var all=host.getElementsByTagName('button');
            for(var x=0;x<all.length;x++){
              var v=all[x].getAttribute('data-v');
              if(v===q.a){all[x].className='opt right';}
              else if(v===val){all[x].className='opt wrong';}
              all[x].disabled=true;
            }
            if(val===q.a){score++;coinsSet(coinsGet()+1);}
            $('next').innerHTML='<button type="button" class="btn" id="nextbtn">'+(i+1>=qs.length?'شوف النتيجة':'اللي بعده')+'</button>';
            $('nextbtn').onclick=function(){i++;picked=null;render();};
          };
        }
      }
      function result(){
        var msg=score===qs.length?'كله صح! 👏':(score>=qs.length/2?'شغل حلو، كمّل.':'جرّب تاني، هتظبط.');
        host.innerHTML='<p class="word">'+score+' / '+qs.length+'</p><p class="meta">'+msg+'</p>'+
          '<button type="button" class="btn" id="again">العب تاني</button>';
        $('again').onclick=function(){build();render();};
      }
    }
  }

  /* الترتيب: نفس قاعدة بيانات البرنامج */
  var rk=$('rank-list');
  if(rk){
    try{
      var xhr=new XMLHttpRequest();
      xhr.open('POST','https://nvgjoudgbycktynujbin.supabase.co/rest/v1/rpc/game_rank',true);
      xhr.setRequestHeader('apikey','sb_publishable_I8OGzqzm6ly1_iewi5AmOQ_BvhZAJ2e');
      xhr.setRequestHeader('Authorization','Bearer sb_publishable_I8OGzqzm6ly1_iewi5AmOQ_BvhZAJ2e');
      xhr.setRequestHeader('Content-Type','application/json');
      xhr.onreadystatechange=function(){
        if(xhr.readyState!==4){return;}
        if(xhr.status<200||xhr.status>=300){rk.innerHTML='<p>النت واقع شوية، جرّب تاني بعد شوية.</p>';return;}
        var rows=[];
        try{var j=JSON.parse(xhr.responseText);rows=(j&&j.top)?j.top:[];}catch(e){rows=[];}
        if(!rows.length){rk.innerHTML='<p>لسه مفيش نتايج. أول ما حد يخلّص مرحلة اسمه يظهر هنا.</p>';return;}
        var html='<ol style="list-style:none;padding:0;margin:0">';
        for(var k=0;k<rows.length;k++){
          html+='<li style="display:flex;justify-content:space-between;gap:10px;background:#122a5c;border-radius:12px;padding:11px 13px;margin:7px 0;font-size:14px">'+
            '<b>'+esc(String(rows[k].name||''))+'</b><span>'+esc(String(rows[k].score||0))+'</span></li>';
        }
        rk.innerHTML=html+'</ol>';
      };
      xhr.send(JSON.stringify({p_code:'',p_grade:null}));
    }catch(e){rk.innerHTML='<p>النت واقع شوية، جرّب تاني بعد شوية.</p>';}
  }

  /* حسابي */
  var form=$('acc-form'),nameIn=$('acc-name'),accOut=$('acc-out');
  if(form){
    var prof=null;
    try{prof=JSON.parse(localStorage.getItem('ms-play-profile.v1')||'null');}catch(e){prof=null;}
    function showProf(){
      if(accOut){accOut.innerHTML='اسمك: <b>'+esc(prof.name)+'</b> · كودك: <b>'+esc(prof.code)+'</b><br><span style="font-size:12.5px;color:#9fb4d8">اكتب الكود ده على أي موبايل تاني وتلاقي كوينزك.</span>';}
      if(form){form.style.display='none';}
    }
    if(prof&&prof.name){showProf();}
    form.onsubmit=function(){
      var name=(nameIn.value||'').replace(/^\s+|\s+$/g,'');
      if(!name){return false;}
      prof={name:name,code:'MS'+Math.random().toString(36).slice(2,7).toUpperCase()};
      try{localStorage.setItem('ms-play-profile.v1',JSON.stringify(prof));}catch(e){}
      showProf();
      return false;
    };
  }

  /* هات صحابك */
  var share=$('share-btn'),linkIn=$('share-link');
  if(linkIn){
    var base=location.href.replace(/[^\/]*$/,'')+'index.html';
    linkIn.value=base;
  }
  if(share){
    share.onclick=function(){
      var link=location.href.replace(/[^\/]*$/,'')+'index.html';
      if(navigator.share){try{navigator.share({title:'ألعاب مستر محمد صلاح',text:'تعالى العب معانا',url:link});}catch(e){}}
      else if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(link);share.innerHTML='اتنسخ ✅';}
      else if(linkIn){linkIn.select();}
      return false;
    };
  }


  /* الفرع: الولد بيمشي بالـ CSS، والصفحة بتفتح لوحدها بعد 0.8 ثانية.
     لو السكربت ما اشتغلش خالص، اللينك الحقيقي بيفتح على طول. */
  var stage=$('stage');
  if(stage){
    var hots=stage.getElementsByTagName('a');
    function go(ev){
      var a=ev.currentTarget||this;
      var href=a.getAttribute('href'),key=a.getAttribute('data-k');
      if(!href){return;}
      if(ev.preventDefault){ev.preventDefault();}
      try{
        /* مكان الفرع الحقيقي على الشاشة، مش نسبة مكتوبة في الستايل */
        var sr=stage.getBoundingClientRect(), ar=a.getBoundingClientRect();
        var cx=ar.left+ar.width/2-sr.left;
        var bw=sr.width*0.156;                       /* عرضه وهو مصغّر */
        var bh=bw*1.777;
        var feetY=Math.round(ar.top+ar.height-sr.top+sr.height*0.01);
        var side=(cx<=sr.width/2)?1:-1;
        var others=stage.querySelectorAll('a.hot');
        function clashAt(x,y){
          for(var q=0;q<others.length;q++){
            if(others[q]===a){continue;}
            var o=others[q].getBoundingClientRect();
            var ol=o.left-sr.left, orr=o.right-sr.left, ot=o.top-sr.top, ob=o.bottom-sr.top;
            if(x+bw/2>ol-6 && x-bw/2<orr+6 && y>ot-8 && y-bh<ob+8){return true;}
          }
          return false;
        }
        /* جنب الكارت الأول، وبعدين الناحية التانية، وبعدين تحته */
        var c1=cx+side*(ar.width/2+bw/2+4);
        var c2=cx-side*(ar.width/2+bw/2+4);
        if(c1+bw/2>sr.width-2||c1-bw/2<2){c1=null;}
        if(c2+bw/2>sr.width-2||c2-bw/2<2){c2=null;}
        var belowY=Math.min(Math.round(sr.height*0.94), Math.round(ar.top+ar.height-sr.top+bh+6));
        var feetX, fy;
        if(c1!==null&&!clashAt(c1,feetY)){feetX=c1; fy=feetY;}
        else if(c2!==null&&!clashAt(c2,feetY)){feetX=c2; fy=feetY;}
        else {feetX=cx; fy=belowY;}
        feetX=Math.max(bw/2+4, Math.min(sr.width-bw/2-4, Math.round(feetX)));
        feetY=fy;
        if(boy){
          var br=boy.getBoundingClientRect();
          var bcx=br.left+br.width/2-sr.left;
          st.flip=feetX<bcx; st.hop=true; paint();
          boy.style.left=feetX+'px'; boy.style.top=feetY+'px';
        }
        stage.setAttribute('data-go',key);
        var b=$('bubble');
        if(b){
          b.className='bubble show';
          b.style.transform='none';
          b.style.left='0px'; b.style.top='0px';
          var bwid=b.offsetWidth||120, bhgt=b.offsetHeight||26;
          var boxes=[];
          var an=stage.querySelectorAll('a.hot');
          for(var z=0;z<an.length;z++){
            var rr=an[z].getBoundingClientRect();
            boxes.push({l:rr.left-sr.left,t:rr.top-sr.top,r:rr.right-sr.left,b:rr.bottom-sr.top});
          }
          function free(l,t){
            if(l<2||t<2||l+bwid>sr.width-2||t+bhgt>sr.height-2){return false;}
            for(var y2=0;y2<boxes.length;y2++){
              var o2=boxes[y2];
              if(l<o2.r+2&&l+bwid>o2.l-2&&t<o2.b+2&&t+bhgt>o2.t-2){return false;}
            }
            return true;
          }
          var tries=[
            [feetX-bwid/2, feetY+8],
            [feetX-bwid-12, feetY-bh*0.6],
            [feetX+12, feetY-bh*0.6],
            [feetX-bwid/2, feetY-bh-bhgt-10]
          ];
          var placed=null;
          for(var t2=0;t2<tries.length;t2++){
            if(free(tries[t2][0],tries[t2][1])){placed=tries[t2];break;}
          }
          if(!placed){placed=tries[0];}
          b.style.left=Math.round(placed[0])+'px';
          b.style.top=Math.round(placed[1])+'px';
        }
        var delay=parseInt(document.body.getAttribute('data-nav-delay')||'800',10);
        setTimeout(function(){window.location.href=href;},delay);
        setTimeout(function(){if(window.location.href.indexOf(href)<0){window.location.href=href;}},delay+1500);
      }catch(err){window.location.href=href;}
    }
    for(var i=0;i<hots.length;i++){
      if(hots[i].className.indexOf('hot')>=0){hots[i].onclick=go;}
    }
  }

  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
})();
