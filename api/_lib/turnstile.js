'use strict';
const TURNSTILE_SITE_KEY='0x4AAAAAAHJoic2ZIQ3XwtuQ';
const ALLOWED_HOSTNAMES=new Set(['tamaandrea.vercel.app','linux-software-lab.vercel.app']);
function fail(message,statusCode,code){const error=new Error(message);error.statusCode=statusCode;error.code=code;return error;}
async function verifyTurnstile(token,req,expectedAction){
 const secret=String(process.env.TURNSTILE_SECRET_KEY||'');
 const responseToken=String(token||'').trim();
 if(!secret)throw fail('Verifikasi Cloudflare belum dikonfigurasi pada server.',503,'TURNSTILE_NOT_CONFIGURED');
 if(!responseToken||responseToken.length>2048)throw fail('Selesaikan verifikasi Cloudflare terlebih dahulu.',400,'TURNSTILE_TOKEN_REQUIRED');
 const body=new URLSearchParams({secret,response:responseToken});
 let response;
 try{response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:body.toString(),cache:'no-store',signal:AbortSignal.timeout(8000)});}
 catch(_){throw fail('Layanan verifikasi Cloudflare tidak dapat dihubungi. Coba lagi.',503,'TURNSTILE_UNAVAILABLE');}
 let result;
 try{result=await response.json();}catch(_){throw fail('Respons verifikasi Cloudflare tidak valid.',503,'TURNSTILE_INVALID_RESPONSE');}
 if(!response.ok||!result||result.success!==true)throw fail('Verifikasi Cloudflare gagal atau kedaluwarsa. Ulangi verifikasi.',403,'TURNSTILE_REJECTED');
 const hostname=String(result.hostname||'').toLowerCase();
 if(!ALLOWED_HOSTNAMES.has(hostname))throw fail('Domain verifikasi tidak cocok.',403,'TURNSTILE_HOST_MISMATCH');
 if(String(result.action||'')!==expectedAction)throw fail('Konteks verifikasi tidak cocok.',403,'TURNSTILE_ACTION_MISMATCH');
 return {hostname,action:expectedAction};
}
module.exports={TURNSTILE_SITE_KEY,verifyTurnstile};
