'use strict';

(() => {
  const endpoint = 'https://tamaandrea.vercel.app/api/ecosystem?view=profile';
  const text = (selector, value) => {
    const node = document.querySelector(selector);
    if (node && typeof value === 'string' && value.trim()) node.textContent = value;
  };
  const safeLink = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? url.href : '';
    } catch (_) {
      return '';
    }
  };

  async function loadMaintainerProfile() {
    const status = document.querySelector('#maintainerSync');
    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        mode: 'cors',
        credentials: 'omit',
        redirect: 'error'
      });
      if (!response.ok) throw new Error('Profile API returned HTTP ' + response.status);
      const payload = await response.json();
      if (payload.status !== 'ok' || !payload.profile) throw new Error('Profile response is incomplete.');

      const profile = payload.profile;
      text('#maintainerTitle', profile.brandName || profile.displayName || 'Tama Andrea');
      text('#maintainerHeadline', profile.headline);
      text('#maintainerBio', profile.bio);
      const website = safeLink(profile.websiteUrl);
      const github = safeLink(profile.githubUrl);
      const instagram = safeLink(profile.instagramUrl);
      const tiktok = safeLink(profile.tiktokUrl);
      const contactEmail = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(String(profile.contactEmail || '').trim())
        ? String(profile.contactEmail).trim() : '';
      const websiteLink = document.querySelector('#maintainerWebsite');
      const githubLink = document.querySelector('#maintainerGithub');
      const instagramLink = document.querySelector('#maintainerInstagram');
      const tiktokLink = document.querySelector('#maintainerTikTok');
      const emailLink = document.querySelector('#maintainerEmail');
      if (websiteLink && website) websiteLink.href = website;
      if (githubLink && github) githubLink.href = github;
      if (instagramLink && instagram) instagramLink.href = instagram;
      if (tiktokLink && tiktok) tiktokLink.href = tiktok;
      if (emailLink && contactEmail) emailLink.href = 'mailto:' + contactEmail;

      const recognitions = Array.isArray(payload.recognitions) ? payload.recognitions : [];
      const featured = recognitions.find((item) => item.isFeatured) || recognitions[0];
      if (featured) {
        text('#maintainerRecognition', featured.title);
        text('#maintainerRecognitionMeta', [featured.issuer, featured.level, featured.year].filter(Boolean).join(' · '));
      }
      if (status) {
        status.dataset.state = 'live';
        status.textContent = 'LIVE · PUBLIC PROFILE API · READ-ONLY';
      }
    } catch (error) {
      console.warn('Maintainer profile is using its local fallback.', error);
      if (status) {
        status.dataset.state = 'fallback';
        status.textContent = 'LOCAL FALLBACK · PROFILE API TEMPORARILY UNAVAILABLE';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadMaintainerProfile, { once: true });
  } else {
    loadMaintainerProfile();
  }
})();
