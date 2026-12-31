(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const status = $('#developerStatus');
  const authPanel = $('#developerAuthPanel');
  const workspace = $('#developerWorkspace');
  const authForm = $('#developerAuthForm');
  let client = null, session = null, mode = 'signin', turnstileWidget = null, turnstileToken = '';
  const siteKey = '0x4AAAAAAHJoic2ZIQ3XwtuQ';
  const report = (text, kind) => { status.textContent = text; status.dataset.kind = kind || 'info'; };
  const escapeHTML = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = async (payload, method) => {
    if (!session?.access_token) throw new Error('Silakan masuk kembali.');
    const verb = method || 'POST';
    const response = await fetch('/api/developer-submissions' + (verb === 'GET' ? '?action=mine' : ''), {
      method: verb,
      headers: { Authorization:'Bearer '+session.access_token, Accept:'application/json', ...(verb === 'POST'?{'Content-Type':'application/json'}:{}) },
      body: verb === 'POST' ? JSON.stringify(payload || {}) : undefined,
      cache:'no-store', credentials:'omit', redirect:'error'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'REQUEST_FAILED');
    return data;
  };
  const safeName = value => String(value||'').split(/[\\/]/).pop().replace(/[^A-Za-z0-9._+-]/g,'_').slice(0,180);
  const fileKind = file => {
    const n=file.name.toLowerCase();
    if (/\.(deb|rpm|appimage|flatpak)$/.test(n)) return 'package';
    if (/\.(whl|zip|tar\.gz|tar\.xz|tar\.zst)$/.test(n)) return 'source_archive';
    if (/\.(png|jpe?g|webp)$/.test(n)) return 'screenshot';
    if (/\.pdf$/.test(n)) return 'documentation';
    return '';
  };
  const mountTurnstile = () => {
    const host=$('#developerTurnstile');
    if (!host || !window.turnstile || turnstileWidget!==null) return;
    turnstileWidget=window.turnstile.render(host,{
      sitekey:siteKey, action:'developer_submit',
      callback:token=>{turnstileToken=token;report('Verifikasi siap. Draft dapat dikirim untuk ditinjau.','success');},
      'expired-callback':()=>{turnstileToken='';},
      'error-callback':()=>{turnstileToken='';report('Cloudflare Turnstile gagal dimuat. Coba muat ulang halaman.','error');}
    });
  };
  const renderMine = data => {
    const holder=$('#developerSubmissions'), select=$('#developerDraftSelect');
    holder.replaceChildren(); select.replaceChildren(new Option('Pilih draft yang siap dikirim',''));
    const rows=Array.isArray(data.submissions)?data.submissions:[];
    if(!rows.length){holder.innerHTML='<div class="developer-record"><strong>Belum ada pengajuan.</strong><small>Isi formulir di atas untuk membuat draft pertama.</small></div>';return;}
    rows.forEach(item=>{
      if(['draft','changes_requested'].includes(item.workflow_status))select.add(new Option(item.name+' · '+item.workflow_status,item.id));
      const card=document.createElement('article');card.className='developer-record';
      const releases=Array.isArray(item.releases)?item.releases:[];
      const count=releases.reduce((n,r)=>n+(r.artifacts||[]).length,0);
      card.innerHTML='<div class="developer-record-top"><div><strong>'+escapeHTML(item.name)+'</strong><small>'+escapeHTML(item.slug)+' · '+escapeHTML(item.category)+'</small></div><span class="developer-badge">'+escapeHTML(item.workflow_status)+'</span></div><small>Versi: '+releases.length+' · Berkas: '+count+'</small>'+
        (item.review_note?'<small>Catatan reviewer: '+escapeHTML(item.review_note)+'</small>':'')+
        '<small>Update: '+escapeHTML(new Date(item.updated_at).toLocaleString('id-ID'))+'</small>';
      holder.append(card);
    });
  };
  const refreshMine = async () => {
    const data=await api(null,'GET'); renderMine(data);
    if(data.profile){
      $('#profileDisplayName').value=data.profile.display_name||'';
      $('#profileOrganization').value=data.profile.organization_name||'';
      $('#profileWebsite').value=data.profile.website_url||'';
      $('#profileEmail').value=data.profile.public_email||'';
      $('#profileBio').value=data.profile.bio||'';
    }
  };
  const showWorkspace = async () => {
    authPanel.hidden=true;workspace.hidden=false;mountTurnstile();
    const verified=session.user&&(session.user.email_confirmed_at||session.user.confirmed_at);
    report(verified?'Masuk sebagai '+(session.user.email||'developer')+'. Email terverifikasi.':'Konfirmasi email diperlukan sebelum mengirim aplikasi.',verified?'success':'warning');
    await refreshMine();
  };

  document.querySelectorAll('[data-auth-mode]').forEach(button=>button.addEventListener('click',()=>{
    mode=button.dataset.authMode;
    document.querySelectorAll('[data-auth-mode]').forEach(node=>node.setAttribute('aria-pressed',String(node===button)));
    $('#developerAuthSubmit').textContent=mode==='signup'?'Buat akun developer':'Masuk';
    $('#developerPassword').autocomplete=mode==='signup'?'new-password':'current-password';
  }));
  authForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!client)return report('Konfigurasi autentikasi belum tersedia.','error');
    const password=$('#developerPassword').value;
    if(mode==='signup'&&password.length<12)return report('Gunakan kata sandi minimal 12 karakter.','error');
    try{
      const email=$('#developerAuthEmail').value.trim();
      const result=mode==='signup'
        ? await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/developer/'}})
        : await client.auth.signInWithPassword({email,password});
      if(result.error)throw result.error;
      session=result.data.session;
      if(!session)return report('Akun dibuat. Buka tautan konfirmasi di email, kemudian masuk kembali.','success');
      await showWorkspace();
    }catch(error){report(error.message||'Autentikasi gagal.','error');}
  });

  $('#saveDeveloperDraft').addEventListener('click',async()=>{
    const button=$('#saveDeveloperDraft');button.disabled=true;
    report('Menyimpan profil, draft, versi, dan mengunggah file ke karantina privat.');
    try{
      await api({
        action:'profile',displayName:$('#profileDisplayName').value,
        organizationName:$('#profileOrganization').value,websiteUrl:$('#profileWebsite').value,
        publicEmail:$('#profileEmail').value,bio:$('#profileBio').value,
        termsAccepted:$('#developerTerms').checked
      });
      const platforms=Array.from(document.querySelectorAll('[name=developerPlatform]:checked')).map(node=>node.value);
      const created=await api({
        action:'create-submission',name:$('#appName').value,slug:$('#appSlug').value,
        tagline:$('#appTagline').value,summary:$('#appSummary').value,description:$('#appDescription').value,
        category:$('#appCategory').value,appType:$('#appType').value,licenseIdentifier:$('#appLicense').value,
        sourceUrl:$('#appSourceUrl').value,homepageUrl:$('#appHomepageUrl').value,platforms
      });
      const submission=created.submission;
      const releaseData=await api({
        action:'create-release',submissionId:submission.id,version:$('#releaseVersion').value,
        channel:$('#releaseChannel').value,sourceRevision:$('#releaseSourceRevision').value,releaseNotes:$('#releaseNotes').value
      });
      const release=releaseData.release,files=Array.from($('#appArtifacts').files||[]);
      if(!files.length||!files.some(file=>['package','source_archive'].includes(fileKind(file))))throw new Error('Minimal satu paket atau arsip source perlu diunggah.');
      for(const file of files){
        const kind=fileKind(file);
        if(file.size<1||file.size>50*1024*1024)throw new Error(file.name+': ukuran harus 1 byte–50 MiB.');
        if(!kind)throw new Error('Format file tidak didukung: '+file.name);
        const name=safeName(file.name),objectPath=session.user.id+'/'+submission.id+'/'+release.id+'/'+name;
        const mime=['package','source_archive'].includes(kind)?'application/octet-stream':(file.type||'application/octet-stream');
        const uploaded=await client.storage.from('lsl-submission-quarantine').upload(objectPath,file,{cacheControl:'0',upsert:false,contentType:mime});
        if(uploaded.error)throw new Error('Upload '+name+' gagal: '+uploaded.error.message);
        await api({
          action:'attach-artifact',submissionId:submission.id,releaseId:release.id,
          fileName:name,objectPath,fileSize:file.size,mimeType:mime,artifactKind:kind,
          architecture:kind==='package'?$('#releaseArchitecture').value:'all'
        });
      }
      await refreshMine();$('#developerDraftSelect').value=submission.id;
      report('Draft tersimpan. Semua berkas tetap privat. Pilih draft di bawah untuk mengirim ke moderator.','success');
    }catch(error){report(error.message||'Draft gagal disimpan.','error');}
    finally{button.disabled=false;}
  });
  $('#submitDeveloperReview').addEventListener('click',async()=>{
    const submissionId=$('#developerDraftSelect').value;
    if(!submissionId)return report('Pilih draft terlebih dahulu.','error');
    if(!turnstileToken){mountTurnstile();return report('Selesaikan verifikasi Cloudflare terlebih dahulu.','warning');}
    const button=$('#submitDeveloperReview');button.disabled=true;
    try{
      await api({action:'submit',submissionId,turnstileToken});
      turnstileToken='';if(window.turnstile&&turnstileWidget!==null)window.turnstile.reset(turnstileWidget);
      await refreshMine();report('Pengajuan masuk antrean moderasi. Ini belum merupakan rilis publik.','success');
    }catch(error){
      turnstileToken='';if(window.turnstile&&turnstileWidget!==null)window.turnstile.reset(turnstileWidget);
      report(error.message||'Pengajuan gagal dikirim.','error');
    }finally{button.disabled=false;}
  });
  $('#developerRefresh').addEventListener('click',()=>refreshMine().catch(error=>report(error.message,'error')));
  $('#developerLogout').addEventListener('click',async()=>{
    try{await client.auth.signOut();}catch(_){}
    session=null;workspace.hidden=true;authPanel.hidden=false;report('Anda telah keluar dari akun developer.');
  });
  $('#appName').addEventListener('input',()=>{
    if($('#appSlug').dataset.edited)return;
    $('#appSlug').value=$('#appName').value.toLowerCase().normalize('NFKD')
      .replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  });
  $('#appSlug').addEventListener('input',()=>{$('#appSlug').dataset.edited='true';});

  const boot=async()=>{
    const cfg=window.LSL_SUPABASE_CONFIG;
    if(!cfg||!window.supabase||!window.supabase.createClient)return report('Konfigurasi Supabase tidak tersedia.','error');
    client=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const data=await client.auth.getSession();session=data.data.session;
    if(session){
      try{await showWorkspace();}catch(error){report(error.message||'Gagal memuat workspace developer.','error');}
    }else{authPanel.hidden=false;workspace.hidden=true;report('Buat akun developer atau masuk untuk menyusun pengajuan software.');}
  };
  boot().catch(error=>report(error.message||'Autentikasi belum siap.','error'));
})();
