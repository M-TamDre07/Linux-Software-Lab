'use strict';
const P=require('./_lib/developer-platform');
async function queue(config,status){
 const valid=['submitted','in_review','changes_requested','approved','rejected'];
 const filter=valid.includes(status)?'workflow_status=eq.'+encodeURIComponent(status):'workflow_status=in.(submitted,in_review,changes_requested)';
 const submissions=await P.supabase(config,'/rest/v1/lsl_app_submissions?select=*&'+filter+'&order=submitted_at.desc,created_at.desc&limit=100');
 if(!Array.isArray(submissions)||!submissions.length)return{submissions:[]};
 const ids=submissions.map(x=>x.id),developers=[...new Set(submissions.map(x=>x.developer_id))];
 const [profiles,releases]=await Promise.all([
  P.supabase(config,'/rest/v1/lsl_developer_profiles?select=id,display_name,organization_name,website_url,public_email,status&id=in.('+developers.join(',')+')'),
  P.supabase(config,'/rest/v1/lsl_submission_releases?select=*&submission_id=in.('+ids.join(',')+')&order=created_at.desc')
 ]);
 const releaseIds=Array.isArray(releases)?releases.map(x=>x.id):[];
 let files=[];
 if(releaseIds.length)files=await P.supabase(config,'/rest/v1/lsl_submission_artifacts?select=id,submission_id,release_id,artifact_kind,package_format,architecture,file_name,object_path,reported_size_bytes,reported_mime_type,verification_status,created_at&release_id=in.('+releaseIds.join(',')+')&order=created_at.desc');
 const fileMap=new Map();
 for(const f of Array.isArray(files)?files:[]){
  let signedUrl='';
  try{
   const path=f.object_path.split('/').map(encodeURIComponent).join('/');
   const signed=await P.supabase(config,'/storage/v1/object/sign/'+P.BUCKET+'/'+path,{method:'POST',body:{expiresIn:600}});
   const value=signed&&(signed.signedURL||signed.signedUrl);
   if(typeof value==='string')signedUrl=value.startsWith('http')?value:config.url+value;
  }catch(_){}
  if(!fileMap.has(f.release_id))fileMap.set(f.release_id,[]);
  fileMap.get(f.release_id).push({...f,signed_url:signedUrl});
 }
 const releaseMap=new Map();
 for(const r of Array.isArray(releases)?releases:[]){
  if(!releaseMap.has(r.submission_id))releaseMap.set(r.submission_id,[]);
  releaseMap.get(r.submission_id).push({...r,artifacts:fileMap.get(r.id)||[]});
 }
 const profileMap=new Map((Array.isArray(profiles)?profiles:[]).map(x=>[x.id,x]));
 return{submissions:submissions.map(x=>({...x,developer:profileMap.get(x.developer_id)||null,releases:releaseMap.get(x.id)||[]}))};
}
module.exports=async function handler(req,res){
 if(!P.cors(req,res))return P.json(res,403,{error:'ORIGIN_NOT_ALLOWED'});
 if(req.method==='OPTIONS')return res.status(204).end();
 if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST, OPTIONS');return P.json(res,405,{error:'METHOD_NOT_ALLOWED'});}
 const config=P.getConfig();if(!config)return P.json(res,503,{error:'ADMIN_API_NOT_CONFIGURED'});
 try{
  const who=await P.requireAdmin(req,config);
  if(req.method==='GET'){
   const url=new URL(req.url,'https://linux-software-lab.vercel.app');
   return P.json(res,200,await queue(config,url.searchParams.get('status')||''));
  }
  const b=P.bodyOf(req,12000);
  if(b.action!=='review'){const e=new Error('UNKNOWN_ACTION');e.statusCode=400;throw e;}
  const id=String(b.submissionId||''),decision=String(b.decision||''),note=String(b.note||'').trim().slice(0,4000);
  if(!P.UUID.test(id)||!['in_review','changes_requested','approved','rejected'].includes(decision)||(['changes_requested','rejected'].includes(decision)&&note.length<8)){const e=new Error('REVIEW_FIELDS_INVALID');e.statusCode=400;throw e;}
  const rows=await P.supabase(config,'/rest/v1/lsl_app_submissions?select=id,developer_id,workflow_status&id=eq.'+encodeURIComponent(id)+'&limit=1');
  const current=Array.isArray(rows)?rows[0]:null;
  if(!current||!['submitted','in_review','changes_requested'].includes(current.workflow_status)){const e=new Error('SUBMISSION_NOT_REVIEWABLE');e.statusCode=409;throw e;}
  const [releases,files]=await Promise.all([
   P.supabase(config,'/rest/v1/lsl_submission_releases?select=id&submission_id=eq.'+encodeURIComponent(id)+'&developer_id=eq.'+encodeURIComponent(current.developer_id)),
   P.supabase(config,'/rest/v1/lsl_submission_artifacts?select=id,verification_status&submission_id=eq.'+encodeURIComponent(id)+'&developer_id=eq.'+encodeURIComponent(current.developer_id))
  ]);
  if(decision==='approved'&&(!Array.isArray(releases)||!releases.length||!Array.isArray(files)||!files.length||files.some(x=>x.verification_status!=='quarantined'))){const e=new Error('SUBMISSION_EVIDENCE_INCOMPLETE');e.statusCode=409;throw e;}
  const now=new Date().toISOString();
  const updated=await P.supabase(config,'/rest/v1/lsl_app_submissions?id=eq.'+encodeURIComponent(id)+'&workflow_status=eq.'+encodeURIComponent(current.workflow_status),{method:'PATCH',headers:{Prefer:'return=representation'},body:{workflow_status:decision,reviewed_at:now,reviewed_by:who.userId,review_note:note,updated_at:now}});
  if(!Array.isArray(updated)||updated.length!==1){const e=new Error('REVIEW_CONFLICT');e.statusCode=409;throw e;}
  await P.supabase(config,'/rest/v1/lsl_submission_releases?submission_id=eq.'+encodeURIComponent(id)+'&developer_id=eq.'+encodeURIComponent(current.developer_id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:{workflow_status:decision,updated_at:now}});
  if(decision==='approved')await P.supabase(config,'/rest/v1/lsl_developer_profiles?id=eq.'+encodeURIComponent(current.developer_id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:{status:'active',updated_at:now}});
  await P.supabase(config,'/rest/v1/lsl_submission_review_events',{method:'POST',headers:{Prefer:'return=minimal'},body:[{submission_id:id,actor_id:who.userId,event_type:decision==='in_review'?'review_started':decision,from_status:current.workflow_status,to_status:decision,note}]});
  return P.json(res,200,{reviewed:true,status:decision,publication:decision==='approved'?'awaiting_catalog_pull_request_and_ci':'not_published'});
 }catch(error){return P.fail(res,error,'ADMIN_SUBMISSIONS');}
};
