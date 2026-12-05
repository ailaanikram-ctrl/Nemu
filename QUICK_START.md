# Nemu v2.0 - Quick Start Guide

## 🚀 Jalankan Aplikasi

### 1. Test Locally
```bash
cd nemu
python3 -m http.server 8000
```
Buka browser: http://localhost:8000

### 2. Apa Yang Patut Awak Nampak

#### ✅ Sidebar Kiri (Desktop)
- Background gradient gelap (ungu-hitam)
- Logo "N" dengan gradient berwarna
- 5 butang navigation:
  - Faham
  - Hari Ini
  - Tugasan
  - Tarikh Penting
  - Tetapan
- Active button ada bar gradient di sebelah kiri

#### ✅ Main Content Area
- Header sticky dengan blur backdrop
- Background putih/light grey (atau dark kalau dark mode)
- Cards dengan shadow dan rounded corners
- Gradient buttons (ungu-biru)

#### ✅ Test Bilingual
1. Klik "Tetapan"
2. Pilih dropdown "Language"
3. Tukar ke "🇬🇧 English"
4. Semua text patut bertukar ke English
5. Tukar balik ke "🇲🇾 Bahasa Melayu"

#### ✅ Test Countdown
1. Klik "Tarikh Penting"
2. Klik butang "+ Tambah Tarikh Penting"
3. Isi:
   - Tajuk: "Hari Jadi Isteri"
   - Tarikh: Pilih tarikh akan datang (contoh 3 bulan lagi)
   - Kategori: Hari Jadi
   - ✓ Tick "Ulang setiap tahun"
4. Klik "Simpan"
5. Awak patut nampak card besar dengan:
   - Nombor hari besar (contoh "86")
   - Label "hari lagi"
   - Background gradient pink
   - Icon 🎂

#### ✅ Test Task Parser
1. Klik "Faham"
2. Cuba sample "Contoh jualan"
3. Klik "Faham teks ini"
4. Patut nampak preview dengan 3 tasks
5. Klik "Simpan tugasan"
6. Pergi "Tugasan" - nampak 3 tasks dengan metrics

#### ✅ Test Theme
1. Klik "Tetapan"
2. Pilih dropdown "Theme"
3. Pilih "🌙 Gelap"
4. Background patut jadi gelap, text jadi putih
5. Cards background gelap
6. Gradient masih kelihatan cantik

## 🐛 Troubleshooting

### Masalah: UI Nampak Plain/Tak Ada Style
**Sebab:** Browser cached CSS lama
**Fix:** 
```
Hard refresh: Ctrl+Shift+R (Windows/Linux) atau Cmd+Shift+R (Mac)
Atau clear browser cache
```

### Masalah: Translations Tak Bertukar
**Sebab:** JavaScript error atau module loading issue
**Fix:**
1. Buka Developer Console (F12)
2. Check ada error merah tak
3. Pastikan semua files ada (check Network tab)
4. Refresh dengan Ctrl+Shift+R

### Masalah: Countdown Tak Keluar
**Sebab:** Form validation atau store issue
**Fix:**
1. Buka Console (F12)
2. Type: `localStorage.getItem('nemu.v1')`
3. Kalau null, data belum save
4. Cuba add countdown sekali lagi

### Masalah: Mobile Bottom Bar Tak Nampak
**Sebab:** Screen too wide
**Fix:**
Resize browser window ke < 860px width, atau test pada phone sebenar

## 📱 Test Pada Phone

### iOS Safari
1. Share folder via iCloud atau upload ke GitHub Pages
2. Buka URL
3. Tap Share button
4. "Add to Home Screen"
5. Buka dari home screen - patut fullscreen tanpa browser bar

### Android Chrome
1. Upload ke GitHub Pages atau test via local network
2. Buka URL
3. Chrome akan tanya "Install app?"
4. Tap Install
5. Icon akan muncul di app drawer

## ✨ Features To Test

- [x] Bilingual toggle (ms ↔ en)
- [x] Countdown dengan kiraan hari
- [x] Gradient brand colors
- [x] Dark mode
- [x] Task parser (21 tests pass)
- [x] Metrics dashboard
- [x] Smooth animations
- [x] Mobile responsive
- [x] Offline mode (after first load)

## 🎨 Expected Visual Quality

### Typography
- Headers: Large, bold, gradient accent
- Body: Clean 15px readable text
- Small text: 12-13px for metadata
- Proper line height (1.6)

### Colors
- Brand: Purple-blue gradient (#6366f1 → #8b5cf6)
- Priority badges: Critical=red, High=orange, Medium=blue, Low=green
- Countdown: Category-specific gradients

### Spacing
- Generous whitespace
- Cards: 24px padding
- Consistent gaps: 8px, 16px, 24px, 32px

### Effects
- Card shadows on hover
- Smooth 150ms transitions
- Button press feedback
- Toast slide-up animations

## 🚀 Next Steps

Kalau semuanya ok, awak boleh:

1. **Upload ke GitHub**
```bash
git init
git add .
git commit -m "Nemu v2.0 Professional"
git branch -M main
git remote add origin https://github.com/USERNAME/nemu.git
git push -u origin main
```

2. **Enable GitHub Pages**
Settings → Pages → main/(root) → Save

3. **Share!**
App akan available di: `https://USERNAME.github.io/nemu/`

---

Kalau ada masalah, beritahu saya error message dari Console (F12)!
