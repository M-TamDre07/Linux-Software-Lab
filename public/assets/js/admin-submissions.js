(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const message = $('#adminSubmissionMessage');
  const list = $('#adminSubmissionQueue');
  const filter = $('#adminSubmissionFilter');
  const escapeHTML = (value) => String(value == null ? '' : value)
    .replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const say = (text, kind) => { message.textContent=text; message.dataset.kind=kind||'info'; };
  const session = () => {
    try { const data=JSON.parse(localStorage.getItem('lsl-admin-session-v2')||'null'); return data&&typeof data.access_token==='string'?data:null; }
    catch(_) { return null; }
  };
  const request = async (method, payload) => {
    const auth=session(); if(!auth)throw new Error('ADMIN_SESSION_REQUIRED');
    const url='/api/admin-submissions'+(method==='GET'&&filter.value?'?status='+encodeURIComponent(filter.value):'');
    const response=await fetch(url,{
      method,
      headers:{Authorization:'Bearer '+auth.access_token,Accept:'application/json',...(method==='POST'?{'Content-Type':'application/json'}:{})},
      body:method==='POST'?JSON.stringify(payload):undefined,
      cache:'no-store',credentials:'omit',redirect:'error'
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||'REVIEW_REQUEST_FAILED');
    return data;
  };
  const render = (data) => {
    list.replaceChildren();
    const rows=Array.isArray(data.submissions)?data.submissions:[];
    if(!rows.length){list.innerHTML='<div class="developer-record"><strong>Antrean kosong.</strong><small>Tidak ada pengajuan pada status yang dipilih.</small></div>';return;}
    rows.forEach(item=>{
      const card=document.createElement('article');card.className='developer-review-card';
      const releases=(item.releases||[]).map(release=>{
        const files=(release.artifacts||[]).map(file=>file.signed_url
          ?'<a href="'+escapeHTML(file.signed_url)+'" target="_blank" rel="noopener noreferrer">'+escapeHTML(file.file_name)+' ↗</a>'
          :'<span>'+escapeHTML(file.file_name)+' · pratinjau tidak tersedia</span>').join(' · ');
        return '<div class="developer-record"><strong>Versi '+escapeHTML(release.version)+' · '+escapeHTML(release.release_channel)+'</strong><small>'+escapeHTML(release.workflow_status)+' · '+files+'</small>'+(release.release_notes?'<small>'+escapeHTML(release.release_notes)+'</small>':'')+'</div>';
      }).join('');
      card.innerHTML='<div class="developer-kicker">PENGAJUAN / '+escapeHTML(item.slug)+'</div><h3>'+escapeHTML(item.name)+'</h3><p class="developer-note">'+escapeHTML(item.summary)+'</p>'+
       '<div class="developer-review-meta"><div><small>Developer</small><strong>'+escapeHTML(item.developer&&item.developer.display_name||item.developer_id)+'</strong></div>'+
       '<div><small>Status profil</small><strong>'+escapeHTML(item.developer&&item.developer.status||'unknown')+'</strong></div>'+
       '<div><small>Source</small><strong><a target="_blank" rel="noopener noreferrer" href="'+escapeHTML(item.source_url)+'">Repository ↗</a></strong></div>'+
       '<div><small>Lisensi</small><strong>'+escapeHTML(item.license_identifier)+'</strong></div>'+
       '<div><small>Platform</small><strong>'+escapeHTML((item.platforms||[]).join(', '))+'</strong></div>'+
       '<div><small>Status review</small><strong>'+escapeHTML(item.workflow_status)+'</strong></div></div>'+
       '<div class="developer-review-artifacts">'+releases+'</div><label class="developer-label">Catatan moderator</label><textarea data-review-note maxlength="4000" placeholder="Catatan review…"></textarea>'+
       '<div class="developer-review-actions"><button class="btn btn-secondary" data-decision="in_review">Mulai review</button><button class="btn btn-secondary" data-decision="changes_requested">Minta perubahan</button><button class="btn btn-secondary" data-decision="rejected">Tolak</button><button class="btn btn-secondary" data-decision="approved">Setujui metadata</button></div>'+
       '<p class="developer-note">Setuju bukan berarti rilis publik. Masih diperlukan pull request, CI, checksum, dan sinkronisasi katalog.</p>';
      card.querySelectorAll('[data-decision]').forEach(button=>button.addEventListener('click',async()=>{
        const decision=button.dataset.decision,note=card.querySelector('[data-review-note]').value.trim();
        if(['changes_requested','rejected'].includes(decision)&&note.length<8){say('Catatan minimal 8 karakter diperlukan.','error');return;}
        button.disabled=true;
        try{const result=await request('POST',{action:'review',submissionId:item.id,decision,note});say('Status diperbarui: '+result.status+'. Publikasi: '+result.publication+'.','success');await load();}
        catch(error){say(error.message||'Keputusan review gagal disimpan.','error');}
        finally{button.disabled=false;}
      }));
      list.append(card);
    });
  };
  const load=async()=>{
    say('Memuat antrean review…');
    try{const data=await request('GET');render(data);say((data.submissions||[]).length+' pengajuan dimuat. API mewajibkan admin aktif dan Telegram OTP.','success');}
    catch(error){say(error.message==='ADMIN_SESSION_REQUIRED'?'Sesi admin tidak tersedia. Masuk melalui /admin/ dan selesaikan Telegram OTP.':(error.message||'Antrean gagal dimuat.'),'error');}
  };
  $('#adminSubmissionRefresh').addEventListener('click',()=>{void load();});
  filter.addEventListener('change',()=>{void load();});
  void load();
})();
