'use strict';
const P=require('./_lib/developer-platform');
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION=/^[A-Za-z0-9][A-Za-z0-9.+_-]{0,63}$/;
const TYPES=new Set(['desktop','web','cli','library','extension']);
const CHANNELS=new Set(['alpha','beta','stable']);
const PLATFORMS=new Set(['Debian','Ubuntu','Linux Mint','Fedora','Arch Linux','openSUSE','Flatpak','AppImage','Other Linux']);
function slug(v){return P.clean(v,100).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64);}
function fileName(v){return P.clean(v,180).split(/[\\/]/).pop().replace(/[^A-Za-z0-9._+-]/g,'_');}
function format(v){const n=String(v||'').toLowerCase();if(n.endsWith('.deb'))return'deb';if(n.endsWith('.rpm'))return'rpm';if(n.endsWith('.appimage'))return'appimage';if(n.endsWith('.flatpak'))return'flatpak';if(n.endsWith('.whl'))return'wheel';if(/\.(zip|tar\.gz|tar\.xz|tar\.zst)$/.test(n))return'source';if(/\.(png|jpg|jpeg|webp)$/.test(n))return'image';if(n.endsWith('.pdf'))return'pdf';return'';}
async function own(config,user,id){
 if(!P.UUID.test(String(id||''))){const e=new Error('INVALID_SUBMISSION_ID');e.statusCode=400;throw e;}
 const rows=await P.supabase(config,'/rest/v1/lsl_app_submissions?select=id,developer_id,workflow_status&id=eq.'+encodeURIComponent(id)+'&limit=1');
 const row=Array.isArray(rows)?rows.find(x=>x.developer_id===user):null;
 if(!row){const e=new Error('SUBMISSION_NOT_FOUND');e.statusCode=404;throw e;}return row;
}
async function profileStatus(config,user){
 const rows=await P.supabase(config,'/rest/v1/lsl_developer_profiles?select=id,status&id=eq.'+encodeURIComponent(user)+'&limit=1');
 if(!Array.isArray(rows)||!rows[0]){const e=new Error('DEVELOPER_PROFILE_REQUIRED');e.statusCode=409;throw e;}
 if(rows[0].status==='suspended'){const e=new Error('DEVELOPER_ACCOUNT_SUSPENDED');e.statusCode=403;throw e;}return rows[0];
}
async function saveProfile(config,who,b){
 const display=P.clean(b.displayName,80),website=P.clean(b.websiteUrl,500),email=P.clean(b.publicEmail,254).toLowerCase();
 if(display.length<2||!P.https(website,false)||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||b.termsAccepted!==true){const e=new Error('PROFILE_FIELDS_INVALID');e.statusCode=400;throw e;}
 const rows=await P.supabase(config,'/rest/v1/lsl_developer_profiles?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:[{id:who.userId,display_name:display,organization_name:P.clean(b.organizationName,120),website_url:website,public_email:email,bio:P.clean(b.bio,1200),updated_at:new Date().toISOString()}]});
 return Array.isArray(rows)?rows[0]:null;
}
async function mine(config,user){
 const [profiles,items]=await Promise.all([
  P.supabase(config,'/rest/v1/lsl_developer_profiles?select=id,display_name,organization_name,website_url,public_email,bio,status,created_at,updated_at&id=eq.'+encodeURIComponent(user)+'&limit=1'),
  P.supabase(config,'/rest/v1/lsl_app_submissions?select=id,slug,name,tagline,summary,category,app_type,license_identifier,source_url,homepage_url,platforms,workflow_status,submitted_at,review_note,created_at,updated_at&developer_id=eq.'+encodeURIComponent(user)+'&order=created_at.desc&limit=50')
 ]);
 const rows=Array.isArray(items)?items:[],ids=rows.map(x=>x.id);let releases=[],files=[];
 if(ids.length){
  releases=await P.supabase(config,'/rest/v1/lsl_submission_releases?select=id,submission_id,version,release_channel,release_notes,workflow_status,submitted_at,created_at&submission_id=in.('+ids.join(',')+')&order=created_at.desc');
  const releaseIds=(Array.isArray(releases)?releases:[]).map(x=>x.id);
  if(releaseIds.length)files=await P.supabase(config,'/rest/v1/lsl_submission_artifacts?select=id,submission_id,release_id,artifact_kind,package_format,architecture,file_name,reported_size_bytes,verification_status,created_at&release_id=in.('+releaseIds.join(',')+')&order=created_at.desc');
 }
 const releaseMap=new Map((Array.isArray(releases)?releases:[]).map(x=>[x.id,{...x,artifacts:[]}]));
 (Array.isArray(files)?files:[]).forEach(file=>{const r=releaseMap.get(file.release_id);if(r)r.artifacts.push(file);});
 const grouped=new Map();releaseMap.forEach(r=>{if(!grouped.has(r.submission_id))grouped.set(r.submission_id,[]);grouped.get(r.submission_id).push(r);});
 return {profile:Array.isArray(profiles)?profiles[0]||null:null,submissions:rows.map(x=>({...x,releases:grouped.get(x.id)||[]}))};
}
async function createSubmission(config,who,b){
 await profileStatus(config,who.userId);
 const name=P.clean(b.name,100),appSlug=slug(b.slug||name),tagline=P.clean(b.tagline,220),summary=P.clean(b.summary,320),description=P.clean(b.description,10000),category=P.clean(b.category,60),type=String(b.appType||''),license=P.clean(b.licenseIdentifier,64),source=P.clean(b.sourceUrl,500),homepage=P.clean(b.homepageUrl,500);
 const platforms=Array.isArray(b.platforms)?[...new Set(b.platforms.map(x=>P.clean(x,40)).filter(x=>PLATFORMS.has(x)))]:[];
 if(!SLUG.test(appSlug)||name.length<2||tagline.length<8||summary.length<20||description.length<40||category.length<2||!TYPES.has(type)||license.length<2||!P.https(source,true)||!P.https(homepage,false)||!platforms.length){const e=new Error('SUBMISSION_FIELDS_INVALID');e.statusCode=400;throw e;}
 const rows=await P.supabase(config,'/rest/v1/lsl_app_submissions',{method:'POST',headers:{Prefer:'return=representation'},body:[{developer_id:who.userId,slug:appSlug,name,tagline,summary,description,category,app_type:type,license_identifier:license,source_url:source,homepage_url:homepage,platforms}]});
 if(!Array.isArray(rows)||!rows[0]){const e=new Error('SUBMISSION_CREATE_FAILED');e.statusCode=409;throw e;}
 await P.supabase(config,'/rest/v1/lsl_submission_review_events',{method:'POST',headers:{Prefer:'return=minimal'},body:[{submission_id:rows[0].id,actor_id:who.userId,event_type:'draft_created',from_status:'',to_status:'draft'}]});
 return rows[0];
}
async function createRelease(config,who,b){
 await profileStatus(config,who.userId);
 const sub=await own(config,who.userId,b.submissionId);
 if(!['draft','changes_requested'].includes(sub.workflow_status)){const e=new Error('SUBMISSION_NOT_EDITABLE');e.statusCode=409;throw e;}
 const version=P.clean(b.version,64),channel=String(b.channel||'alpha'),revision=P.clean(b.sourceRevision,64).toLowerCase();
 if(!VERSION.test(version)||!CHANNELS.has(channel)||(revision&&!/^[a-f0-9]{7,64}$/.test(revision))){const e=new Error('RELEASE_FIELDS_INVALID');e.statusCode=400;throw e;}
 const rows=await P.supabase(config,'/rest/v1/lsl_submission_releases',{method:'POST',headers:{Prefer:'return=representation'},body:[{submission_id:sub.id,developer_id:who.userId,version,release_channel:channel,release_notes:P.clean(b.releaseNotes,8000),source_revision:revision}]});
 if(!Array.isArray(rows)||!rows[0]){const e=new Error('RELEASE_CREATE_FAILED');e.statusCode=409;throw e;}
 await P.supabase(config,'/rest/v1/lsl_submission_review_events',{method:'POST',headers:{Prefer:'return=minimal'},body:[{submission_id:sub.id,release_id:rows[0].id,actor_id:who.userId,event_type:'release_created',from_status:'',to_status:'draft'}]});
 return rows[0];
}
async function attach(config,who,b){
 await profileStatus(config,who.userId);
 const sub=await own(config,who.userId,b.submissionId);
 if(!['draft','changes_requested'].includes(sub.workflow_status)){const e=new Error('SUBMISSION_NOT_EDITABLE');e.statusCode=409;throw e;}
 const release=String(b.releaseId||''),name=fileName(b.fileName),fmt=format(name),kind=String(b.artifactKind||'package'),arch=String(b.architecture||'all');
 if(!P.UUID.test(release)||!name||!fmt||!['all','x86_64','aarch64','armv7l','i686','noarch'].includes(arch)||!['package','source_archive','icon','screenshot','documentation'].includes(kind)){const e=new Error('ARTIFACT_FIELDS_INVALID');e.statusCode=400;throw e;}
 if((kind==='package'&&!['deb','rpm','appimage','flatpak'].includes(fmt))||(kind==='source_archive'&&!['source','wheel'].includes(fmt))||(['icon','screenshot'].includes(kind)&&fmt!=='image')||(kind==='documentation'&&!['image','pdf'].includes(fmt))){const e=new Error('ARTIFACT_KIND_FORMAT_MISMATCH');e.statusCode=400;throw e;}
 const rel=await P.supabase(config,'/rest/v1/lsl_submission_releases?select=id,workflow_status&id=eq.'+encodeURIComponent(release)+'&submission_id=eq.'+encodeURIComponent(sub.id)+'&developer_id=eq.'+encodeURIComponent(who.userId)+'&limit=1');
 if(!Array.isArray(rel)||!rel[0]||!['draft','changes_requested'].includes(rel[0].workflow_status)){const e=new Error('RELEASE_NOT_EDITABLE');e.statusCode=409;throw e;}
 const folder=who.userId+'/'+sub.id+'/'+release+'/',objectPath=folder+name;
 if(String(b.objectPath||'')!==objectPath||objectPath.includes('..')){const e=new Error('OBJECT_PATH_INVALID');e.statusCode=400;throw e;}
 const files=await P.supabase(config,'/storage/v1/object/list/'+P.BUCKET,{method:'POST',body:{prefix:folder,limit:100,offset:0,sortBy:{column:'name',order:'asc'}}});
 const object=Array.isArray(files)?files.find(x=>x&&x.name===name):null;
 if(!object){const e=new Error('QUARANTINE_OBJECT_NOT_FOUND');e.statusCode=409;throw e;}
 const size=Number(object.metadata&&object.metadata.size||object.size||0),owner=String(object.owner||object.owner_id||'');
 if(!Number.isSafeInteger(size)||size<1||size>P.MAX_FILE_BYTES||(owner&&owner!==who.userId)){const e=new Error('QUARANTINE_OBJECT_INVALID');e.statusCode=409;throw e;}
 const mime=String(object.metadata&&(object.metadata.mimetype||object.metadata.contentType)||b.mimeType||'application/octet-stream').slice(0,120);
 const rows=await P.supabase(config,'/rest/v1/lsl_submission_artifacts',{method:'POST',headers:{Prefer:'return=representation'},body:[{submission_id:sub.id,release_id:release,developer_id:who.userId,artifact_kind:kind,package_format:fmt,architecture:arch,file_name:name,object_path:objectPath,reported_mime_type:mime,reported_size_bytes:size,verification_status:'quarantined'}]});
 if(!Array.isArray(rows)||!rows[0]){const e=new Error('ARTIFACT_REGISTER_FAILED');e.statusCode=409;throw e;}
 await P.supabase(config,'/rest/v1/lsl_submission_review_events',{method:'POST',headers:{Prefer:'return=minimal'},body:[{submission_id:sub.id,release_id:release,actor_id:who.userId,event_type:'artifact_attached',from_status:'',to_status:'quarantined',note:'Private file: '+name}]});
 return rows[0];
}
async function submit(config,who,b,req){
 await profileStatus(config,who.userId);
 await P.verifyTurnstile(b.turnstileToken,req,'developer_submit');
 const sub=await own(config,who.userId,b.submissionId);
 if(!['draft','changes_requested'].includes(sub.workflow_status)){const e=new Error('SUBMISSION_NOT_SUBMITTABLE');e.statusCode=409;throw e;}
 const recent=await P.supabase(config,'/rest/v1/lsl_submission_review_events?select=id&actor_id=eq.'+encodeURIComponent(who.userId)+'&event_type=eq.submitted&created_at=gte.'+encodeURIComponent(new Date(Date.now()-3600000).toISOString())+'&limit=8');
 if(Array.isArray(recent)&&recent.length>=8){const e=new Error('SUBMISSION_RATE_LIMIT');e.statusCode=429;throw e;}
 const releases=await P.supabase(config,'/rest/v1/lsl_submission_releases?select=id,workflow_status&submission_id=eq.'+encodeURIComponent(sub.id)+'&developer_id=eq.'+encodeURIComponent(who.userId));
 const files=await P.supabase(config,'/rest/v1/lsl_submission_artifacts?select=id,release_id,artifact_kind,verification_status&submission_id=eq.'+encodeURIComponent(sub.id)+'&developer_id=eq.'+encodeURIComponent(who.userId));
 if(!Array.isArray(releases)||!releases.length||releases.some(x=>!['draft','changes_requested'].includes(x.workflow_status))||!releases.every(r=>Array.isArray(files)&&files.some(f=>f.release_id===r.id&&['package','source_archive'].includes(f.artifact_kind)&&f.verification_status==='quarantined'))){const e=new Error('RELEASE_ARTIFACT_REQUIRED');e.statusCode=409;throw e;}
 const now=new Date().toISOString();
 await P.supabase(config,'/rest/v1/lsl_app_submissions?id=eq.'+encodeURIComponent(sub.id)+'&developer_id=eq.'+encodeURIComponent(who.userId),{method:'PATCH',headers:{Prefer:'return=minimal'},body:{workflow_status:'submitted',submitted_at:now,updated_at:now}});
 await P.supabase(config,'/rest/v1/lsl_submission_releases?submission_id=eq.'+encodeURIComponent(sub.id)+'&developer_id=eq.'+encodeURIComponent(who.userId),{method:'PATCH',headers:{Prefer:'return=minimal'},body:{workflow_status:'submitted',submitted_at:now,updated_at:now}});
 await P.supabase(config,'/rest/v1/lsl_submission_review_events',{method:'POST',headers:{Prefer:'return=minimal'},body:[{submission_id:sub.id,actor_id:who.userId,event_type:'submitted',from_status:sub.workflow_status,to_status:'submitted',note:'Submitted for moderation. No public release is created.'}]});
 return {submitted:true,submissionId:sub.id};
}
module.exports=async function handler(req,res){
 if(!P.cors(req,res))return P.json(res,403,{error:'ORIGIN_NOT_ALLOWED'});
 if(req.method==='OPTIONS')return res.status(204).end();
 if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST, OPTIONS');return P.json(res,405,{error:'METHOD_NOT_ALLOWED'});}
 const config=P.getConfig();if(!config)return P.json(res,503,{error:'DEVELOPER_API_NOT_CONFIGURED'});
 try{
  const who=await P.identity(req,config);
  if(!who.emailConfirmed){const e=new Error('EMAIL_CONFIRMATION_REQUIRED');e.statusCode=403;throw e;}
  if(req.method==='GET'){
   const url=new URL(req.url,'https://linux-software-lab.vercel.app');
   if(url.searchParams.get('action')!=='mine'){const e=new Error('UNKNOWN_ACTION');e.statusCode=400;throw e;}
   return P.json(res,200,await mine(config,who.userId));
  }
  const b=P.bodyOf(req,24000),action=String(b.action||'');
  if(action==='profile')return P.json(res,200,{profile:await saveProfile(config,who,b)});
  if(action==='create-submission')return P.json(res,201,{submission:await createSubmission(config,who,b)});
  if(action==='create-release')return P.json(res,201,{release:await createRelease(config,who,b)});
  if(action==='attach-artifact')return P.json(res,201,{artifact:await attach(config,who,b)});
  if(action==='submit')return P.json(res,200,await submit(config,who,b,req));
  if(action==='withdraw'){
   const sub=await own(config,who.userId,b.submissionId);
   if(!['submitted','in_review','changes_requested'].includes(sub.workflow_status)){const e=new Error('SUBMISSION_NOT_WITHDRAWABLE');e.statusCode=409;throw e;}
   const now=new Date().toISOString();
   await P.supabase(config,'/rest/v1/lsl_app_submissions?id=eq.'+encodeURIComponent(sub.id)+'&developer_id=eq.'+encodeURIComponent(who.userId),{method:'PATCH',headers:{Prefer:'return=minimal'},body:{workflow_status:'withdrawn',updated_at:now}});
   await P.supabase(config,'/rest/v1/lsl_submission_review_events',{method:'POST',headers:{Prefer:'return=minimal'},body:[{submission_id:sub.id,actor_id:who.userId,event_type:'withdrawn',from_status:sub.workflow_status,to_status:'withdrawn'}]});
   return P.json(res,200,{withdrawn:true});
  }
  const e=new Error('UNKNOWN_ACTION');e.statusCode=400;throw e;
 }catch(error){return P.fail(res,error,'DEVELOPER_SUBMISSIONS');}
};
