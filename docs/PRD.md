# PoseStrip — Product Requirements Document (PRD)

**Versi:** 1.0 | 29 November 2026 | **Status:** baseline usulan implementasi; belum lulus release gate.  


## 1. Tujuan, persona dan non-goals

PoseStrip adalah website photobooth mobile-first tanpa instalasi atau akun wajib. MVP A adalah public booth; MVP B adalah themed booth berbasis konfigurasi statis dan QR. Keduanya menggunakan photo engine yang sama. Foto diproses lokal.

Persona: pengunjung HP/laptop dan pengelola konfigurasi.

Di luar MVP: login, dashboard, cloud photo gallery, marketplace, AI generatif, WebRTC, hardware, pembayaran, dan native app.

## 2. User journeys

### A — Public booth

Landing → pilih layout/frame → kamera atau upload → countdown/capture per slot → review/retake/crop → filter → compose → download/share → selesai atau sesi baru. Kamera gagal → petunjuk izin atau browser eksternal → upload tanpa kehilangan pilihan frame. Pengguna dapat batal kapan saja; stream dan resource dibersihkan.

### B — Themed booth

QR/link → halaman branded (logo berizin, event, frame) → alur foto A → export → CTA opsional menuju tautan eksternal yang disetujui. Pengunjung tidak diwajibkan mengisi data atau membagikan foto. Pengelola menyiapkan konfigurasi statis dan menguji QR.

## 3. Requirements MVP

P0 = wajib release public; P1 = wajib sebelum themed booth release; P2 = di luar MVP. Semua acceptance criteria adalah target pengujian, belum hasil aktual.

| ID | Prioritas | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-01 | P0 | Landing dan navigasi | Tanpa akun; halaman publik dapat dirayapi; tombol start jelas; responsif 320px ke atas |
| FR-02 | P0 | Kamera | Izin video hanya atas aksi user, preview stabil, switch front/back jika perangkat mendukung, tidak meminta audio |
| FR-03 | P0 | Capture | Countdown default 3 detik, satu hasil per slot, cegah double capture, cancel dan retake per slot |
| FR-04 | P0 | Upload fallback | JPEG/PNG dan format lain hanya jika decoder mendukung; pesan format gagal, orientasi tepat sekali, resize dan crop |
| FR-05 | P0 | Frame/layout | 4-cut, 3-cut, 2x2, polaroid; minimum dua desain per layout (8 total), aset berlisensi; semua slot benar |
| FR-06 | P0 | Editor | Pan/zoom per slot, crop cover/contain, filter dasar; perubahan tidak merusak sumber |
| FR-07 | P0 | Compose/export | PNG/JPEG via Blob, resolusi sesuai config, tidak ada canvas taint; error dapat dicoba ulang |
| FR-08 | P0 | Share | Web Share bila didukung, dipicu tindakan user; fallback download; cancel share bukan error fatal |
| FR-09 | P0 | Lifecycle | Cancel, navigasi dan ganti kamera menghentikan stream lama; object URL/bitmap dibersihkan; sesi baru tidak membawa foto lama |
| FR-10 | P0 | Privacy/accessibility | Privacy notice, keyboard dan label, kontras, countdown accessible, tidak ada upload foto atau akun wajib |
| FR-11 | P1 | Branded booth | Slug valid memilih config, branding dan frame yang benar; campaign tidak aktif/unknown menampilkan fallback jelas |
| FR-12 | P1 | QR | QR stabil per themed booth menunjuk URL stabil, dapat diuji dengan dua perangkat nyata |
| FR-13 | P1 | CTA | CTA opsional setelah export, hanya URL HTTPS yang disetujui, tanpa redirect otomatis |
| FR-14 | P1 | Analytics | Event minimal terpusat sebelum uji lapangan; dedup, no photo payload, best effort; kegagalan telemetry tidak menghalangi foto |
| FR-15 | P1 | Aggregate report | Pengelola menghasilkan laporan aggregate, periode, campaign, sesi, export, error, CTA dan keterbatasan data |
| FR-16 | P1 conditional | Offline | Jika venue membutuhkan: cache app/frame setelah load; capture dan export tetap berjalan saat koneksi putus; first visit tidak dijanjikan offline |
| FR-17 | P2 | Custom frame user | PNG lokal, slot manual/auto-detection dengan koreksi, IndexedDB opt-in; belum syarat launch |
| FR-18 | P2 | Story format tambahan | Preset 9:16 jika diminta uji lapangan; MVP tetap dapat share strip asli |

## 4. Nonfunctional requirements

| ID | Target / acceptance |
|---|---|
| NFR-01 | p75 LCP landing <=2,5 detik bila data lapangan cukup; sebelum launch pakai lab mobile sebagai proxy dan labeli hasilnya |
| NFR-02 | 20 sesi beruntun pada perangkat uji tanpa crash atau stream bocor; ukur memory jika tooling tersedia |
| NFR-03 | Session completion >=70%, export reliability >=95% saat uji lapangan; ukuran sampel dan missing telemetry dilaporkan |
| NFR-04 | iOS Safari dan Android Chrome nyata, desktop Chrome/Firefox/Safari sesuai ketersediaan; Instagram/TikTok in-app wajib diuji fallback, tidak menjanjikan kamera di semua browser |
| NFR-05 | Nol temuan privasi/keamanan kritis yang belum ditangani; audit network tidak mengirim gambar |
| NFR-06 | UI tetap bekerja bila telemetry gagal, dan error dapat dipahami tanpa istilah teknis |
| NFR-07 | Tidak ada secrets di bundle; build dapat direproduksi dengan lockfile; deployment dapat rollback |
| NFR-08 | Uji kondisi pencahayaan rendah dan jaringan terbatas; dokumentasikan keterbatasan kualitas foto |

## 5. Product quality metrics

Session dimulai saat user memilih mulai capture/upload; satu session ID per percobaan alur, bukan identitas orang. Completion = distinct session dengan export_completed / distinct session_started dalam cohort periode yang sama. Export attempt memiliki attempt ID; reliability = sukses / attempt. Jangan hitung share_requested sebagai posting, download_requested sebagai file tersimpan atau CTA sebagai transaksi. Telemetry hanya jika diperbolehkan kebijakan privasi dan pilihan pengguna; jika ditolak atau offline, tandai data tidak lengkap dan gunakan observasi tambahan. Target kualitas merupakan usulan pengujian, bukan hasil aktual.

## 6. Release boundaries

MVP A dapat dirilis setelah seluruh P0 dan gate kualitas terkait lulus. MVP B dirilis setelah P1 yang berlaku, validasi konfigurasi, telemetry dan laporan agregat lulus. Fitur offline bersifat kondisional dan tidak dijanjikan sebelum diuji. Rincian urutan implementasi: [milestone.md](milestone.md).

## 7. Future scope (non-binding)

Di luar MVP: pengelolaan frame, akun pengelola, konfigurasi dinamis, dan dashboard. Setiap perluasan memerlukan spesifikasi dan review terpisah. Tidak ada kewajiban mengimplementasikan fitur tersebut untuk menyelesaikan MVP.

## 8. UAT checklist

- [ ] Semua P0 lulus di staging dan production smoke test.
- [ ] Permission denied, camera busy, unsupported, backgrounding, cancel, retry, switch dan file corrupt diuji.
- [ ] Layout 1–4 slot, portrait/landscape, EXIF, mirror, PNG transparan dan JPEG output diuji.
- [ ] Network inspection membuktikan tidak ada gambar dikirim; privacy notice sesuai alur aktual.
- [ ] QR dan CTA tepat; brand asset rights dan venue permission disetujui.
- [ ] Telemetry dedup dan funnel sesuai data fixture; laporan mencantumkan keterbatasan.
- [ ] Konfigurasi versi terakhir dan rollback tersedia.
- [ ] Tidak ada fitur di luar scope MVP yang aktif.

## 9. Status

Baseline perencanaan; belum ada hasil implementasi atau pengujian. Target numerik adalah acceptance target usulan. Lihat milestone.md untuk status aktual.
