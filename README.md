# Nemu

Tampal satu arahan kerja, dapat tugasan yang jelas. Nemu memecahkan mesej panjang jadi tugasan sebenar, dan tidak pernah mencipta tarikh, masa atau pautan yang tidak anda sebut.

Aplikasi web progresif (PWA) tanpa pelayan dan tanpa langkah binaan. Data kekal dalam peranti anda sahaja.

## Apa yang Nemu buat

Tampal mesej seperti ini:

```
Dear MPs,
Moving forward, please submit the daily sales update at 2:00 PM, 6:00 PM and 10:00 PM (EOD).
Please refer to the Daily Sales Record.
```

Nemu hasilkan tiga tugasan berasingan dengan tajuk `Submit the sales update · 2:00 PM` dan seterusnya, mengesan ulangan harian, dan menyimpan ayat rujukan sebagai ringkasan. Ucapan seperti "Dear MPs" tidak pernah jadi tajuk tugasan.

Nemu juga mengendalikan mesej berperingkat (`1. DM Responsibility`, `2. ABM Responsibility`) dengan mengesan pemilik setiap seksyen, serta Bahasa Melayu (`Esok pukul 9 pagi semak stok, kira baki dan hantar laporan`).

### Nemu tidak meneka

Ini keputusan reka bentuk yang paling penting. Apabila teks berkata "next week" atau "nanti", Nemu meninggalkan tarikh kosong dan memberitahu anda sebabnya, bukan memilih tarikh secara rahsia. Apabila teks memberi tarikh tanpa jam, Nemu berkata begitu. Apabila `12/11` boleh bermaksud 12 November atau 11 Disember, Nemu meminta anda mengesahkan. Tiada apa-apa disimpan sebelum anda menekan Simpan.

## Ciri

Tugasan dengan keutamaan automatik, ulangan (harian, hari bekerja, mingguan, bulanan, tahunan), senarai semak, dan pemilik. Tab Hari ini menunjukkan satu tindakan yang patut dibuat dahulu. Fail kalendar `.ics` boleh dimuat turun bagi setiap tugasan, supaya penggera berbunyi melalui aplikasi kalendar telefon walaupun Nemu tertutup. Berfungsi sepenuhnya luar talian selepas kali pertama dibuka, dan boleh dipasang ke Laman Utama telefon. Sandaran dan pemulihan melalui fail JSON. Tema cerah, gelap atau ikut sistem.

## Jalankan secara tempatan

Modul ES memerlukan pelayan HTTP; membuka `index.html` terus daripada cakera tidak akan berfungsi.

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

## Muat naik ke GitHub Pages

```bash
git init
git add .
git commit -m "Nemu PWA"
git branch -M main
git remote add origin https://github.com/NAMA-ANDA/nemu.git
git push -u origin main
```

Kemudian dalam repositori: **Settings → Pages → Source: Deploy from a branch → Branch: main / (root) → Save**. Selepas sekitar satu minit, aplikasi tersedia di `https://NAMA-ANDA.github.io/nemu/`.

Semua laluan dalam projek ini adalah relatif (`./app.js`), jadi ia berfungsi di bawah sub-folder repositori tanpa perubahan.

## Ujian

```bash
node --test interpreter.test.mjs
```

16 ujian merangkumi penghuraian tarikh dan masa, penolakan tarikh kabur, mesej berperingkat, pemecahan kata kerja berbilang, Bahasa Melayu, penjanaan `.ics`, dan input kosong.

## Struktur

| Fail | Tujuan |
| --- | --- |
| `index.html` | Satu halaman, empat tab |
| `interpreter.js` | Enjin pemahaman teks. Tiada pergantungan, boleh diuji |
| `store.js` | Simpanan `localStorage` dengan migrasi dari versi lama |
| `app.js` | Antara muka dan pengendali peristiwa |
| `styles.css` | Gaya, termasuk tema gelap dan susun atur telefon |
| `sw.js` | Service worker untuk keupayaan luar talian |
| `interpreter.test.mjs` | Ujian Node |

Projek ini menggantikan sembilan penghurai bertindih daripada versi Nemu terdahulu (`nemu-hard-fix`, `nemu-parser-fix`, `nemu-smart-input`, `nemuTaskInterpreter` dan lain-lain) dengan satu enjin. Versi lama memintas satu sama lain menggunakan pendengar `pointerdown` dan `MutationObserver`, yang menyebabkan pratonton bertindih dan tingkah laku tidak boleh diramal. Semua itu telah dibuang.

Data daripada kunci simpanan lama (`nemu_tasks_v2`, `nemu-v10-outcomes`, `nemu-v3` dan lain-lain) dibaca sekali secara automatik, jadi tugasan lama tidak hilang.

## Had yang perlu diketahui

Pemberitahuan dalam aplikasi hanya berfungsi semasa Nemu dibuka dalam pelayar. Untuk peringatan yang benar-benar berbunyi apabila aplikasi tertutup, gunakan butang muat turun penggera dan tambah fail itu ke kalendar anda. Peringatan tolak latar belakang memerlukan pelayan, yang sengaja tidak disertakan supaya projek ini kekal boleh dihos di GitHub Pages tanpa kos dan tanpa data anda meninggalkan peranti.

Tiada akaun, tiada penyegerakan antara peranti. Gunakan Muat turun salinan untuk memindahkan data.

## Lesen

MIT
