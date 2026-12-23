# Sorot

Sorot adalah aplikasi teleprompter desktop native untuk Linux.

## Rilis publik saat ini

**Sorot 1.0.23 — Stable** adalah satu-satunya versi yang tersedia untuk distribusi publik.

Artefak resmi:
- [Paket Debian (.deb)](releases/1.0.23/sorot_1.0.23_all.deb)
- [Python wheel](releases/1.0.23/sorot-1.0.23-py3-none-any.whl)
- [Checksum SHA-256](releases/1.0.23/SHA256SUMS)
- [Manifest rilis](releases/1.0.23/release.json)
- [Laporan QA dan persetujuan rilis](releases/1.0.23/TEST-REPORT.md)

Paket `.deb` ditujukan untuk keluarga Debian/Ubuntu yang kompatibel. Python wheel membutuhkan interpreter dan dependensi yang sesuai. Arch Linux masih menjadi target rencana dan belum memiliki paket `.pkg.tar.zst` tervalidasi. Jangan memasang paket dari keluarga distro lain.

## Pemberitahuan keamanan

Semua build sebelum 1.0.23 telah ditarik dari distribusi publik setelah maintainer mengidentifikasi masalah keamanan serius. Jangan mengunduh, memasang, menjalankan, menguji, atau membagikan ulang build tersebut.

- [Pemberitahuan publik](../../public/security/sorot-withdrawal.html)
- [Advisory keamanan maintainer](../../docs/SECURITY_ADVISORY_SOROT.md)

Pernyataan stable adalah status rilis yang disetujui maintainer, bukan sertifikasi keamanan independen atau jaminan kompatibilitas universal.

## Instalasi Debian / Ubuntu yang kompatibel

Unduh paket `.deb` dari daftar artefak di atas, lalu jalankan dari terminal:

~~~bash
sudo apt install ./sorot_1.0.23_all.deb
~~~

Periksa dependensi dan kecocokan sistem sebelum memasang. Jangan lakukan downgrade ke versi lama yang sudah ditarik.

Untuk distribusi yang didukung, pemilihan distro, pemeriksaan checksum, serta alur installer terminal, ikuti [panduan distribusi](DISTRIBUTION.md).

## Verifikasi integritas

Pada direktori rilis:

~~~bash
cd apps/sorot/releases/1.0.23
sha256sum -c SHA256SUMS
~~~

Dari root repository, maintainer dapat memeriksa manifest dan file artefak:

~~~bash
python apps/sorot/validate_releases.py
python -m unittest discover -s tests -p 'test_sorot_distribution_integration.py' -v
~~~

SHA-256 mendeteksi mismatch terhadap checksum yang diterbitkan. SHA-256 bukan tanda tangan digital penerbit.

## Pengembangan dan kontribusi

Indeks rilis kanonis berada di `releases/index.json`. Katalog website dan Software Center disinkronkan dari sumber tersebut. Rilis baru harus melewati review keamanan, pengujian artefak aktual, laporan QA, dan persetujuan maintainer sebelum dipromosikan menjadi stable.

Baca [arsip rilis](releases/README.md), [kebijakan rilis](../../docs/SOROT_RELEASES.md), dan [panduan ekstensi](EXTENSIONS.md) sebelum melakukan perubahan.
