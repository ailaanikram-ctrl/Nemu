'use strict';
/* Nemu Auto-Backup System — Backup setiap 3 saat */

import { DB } from './store.js';

class AutoBackup {
  constructor() {
    this.interval = 3000; // 3 saat
    this.timerId = null;
    this.isRunning = false;
  }

  // Format timestamp untuk nama fail
  getTimestamp() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `${year}${month}${day}_${hours}${minutes}${seconds}`;
  }

  // Buat backup data
  createBackup() {
    try {
      const tasks = DB.get('tasks') || [];
      const settings = DB.get('settings') || {};
      const countdowns = DB.get('countdowns') || [];

      const backup = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        data: {
          tasks,
          settings,
          countdowns
        }
      };

      return backup;
    } catch (error) {
      console.error('Auto-backup create error:', error);
      return null;
    }
  }

  // Simpan backup ke localStorage dengan timestamp
  saveBackup() {
    const backup = this.createBackup();
    if (!backup) return false;

    try {
      const timestamp = this.getTimestamp();
      const key = `nemu_autobackup_${timestamp}`;

      localStorage.setItem(key, JSON.stringify(backup));

      // Simpan reference backup terkini
      localStorage.setItem('nemu_latest_backup', key);

      // Padam backup lama (simpan hanya 10 backup terkini)
      this.cleanOldBackups();

      console.log(`✅ Auto-backup saved: ${key}`);
      return true;
    } catch (error) {
      console.error('Auto-backup save error:', error);
      return false;
    }
  }

  // Muat backup dari localStorage
  loadBackup(backupKey) {
    try {
      const data = localStorage.getItem(backupKey);
      if (!data) return null;

      const backup = JSON.parse(data);

      // Restore data
      if (backup.data.tasks) DB.set('tasks', backup.data.tasks);
      if (backup.data.settings) DB.set('settings', backup.data.settings);
      if (backup.data.countdowns) DB.set('countdowns', backup.data.countdowns);

      console.log(`✅ Backup restored from: ${backupKey}`);
      return backup;
    } catch (error) {
      console.error('Auto-backup load error:', error);
      return null;
    }
  }

  // Muat backup terkini
  loadLatestBackup() {
    const latestKey = localStorage.getItem('nemu_latest_backup');
    if (!latestKey) {
      console.log('No backup found');
      return null;
    }
    return this.loadBackup(latestKey);
  }

  // Dapatkan senarai semua backup
  listBackups() {
    const backups = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('nemu_autobackup_')) {
        try {
          const data = localStorage.getItem(key);
          const backup = JSON.parse(data);
          backups.push({
            key,
            timestamp: backup.timestamp,
            version: backup.version
          });
        } catch (error) {
          console.error(`Error reading backup ${key}:`, error);
        }
      }
    }

    // Sort by timestamp (newest first)
    backups.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return backups;
  }

  // Padam backup lama (simpan hanya 10 terkini)
  cleanOldBackups() {
    const backups = this.listBackups();

    // Padam backup lebih dari 10
    if (backups.length > 10) {
      const toDelete = backups.slice(10);
      toDelete.forEach(backup => {
        localStorage.removeItem(backup.key);
        console.log(`🗑️ Deleted old backup: ${backup.key}`);
      });
    }
  }

  // Muat turun backup sebagai fail JSON
  downloadBackup() {
    const backup = this.createBackup();
    if (!backup) return;

    const timestamp = this.getTimestamp();
    const filename = `nemu_backup_${timestamp}.json`;

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();

    URL.revokeObjectURL(url);
    console.log(`✅ Backup downloaded: ${filename}`);
  }

  // Mula auto-backup
  start() {
    if (this.isRunning) {
      console.log('Auto-backup already running');
      return;
    }

    this.isRunning = true;

    // Buat backup pertama segera
    this.saveBackup();

    // Set interval untuk backup setiap 3 saat
    this.timerId = setInterval(() => {
      this.saveBackup();
    }, this.interval);

    console.log(`🚀 Auto-backup started (every ${this.interval / 1000} seconds)`);
  }

  // Henti auto-backup
  stop() {
    if (!this.isRunning) {
      console.log('Auto-backup not running');
      return;
    }

    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }

    this.isRunning = false;
    console.log('⏹️ Auto-backup stopped');
  }

  // Dapatkan status
  getStatus() {
    return {
      isRunning: this.isRunning,
      interval: this.interval,
      backupCount: this.listBackups().length,
      latestBackup: localStorage.getItem('nemu_latest_backup')
    };
  }
}

// Export singleton instance
export const autoBackup = new AutoBackup();

// Auto-start backup bila modul dimuat
if (typeof window !== 'undefined') {
  // Tunggu 2 saat selepas page load, kemudian mula auto-backup
  window.addEventListener('load', () => {
    setTimeout(() => {
      autoBackup.start();
    }, 2000);
  });

  // Henti auto-backup bila window ditutup
  window.addEventListener('beforeunload', () => {
    autoBackup.stop();
  });
}
