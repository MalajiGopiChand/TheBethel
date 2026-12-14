import React, { useState } from 'react';
import { Card, CardContent, Typography, Button, LinearProgress, Alert, FormControlLabel, Checkbox } from '@mui/material';
import { CloudDownloadRounded as DownloadIcon } from '@mui/icons-material';
import { collection, getDocs } from '../../../services/notifyingFirestore';
import { db } from '../../../config/firebase';
import { BACKUP_COLLECTIONS, toPlain, backupFileName } from '../../../utils/backup';

const LAST_KEY = 'bethel-last-backup-at';

/** Downloads every important collection as one JSON file (free; no cloud storage needed). */
export default function BackupCard({ currentUser }) {
  const [progress, setProgress] = useState(null);
  const [includeChat, setIncludeChat] = useState(false);
  const [message, setMessage] = useState(null);
  const [lastAt, setLastAt] = useState(() => { try { return localStorage.getItem(LAST_KEY); } catch { return null; } });
  const daysSince = lastAt ? Math.floor((Date.now() - new Date(lastAt).getTime()) / 86400000) : null;

  const download = async () => {
    setMessage(null);
    const names = includeChat ? [...BACKUP_COLLECTIONS, 'chats/chat_global_room/messages'] : BACKUP_COLLECTIONS;
    const data = {};
    const skipped = [];
    try {
      for (let i = 0; i < names.length; i++) {
        setProgress({ done: i, total: names.length, name: names[i] });
        try {
          const snapshot = await getDocs(collection(db, ...names[i].split('/')));
          data[names[i]] = Object.fromEntries(snapshot.docs.map(item => [item.id, toPlain(item.data())]));
        } catch (error) {
          skipped.push(`${names[i]} (${error.code || error.message})`);
        }
      }
      const backup = { app: 'The Bethel AMS', project: 'the-bethel-ams', createdAt: new Date().toISOString(), createdBy: currentUser?.email || currentUser?.uid || '', collections: data };
      const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = backupFileName();
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      const now = new Date().toISOString();
      try { localStorage.setItem(LAST_KEY, now); } catch { /* ignore */ }
      setLastAt(now);
      const counts = Object.entries(data).map(([name, docs]) => `${name}: ${Object.keys(docs).length}`).join(', ');
      setMessage(skipped.length
        ? { type: 'warning', text: `Backup saved, but some parts could not be read: ${skipped.join('; ')}. Saved: ${counts}.` }
        : { type: 'success', text: `Backup saved (${(blob.size / 1024).toFixed(0)} KB). ${counts}.` });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Backup failed. Please try again.' });
    } finally {
      setProgress(null);
    }
  };

  return (
    <Card sx={{ mt: 2 }}>
      <CardContent>
        <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><DownloadIcon color="primary" />Backup</Typography>
        <Typography variant="body2" color="text.secondary">
          Downloads students, parents, teachers, attendance, dollars, homework, announcements, timetables, complaints and finance into one file.
          Keep a copy in Google Drive each month. The free Firebase plan has no automatic backups.
        </Typography>
        {daysSince != null && daysSince >= 30 && <Alert severity="warning" sx={{ mt: 1.5 }}>Last backup from this device was {daysSince} days ago.</Alert>}
        {lastAt && daysSince < 30 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Last backup from this device: {new Date(lastAt).toLocaleString('en-IN')}</Typography>}
        <FormControlLabel sx={{ mt: 1 }} control={<Checkbox checked={includeChat} onChange={event => setIncludeChat(event.target.checked)} />} label="Include Teachers Live Chat (larger file)" />
        {progress && (
          <>
            <LinearProgress variant="determinate" value={(progress.done / progress.total) * 100} sx={{ mt: 1, borderRadius: 2 }} />
            <Typography variant="caption" color="text.secondary">Reading {progress.name}…</Typography>
          </>
        )}
        <Button variant="contained" startIcon={<DownloadIcon />} onClick={download} disabled={Boolean(progress)} sx={{ mt: 1.5, display: 'flex' }}>
          {progress ? 'Preparing backup…' : 'Download backup'}
        </Button>
        {message && <Alert severity={message.type} sx={{ mt: 2 }} onClose={() => setMessage(null)}>{message.text}</Alert>}
      </CardContent>
    </Card>
  );
}
