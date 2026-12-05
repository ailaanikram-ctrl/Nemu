# Nemu v2.0 - Professional Upgrade

## 🎉 Ciri-ciri Baru

### 1. Bilingual System (Dwi-Bahasa)
- Toggle Bahasa Melayu ↔ English
- 170+ terjemahan untuk semua UI elements
- Automatic locale formatting untuk tarikh dan masa
- Language preference tersimpan

### 2. Countdown Tarikh Penting
- Jejak hari jadi, ulang tahun, deadlines
- Kiraan hari automatik (contoh: "86 hari lagi")
- 6 kategori dengan icon dan warna tersendiri
- Visual "HARI INI" dan "LEWAT" 
- Pilihan ulang tahunan
- Large countdown cards dengan gradients

### 3. Professional UI/UX
- Modern design system dengan CSS custom properties
- Gradient brand theme (ungu-biru)
- Typography hierarchy (Display font untuk headers)
- Smooth animations dan transitions
- Micro-interactions yang polished
- Better spacing rhythm (4-48px scale)

### 4. Enhanced Navigation
- 5 views: Capture, Today, Tasks, Countdown, Settings
- Sticky headers dengan blur backdrop
- Mobile bottom navigation bar
- Active state indicators

### 5. Improved Dashboard
- Visual metrics cards dengan gradient numbers
- 5 metrics: Total, Open, Done, Today, Overdue
- Color-coded priority badges
- Task status animations

### 6. Better Visual Feedback
- Toast notifications dengan slide-up animation
- Loading states
- Empty states dengan icons
- Hover effects pada cards
- Focus states untuk accessibility

## 🎨 Design Improvements

### Color Palette
- Brand: #6366f1 → #8b5cf6 (gradient)
- Semantic colors untuk success/warning/error
- Priority-specific badge colors
- Category-specific countdown colors
- Dark mode optimized colors

### Components
- Rounded corners: 8-20px
- Shadows: 3 levels (sm, default, lg)
- Cards dengan hover elevation
- Badges dengan uppercase labels
- Pills untuk status indicators

### Typography
- Base: 15px system font stack
- Display: 32-48px for headers
- Small: 12-13px for metadata
- Line height: 1.6 untuk readability
- Letter spacing: -0.02em untuk display

## 🔧 Technical Improvements

### New Files
- `i18n.js` - Translation system dengan 170+ strings
- Upgraded `app.js` - Rewritten dengan i18n support
- Upgraded `styles.css` - Professional design system
- Upgraded `store.js` - Added countdowns support

### Store Schema v2
```javascript
{
  version: 2,
  tasks: [...],
  countdowns: [...],  // NEW
  settings: {
    theme: 'auto',
    language: 'ms',   // NEW
    reminderTime: '09:00',
    alarmMinutes: 15,
    name: ''
  }
}
```

### Countdown Schema
```javascript
{
  id: 'cd-xxx',
  title: 'Hari Jadi Isteri',
  date: '2026-06-15',
  category: 'birthday',  // birthday|anniversary|deadline|holiday|event|other
  repeat: true,
  createdAt: '2026-12-05T10:00:00.000Z'
}
```

## 📊 Statistics

- **Total size**: 132KB
- **Lines of code**: 3,347
- **Files**: 12
- **Tests**: 21 (semua lulus)
- **Languages**: 2 (ms, en)
- **Translations**: 170+
- **Views**: 5
- **Countdown categories**: 6

## ✅ What's Preserved

- ✓ Text understanding engine (21 tests pass)
- ✓ "Nemu tidak meneka" principle
- ✓ Offline-first PWA
- ✓ Data migration dari versi lama
- ✓ Zero build dependencies
- ✓ localStorage only (no server)
- ✓ .ics calendar export
- ✓ Checklist per-task
- ✓ Priority & repeat detection

## 🚀 Performance

- First load: ~132KB (gzipped < 40KB)
- Subsequent loads: 0KB (cached)
- Time to interactive: < 1s
- Offline ready: Yes
- Mobile optimized: Yes

## 🔄 Migration

Data dari versi lama (v1) automatik migrate ke v2:
- Existing tasks preserved
- Settings upgraded dengan language: 'ms'
- Countdowns array added (empty)
- Version bumped to 2

## 📱 Browser Support

- Chrome/Edge 90+
- Safari 14+
- Firefox 88+
- Mobile browsers (iOS Safari, Chrome Mobile)

## 🎯 Use Cases

1. **Task Management** - Parse panjang messages jadi actionable tasks
2. **Birthday Tracking** - Never miss family/friend birthdays
3. **Project Deadlines** - Visual countdown untuk deliverables
4. **Anniversary Reminders** - Track special dates
5. **Daily Routines** - Recurring tasks dengan checkpoints

## 🙏 Credits

Built with:
- Vanilla JavaScript (ES modules)
- CSS Custom Properties
- localStorage API
- Service Worker API
- Web App Manifest
- Node test runner

---

**v2.0.0** - December 2026
Major upgrade dengan bilingual, countdown, dan professional UI/UX
