# Arsip rilis Sorot

## Status saat ini

**Hanya Sorot 1.0.23 Stable yang tersedia untuk distribusi publik.**

Semua build sebelum 1.0.23 telah ditarik dari distribusi publik karena masalah keamanan serius yang diidentifikasi maintainer. Jangan mengunduh, memasang, menjalankan, menguji, atau membagikan ulang versi lama. Folder rilis aktif hanya berisi versi 1.0.23; katalog website, indeks distribusi, dan Software Center hanya boleh menunjuk ke versi ini.

Baca [pemberitahuan keamanan](../../../docs/SECURITY_ADVISORY_SOROT.md) sebelum membagikan tautan unduhan.

## Struktur rilis aktif

Folder versi stable memuat:
- `release.json`: metadata versi dan daftar artefak;
- `SHA256SUMS`: checksum artefak;
- artefak final yang benar-benar dipublikasikan;
- `TEST-REPORT.md`: ruang lingkup QA dan batas kompatibilitas.

Jangan menimpa artefak rilis yang sudah diterbitkan. Setiap rilis baru harus masuk ke folder versi baru dan melewati review keamanan serta release gate.

## Menambahkan versi baru

1. Siapkan artefak final dan uji pada distro/arsitektur target.
2. Buat manifest serta SHA-256 dari file final.
3. Perbarui `index.json` hanya setelah review keamanan dan persetujuan maintainer. Jangan daftarkan beta, eksperimen, arsip, atau versi yang ditarik.
4. Jalankan `python apps/sorot/validate_releases.py` dan tes integrasi distribusi.
5. Buka pull request dan tinjau hasil seluruh CI sebelum merge.
6. Setelah stable baru disetujui, sinkronkan indeks website dan mirror Software Center dari indeks kanonis.

## Verifikasi

~~~bash
cd apps/sorot/releases/1.0.23
sha256sum -c SHA256SUMS
~~~

Lalu dari root repository:

~~~bash
python apps/sorot/validate_releases.py
python -m unittest discover -s tests -p 'test_sorot_distribution_integration.py' -v
~~~

Checksum bukan tanda tangan penerbit. Status stable tidak berarti kompatibilitas universal pada semua distro, desktop environment, arsitektur, atau konfigurasi Linux.
