const E=(k)=>Deno.env.get(k)||'';
const VERIFY=E('WA_VERIFY_TOKEN'),APP_SECRET=E('WA_APP_SECRET'),SB_URL=E('SUPABASE_URL'),SB_KEY=E('SUPABASE_SERVICE_ROLE_KEY');
const WA_TOKEN=E('WHATSAPP_TOKEN')||E('META_WHATSAPP_TOKEN')||E('WHATSAPP_ACCESS_TOKEN');
const PHONE_ID=E('WHATSAPP_PHONE_ID')||'1471702282700682';
const OWNER=E('OWNER_WHATSAPP');
const BRIDGE=E('WA_CALL_BRIDGE_URL'),BRIDGE_KEY=E('WA_CALL_BRIDGE_KEY');
const GRAPH='https://graph.facebook.com/v25.0';
const json=(b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{'content-type':'application/json'}});
const digits=(v)=>String(v||'').replace(/\D/g,'');
const isOwner=(v)=>{const a=digits(v),b=digits(OWNER);return !!a&&!!b&&a.slice(-10)===b.slice(-10);};
async function hmac(secret,raw){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const s=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(raw));return [...new Uint8Array(s)].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function logCall(row){let keys=[];try{keys=Object.values(JSON.parse(E('SUPABASE_SECRET_KEYS')||'{}'));}catch{} const key=keys[0]||SB_KEY;try{const r=await fetch(SB_URL+'/rest/v1/wa_call_logs',{method:'POST',headers:{apikey:key,...(key.startsWith('eyJ')?{authorization:'Bearer '+key}:{}),'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify(row)});if(!r.ok)console.error('wa_call_logs status',r.status);return r.ok;}catch(e){console.error('wa_call_logs',String(e));return false;}}
async function graph(path,body){if(!WA_TOKEN)return{ok:false,error:'wa_token_missing'};try{const r=await fetch(GRAPH+path,{method:'POST',headers:{authorization:'Bearer '+WA_TOKEN,'content-type':'application/json'},body:JSON.stringify(body)});const t=await r.text();let d=null;try{d=JSON.parse(t);}catch{}return{ok:r.ok,status:r.status,data:d};}catch(e){return{ok:false,error:String(e)};}}
const callAction=(id,action,session)=>graph('/'+PHONE_ID+'/calls',{messaging_product:'whatsapp',call_id:id,action,...(session?{session}:{})});
const sendText=(to,body)=>graph('/'+PHONE_ID+'/messages',{messaging_product:'whatsapp',recipient_type:'individual',to,type:'text',text:{body}});
async function handleCall(c,meta,wabaId){
 const from=c.from||'',owner=isOwner(from);let action='logged',detail={};
 if(c.event==='connect'){
  if(!owner){const r=await callAction(c.id,'reject');action='rejected_non_owner';detail={reject_ok:r.ok,reject_status:r.status||null};}
  else if(BRIDGE&&c.session&&c.session.sdp){
   try{const br=await fetch(BRIDGE,{method:'POST',headers:{'content-type':'application/json',...(BRIDGE_KEY?{authorization:'Bearer '+BRIDGE_KEY}:{})},body:JSON.stringify({call_id:c.id,from,sdp_offer:c.session.sdp,language:'ar-EG',persona:'Omair, personal agent of Mr Mohamed Salah, speaks Egyptian Arabic'})});
   const bd=await br.json().catch(()=>({}));const ans=bd.sdp_answer||bd.sdp;
   if(br.ok&&ans){const sess={sdp_type:'answer',sdp:ans};const pre=await callAction(c.id,'pre_accept',sess);const acc=await callAction(c.id,'accept',sess);action=acc.ok?'bridge_accepted':'bridge_accept_failed';detail={pre_accept_ok:pre.ok,accept_ok:acc.ok,accept_status:acc.status||null};}
   else throw new Error('bridge_no_sdp_answer');
   }catch(e){const r=await callAction(c.id,'reject');const m=await sendText(from,'يا مستر محمد، أنا عمير. حاولت أرد على مكالمتك، بس جسر الصوت لسه بيجهز. ابعتلي هنا وأنا معاك على طول.');action='owner_bridge_failed_fallback';detail={error:String(e),reject_ok:r.ok,message_ok:m.ok};}
  } else {const r=await callAction(c.id,'reject');const m=await sendText(from,'يا مستر محمد، أنا عمير. مكالمة واتساب الصوتية لسه بتتجهز عندي، فمش هقدر أرد صوت دلوقتي. ابعتلي هنا وأنا معاك على طول.');action='owner_fallback_no_bridge';detail={reject_ok:r.ok,reject_status:r.status||null,message_ok:m.ok,message_status:m.status||null};}
 } else if(c.event==='terminate'){action='logged_terminate';}
 const row={call_id:c.id||null,event:c.event||null,direction:c.direction||null,from_wa_id:from||null,to_wa_id:c.to||null,phone_number_id:(meta&&meta.phone_number_id)||PHONE_ID,waba_id:wabaId||null,is_owner:owner,action_taken:action,status:c.status||null,duration_seconds:typeof c.duration==='number'?c.duration:null,detail,raw:{...c,session:c.session?{sdp_type:c.session.sdp_type||null,sdp:'[omitted]'}:undefined}};
 await logCall(row);
 return{call_id:c.id||null,event:c.event||null,is_owner:owner,action_taken:action};
}
Deno.serve(async(req)=>{
 const url=new URL(req.url);
 if(req.method==='GET'){const mode=url.searchParams.get('hub.mode'),token=url.searchParams.get('hub.verify_token'),ch=url.searchParams.get('hub.challenge')||'';if(mode==='subscribe'&&VERIFY&&token===VERIFY)return new Response(ch,{status:200,headers:{'content-type':'text/plain'}});return json({ok:true,service:'wa-call',bridge_configured:!!BRIDGE,owner_configured:!!OWNER});}
 if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 const raw=await req.text();
 const apiKey=req.headers.get('apikey')||'';let secretKeys=[];try{secretKeys=Object.values(JSON.parse(E('SUPABASE_SECRET_KEYS')||'{}'));}catch{} const internal=(!!VERIFY&&req.headers.get('x-wa-internal')===VERIFY)||(!!SB_KEY&&(req.headers.get('authorization')==='Bearer '+SB_KEY||apiKey===SB_KEY))||secretKeys.includes(apiKey);
 let metaOk=false;if(APP_SECRET){const h=req.headers.get('x-hub-signature-256')||'';metaOk=h==='sha256='+(await hmac(APP_SECRET,raw));}
 if(!internal&&!metaOk)return json({error:'unauthorized'},401);
 let payload;try{payload=JSON.parse(raw);}catch{return json({error:'bad_json'},400);}
 const results=[];
 if(Array.isArray(payload.calls)){for(const c of payload.calls)results.push(await handleCall(c,payload.metadata||{},payload.waba_id||null));}
 for(const entry of payload.entry||[])for(const ch of entry.changes||[]){if(ch.field!=='calls')continue;const v=ch.value||{};for(const c of v.calls||[])results.push(await handleCall(c,v.metadata||{},entry.id||null));}
 return json({ok:true,handled:results.length,results});
});

