(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const form = $('#adminAppCreateForm');
  const queueNode = $('#adminAppQueue');
  if (!form || !queueNode) return;

  const BUCKET = 'lsl-submission-quarantine';
  const SITE_KEY = '0x4AAAAAAHJoic2ZIQ3XwtuQ';
  const status = $('#adminAppCreateStatus');
  const queueMessage = $('#adminAppQueueMessage');
  const filter = $('#adminAppStatusFilter');
  let widgetId = null;
  let turnstileToken = '';
  let authenticated = false;

  const report = (node, message, kind) => {
    node.textContent = message;
    node.dataset.kind = kind || 'info';
  };
  const escapeHTML = (value) => String(value == null ? '' : value)
    .replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  const safeName = (value) => String(value || '').split(/[\\/]/).pop()
    .replace(/[^A-Za-z0-9._+-]/g, '_').slice(0, 180);
  const kindOf = (file) => {
    const name = file.name.toLowerCase();
    if (/\.(deb|rpm|appimage|flatpak)$/.test(name)) return 'package';
    if (/\.(whl|zip|tar\.gz|tar\.xz|tar\.zst)$/.test(name)) return 'source_archive';
    if (/\.(png|jpe?g|webp)$/.test(name)) return 'screenshot';
    if (/\.pdf$/.test(name)) return 'documentation';
    return '';
  };
  const formatLabel = (value) => ({
    draft: 'Draft',
    submitted: 'Submitted',
    in_review: 'Dalam review',
    changes_requested: 'Perlu perubahan',
    approved: 'Approved · menunggu PR/CI',
    rejected: 'Rejected'
  }[value] || value || 'Tidak diketahui');

  const activeSession = () => {
    try {
      const data = JSON.parse(localStorage.getItem('lsl-admin-session-v2') || 'null');
      return data && typeof data.access_token === 'string' && data.user && data.user.id ? data : null;
    } catch (_) { return null; }
  };

  const request = async (method, payload) => {
    const session = activeSession();
    if (!session) throw new Error('ADMIN_SESSION_REQUIRED');
    const url = '/api/admin-apps' + (method === 'GET'
      ? (filter.value ? '?status=' + encodeURIComponent(filter.value) : '')
      : '');
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: 'Bearer ' + session.access_token,
        Accept: 'application/json',
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {})
      },
      body: method === 'POST' ? JSON.stringify(payload || {}) : undefined,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'ADMIN_APP_REQUEST_FAILED');
    return data;
  };

  const resetChallenge = () => {
    turnstileToken = '';
    if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
  };

  const renderChallenge = () => {
    if (!window.turnstile) {
      report(status, 'Cloudflare Turnstile belum termuat. Muat ulang halaman admin.', 'error');
      return;
    }
    if (widgetId !== null) return;
    const host = $('#adminAppTurnstile');
    if (!host) return;
    widgetId = window.turnstile.render(host, {
      sitekey: SITE_KEY,
      action: 'admin_app_create',
      callback: (token) => {
        turnstileToken = token;
        report(status, 'Verifikasi Cloudflare selesai. Formulir siap dikirim.', 'success');
      },
      'expired-callback': () => { turnstileToken = ''; },
      'error-callback': () => {
        turnstileToken = '';
        report(status, 'Verifikasi Cloudflare gagal. Periksa koneksi dan ulangi.', 'error');
      }
    });
  };

  const uploadFile = async (file, objectPath) => {
    const session = activeSession();
    const config = window.LSL_SUPABASE_CONFIG;
    if (!session || !config) throw new Error('Sesi admin atau konfigurasi Supabase tidak tersedia.');
    const kind = kindOf(file);
    const mime = ['package', 'source_archive'].includes(kind)
      ? 'application/octet-stream'
      : (file.type || 'application/octet-stream');
    const encoded = objectPath.split('/').map(encodeURIComponent).join('/');
    const response = await fetch(config.url.replace(/\/$/, '') +
      '/storage/v1/object/' + BUCKET + '/' + encoded, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': mime,
        'x-upsert': 'false'
      },
      body: file,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error'
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error('Upload ' + file.name + ' gagal: ' +
        (result.message || result.error || response.status));
    }
    return { kind, mime };
  };

  const renderQueue = (data) => {
    queueNode.replaceChildren();
    const rows = Array.isArray(data.submissions) ? data.submissions : [];
    if (!rows.length) {
      queueNode.innerHTML = '<div class="admin-app-empty">Belum ada aplikasi pada status ini.</div>';
      return;
    }
    rows.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'admin-app-record';
      const releaseHTML = (item.releases || []).map((release) => {
        const files = (release.artifacts || []).map((file) => file.signed_url
          ? '<a href="' + escapeHTML(file.signed_url) + '" target="_blank" rel="noopener noreferrer">' +
            escapeHTML(file.file_name) + ' ↗</a>'
          : '<span>' + escapeHTML(file.file_name) + ' · URL pratinjau tidak tersedia</span>').join(' · ');
        return '<div class="admin-app-release"><strong>Versi ' + escapeHTML(release.version) +
          ' · ' + escapeHTML(release.release_channel) + '</strong><small>' +
          escapeHTML(release.workflow_status) + ' · ' + files + '</small></div>';
      }).join('');
      const reviewable = ['submitted', 'in_review', 'changes_requested'].includes(item.workflow_status);
      card.innerHTML =
        '<div class="admin-app-record-head"><div><span class="admin-section-kicker">' +
        escapeHTML(item.slug) + '</span><h3>' + escapeHTML(item.name) + '</h3><p>' +
        escapeHTML(item.summary) + '</p></div><span class="admin-app-status-pill" data-state="' +
        escapeHTML(item.workflow_status) + '">' + escapeHTML(formatLabel(item.workflow_status)) + '</span></div>' +
        '<div class="admin-app-meta"><div><small>Lisensi</small><strong>' +
        escapeHTML(item.license_identifier) + '</strong></div><div><small>Pengelola</small><strong>' +
        escapeHTML(item.developer && item.developer.display_name || 'LISO LAB Maintainer') +
        '</strong></div><div><small>Platform</small><strong>' +
        escapeHTML((item.platforms || []).join(', ')) +
        '</strong></div><div><small>Source</small><strong><a href="' +
        escapeHTML(item.source_url) + '" target="_blank" rel="noopener noreferrer">Repository ↗</a></strong></div></div>' +
        '<div class="admin-app-releases">' + releaseHTML + '</div>' +
        (item.review_note ? '<p class="admin-app-review-note">' + escapeHTML(item.review_note) + '</p>' : '') +
        (reviewable
          ? '<label class="admin-app-field admin-app-review-field"><span>Catatan moderator</span><textarea data-review-note maxlength="4000" placeholder="Catatan review…"></textarea></label>' +
            '<div class="admin-app-actions"><button class="btn btn-secondary" data-decision="in_review">Mulai review</button>' +
            '<button class="btn btn-secondary" data-decision="changes_requested">Minta perubahan</button>' +
            '<button class="btn btn-secondary" data-decision="rejected">Tolak</button>' +
            '<button class="btn btn-primary" data-decision="approved">Setujui metadata</button></div>'
          : '<p class="admin-app-pipeline-note">Belum menjadi rilis publik. Lanjutkan melalui pull request, pemeriksaan CI, validasi checksum, dan sinkronisasi katalog.</p>');
      card.querySelectorAll('[data-decision]').forEach((button) => {
        button.addEventListener('click', async () => {
          const decision = button.dataset.decision;
          const note = card.querySelector('[data-review-note]').value.trim();
          if (['changes_requested', 'rejected'].includes(decision) && note.length < 8) {
            report(queueMessage, 'Catatan minimal 8 karakter wajib diisi untuk keputusan ini.', 'error');
            return;
          }
          button.disabled = true;
          try {
            const result = await request('POST', {
              action: 'review', submissionId: item.id, decision, note
            });
            report(queueMessage, 'Status diperbarui: ' + result.status +
              '. Publikasi: ' + result.publication + '.', 'success');
            await loadQueue();
          } catch (error) {
            report(queueMessage, error.message || 'Keputusan review gagal disimpan.', 'error');
          } finally { button.disabled = false; }
        });
      });
      queueNode.append(card);
    });
  };

  const loadQueue = async () => {
    report(queueMessage, 'Memuat aplikasi dari database privat…');
    try {
      const data = await request('GET');
      renderQueue(data);
      report(queueMessage, (data.submissions || []).length +
        ' aplikasi dimuat. Akses mensyaratkan admin aktif dan Telegram OTP.', 'success');
    } catch (error) {
      report(queueMessage, error.message || 'Antrean aplikasi gagal dimuat.', 'error');
    }
  };

  const validateFiles = (files) => {
    if (!files.length || !files.some(file => ['package', 'source_archive'].includes(kindOf(file)))) {
      throw new Error('Minimal satu paket Linux atau arsip source wajib disertakan.');
    }
    files.forEach((file) => {
      if (!kindOf(file)) throw new Error('Format file tidak didukung: ' + file.name);
      if (file.size < 1 || file.size > 50 * 1024 * 1024) {
        throw new Error(file.name + ': ukuran harus 1 byte–50 MiB.');
      }
    });
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!authenticated) return report(status, 'Masuk dan selesaikan Telegram OTP terlebih dahulu.', 'error');
    if (!turnstileToken) {
      renderChallenge();
      return report(status, 'Selesaikan verifikasi Cloudflare sebelum menambahkan aplikasi.', 'warning');
    }
    const files = Array.from($('#adminAppFiles').files || []);
    try { validateFiles(files); }
    catch (error) { return report(status, error.message, 'error'); }
    if (!$('#adminAppRights').checked) {
      return report(status, 'Konfirmasi hak penggunaan dan distribusi wajib dicentang.', 'error');
    }

    const button = $('#adminAppCreateButton');
    button.disabled = true;
    report(status, 'Membuat draft aplikasi dan mengunggah artefak ke karantina privat…');

    try {
      const platforms = Array.from(document.querySelectorAll('[name=adminAppPlatform]:checked'))
        .map(node => node.value);
      const draft = await request('POST', {
        action: 'create-draft',
        turnstileToken,
        name: $('#adminAppName').value,
        slug: $('#adminAppSlug').value,
        tagline: $('#adminAppTagline').value,
        summary: $('#adminAppSummary').value,
        description: $('#adminAppDescription').value,
        category: $('#adminAppCategory').value,
        appType: $('#adminAppType').value,
        licenseIdentifier: $('#adminAppLicense').value,
        sourceUrl: $('#adminAppSourceUrl').value,
        homepageUrl: $('#adminAppHomepageUrl').value,
        platforms,
        version: $('#adminAppVersion').value,
        channel: $('#adminAppChannel').value,
        sourceRevision: $('#adminAppSourceRevision').value,
        releaseNotes: $('#adminAppReleaseNotes').value
      });
      resetChallenge();

      const submission = draft.submission;
      const release = draft.release;
      const adminUserId = activeSession().user.id;

      for (const file of files) {
        const randomSuffix = (window.crypto && window.crypto.randomUUID)
          ? window.crypto.randomUUID().slice(0, 8)
          : Date.now().toString(36);
        const name = randomSuffix + '-' + safeName(file.name);
        const path = adminUserId + '/' + submission.id + '/' + release.id + '/' + name;
        const meta = await uploadFile(file, path);
        await request('POST', {
          action: 'attach-artifact',
          submissionId: submission.id,
          releaseId: release.id,
          fileName: name,
          objectPath: path,
          mimeType: meta.mime,
          artifactKind: meta.kind,
          architecture: meta.kind === 'package' ? $('#adminAppArchitecture').value : 'all'
        });
      }

      const result = await request('POST', {
        action: 'approve-for-publication',
        submissionId: submission.id
      });
      form.reset();
      $('#adminAppSlug').dataset.edited = '';
      report(status, 'Aplikasi ' + submission.name +
        ' disiapkan untuk pipeline publikasi. Status approved; belum masuk katalog publik.', 'success');
      await loadQueue();
    } catch (error) {
      report(status, (error.message || 'Pembuatan aplikasi gagal.') +
        ' Draft mungkin tetap tersimpan jika proses upload terhenti.', 'error');
      await loadQueue();
    } finally {
      resetChallenge();
      button.disabled = false;
    }
  });

  $('#adminAppResetButton').addEventListener('click', () => {
    window.setTimeout(() => {
      $('#adminAppSlug').dataset.edited = '';
      report(status, 'Formulir dikosongkan.');
    }, 0);
  });
  $('#adminAppName').addEventListener('input', () => {
    if ($('#adminAppSlug').dataset.edited) return;
    $('#adminAppSlug').value = $('#adminAppName').value.toLowerCase().normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  });
  $('#adminAppSlug').addEventListener('input', () => { $('#adminAppSlug').dataset.edited = 'true'; });
  $('#adminAppQueueRefresh').addEventListener('click', () => { void loadQueue(); });
  filter.addEventListener('change', () => { void loadQueue(); });

  const switchView = (view) => {
    const apps = view === 'apps';
    $('#adminOverviewPanel').hidden = apps;
    $('#adminAppsPanel').hidden = !apps;
    $('#adminOverviewTab').classList.toggle('is-active', !apps);
    $('#adminAppsTab').classList.toggle('is-active', apps);
    $('#adminOverviewTab').setAttribute('aria-selected', String(!apps));
    $('#adminAppsTab').setAttribute('aria-selected', String(apps));
    if (apps && authenticated) {
      renderChallenge();
      void loadQueue();
    }
  };
  document.querySelectorAll('[data-admin-view]').forEach((button) => {
    button.addEventListener('click', () => switchView(button.dataset.adminView));
  });

  window.addEventListener('lsl-admin-authenticated', () => {
    authenticated = true;
    renderChallenge();
    void loadQueue();
  });
  window.addEventListener('lsl-admin-unauthenticated', () => {
    authenticated = false;
    turnstileToken = '';
    queueNode.replaceChildren();
    report(queueMessage, 'Sesi admin ditutup. Antrean aplikasi disembunyikan.');
  });
})();
