'use strict';
const {verifyTurnstile}=require('./turnstile');
const BUCKET='lsl-submission-quarantine';
const MAX_FILE_BYTES=50*1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function getConfig(){
 const url=String(process.env.SUPABASE_URL||'').replace(/\/+$/,'');
 const service=String(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY||'');
 const publishable=String(process.env.SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY||'');
 return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)&&service&&publishable?{url,service,publishable}:null;
}
function json(res,status,data){
 res.setHeader('Cache-Control','no-store, max-age=0');res.setHeader('Pragma','no-cache');
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 return res.status(status).json(data);
}
function cors(req,res){
 const origin=String(req.headers.origin||''),allowed=new Set(['https://linux-software-lab.vercel.app']);
 [process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).forEach(x=>allowed.add('https://'+String(x).replace(/^https?:\/\//,'').replace(/\/+$/,'')));
 if(origin&&!allowed.has(origin))return false;
 if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');}
 return true;
}
async function fetchJSON(url,options,label){
 let response;
 try{response=await fetch(url,{...options,cache:'no-store',signal:AbortSignal.timeout(10000)});}
 catch(_){const e=new Error(label+'_NETWORK');e.statusCode=503;throw e;}
 let data=null;
 try{const raw=await response.text();data=raw?JSON.parse(raw):null;}catch(_){const e=new Error(label+'_INVALID_RESPONSE');e.statusCode=502;throw e;}
 if(!response.ok){const e=new Error(label+'_HTTP_'+response.status);e.statusCode=response.status>=500?503:response.status;throw e;}
 return data;
}
async function supabase(config,path,options){
 const headers=new Headers(options&&options.headers||{});
 headers.set('apikey',config.service);headers.set('Authorization','Bearer '+config.service);headers.set('Accept','application/json');
 if(options&&options.body!==undefined)headers.set('Content-Type','application/json');
 return fetchJSON(config.url+path,{method:options&&options.method||'GET',headers,body:options&&options.body!==undefined?JSON.stringify(options.body):undefined},'SUPABASE');
}
function jwt(token){
 try{const p=String(token||'').split('.');return p.length===3?JSON.parse(Buffer.from(p[1],'base64url').toString('utf8')):null;}catch(_){return null;}
}
async function identity(req,config){
 const auth=String(req.headers.authorization||'');
 if(!auth.startsWith('Bearer ')){const e=new Error('AUTH_REQUIRED');e.statusCode=401;throw e;}
 const token=auth.slice(7).trim();
 if(!token||token.length>8192){const e=new Error('AUTH_REQUIRED');e.statusCode=401;throw e;}
 let user;
 try{user=await fetchJSON(config.url+'/auth/v1/user',{method:'GET',headers:{apikey:config.publishable,Authorization:'Bearer '+token,Accept:'application/json'}},'AUTH');}
 catch(_){const e=new Error('AUTH_REQUIRED');e.statusCode=401;throw e;}
 const claims=jwt(token),now=Math.floor(Date.now()/1000);
 const audience=claims&&(claims.aud==='authenticated'||(Array.isArray(claims.aud)&&claims.aud.includes('authenticated')));
 if(!claims||!user||!UUID.test(String(user.id||''))||claims.sub!==user.id||claims.role!=='authenticated'||claims.is_anonymous===true||
    !UUID.test(String(claims.session_id||''))||!Number.isFinite(claims.exp)||claims.exp<=now||!audience){
  const e=new Error('AUTH_REQUIRED');e.statusCode=401;throw e;
 }
 return {userId:user.id,sessionId:claims.session_id,email:user.email||'',emailConfirmed:Boolean(user.email_confirmed_at||user.confirmed_at)};
}
async function requireAdmin(req,config){
 const who=await identity(req,config);
 const admins=await supabase(config,'/rest/v1/lsl_admin_users?select=user_id&user_id=eq.'+encodeURIComponent(who.userId)+'&active=eq.true&limit=1');
 if(!Array.isArray(admins)||admins.length!==1){const e=new Error('ADMIN_REQUIRED');e.statusCode=403;throw e;}
 const otp=await supabase(config,'/rest/v1/lsl_admin_otp_verified_sessions?select=expires_at&user_id=eq.'+encodeURIComponent(who.userId)+'&auth_session_id=eq.'+encodeURIComponent(who.sessionId)+'&expires_at=gt.'+encodeURIComponent(new Date().toISOString())+'&limit=1');
 if(!Array.isArray(otp)||otp.length!==1){const e=new Error('TELEGRAM_OTP_REQUIRED');e.statusCode=403;throw e;}
 return who;
}
function bodyOf(req,max){
 if(Number(req.headers['content-length']||0)>max){const e=new Error('REQUEST_TOO_LARGE');e.statusCode=413;throw e;}
 let b=req.body;if(typeof b==='string'){try{b=JSON.parse(b);}catch(_){b=null;}}
 if(!b||typeof b!=='object'||Array.isArray(b)){const e=new Error('INVALID_REQUEST');e.statusCode=400;throw e;}return b;
}
function clean(v,max){return String(v||'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').trim().slice(0,max);}
function https(v,required){const raw=String(v||'').trim();if(!raw)return !required;try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname.includes('.')&&!u.username&&!u.password&&!u.hash;}catch(_){return false;}}
function fail(res,error,label){const status=Number.isInteger(error&&error.statusCode)?error.statusCode:400;const msg=String(error&&error.message||'');return json(res,status,{error:/^[A-Z0-9_]+$/.test(msg)?msg:label+'_FAILED'});}
module.exports={BUCKET,MAX_FILE_BYTES,UUID,getConfig,json,cors,supabase,identity,requireAdmin,bodyOf,clean,https,fail,verifyTurnstile};
