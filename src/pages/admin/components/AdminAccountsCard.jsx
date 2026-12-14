import React, { useEffect, useState } from 'react';
import { Card, CardContent, Typography, TextField, Button, List, ListItem, ListItemText, IconButton, Alert, Stack, Chip } from '@mui/material';
import { PersonRemoveRounded as RemoveIcon, AdminPanelSettingsRounded as AdminIcon } from '@mui/icons-material';
import { collection, query, where, getDocs, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp } from '../../../services/notifyingFirestore';
import { db } from '../../../config/firebase';

const BUILT_IN = ['gop1@gmail.com', 'premkumartenali@gmail.com'];
const rulesHint = 'This needs the updated Firestore security rules. Ask the developer to deploy them (firebase deploy --only firestore:rules).';

/** Admins manage the admin list here: promote an existing teacher account by email, or remove one. */
export default function AdminAccountsCard({ currentUser }) {
  const [admins, setAdmins] = useState([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => onSnapshot(collection(db, 'admins'), snapshot => {
    setAdmins(snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
  }, () => setMessage({ type: 'info', text: rulesHint })), []);

  const add = async event => {
    event.preventDefault();
    const target = email.trim().toLowerCase();
    if (!target) return;
    setBusy(true);
    setMessage(null);
    try {
      const match = await getDocs(query(collection(db, 'teachers'), where('email', '==', target)));
      if (match.empty) throw new Error('No teacher account uses that email. They must sign up as a teacher first.');
      const teacher = match.docs[0];
      const uid = teacher.data().uid || teacher.id;
      await setDoc(doc(db, 'admins', uid), { uid, name: teacher.data().name || target, email: target, addedBy: currentUser?.uid || '', addedAt: serverTimestamp() });
      setEmail('');
      setMessage({ type: 'success', text: `${teacher.data().name || target} is now an admin. They need to sign out and back in.` });
    } catch (error) {
      setMessage({ type: 'error', text: error.code === 'permission-denied' ? rulesHint : error.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async admin => {
    if (!window.confirm(`Remove admin access for ${admin.name || admin.email}?`)) return;
    try { await deleteDoc(doc(db, 'admins', admin.id)); }
    catch (error) { setMessage({ type: 'error', text: error.code === 'permission-denied' ? rulesHint : error.message }); }
  };

  return (
    <Card sx={{ mt: 2 }}>
      <CardContent>
        <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><AdminIcon color="primary" />Admins</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Give a teacher full admin access. They keep their teacher account and see the admin dashboard after signing in again.
        </Typography>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
          {BUILT_IN.map(item => <Chip key={item} size="small" label={`${item} (built in)`} />)}
        </Stack>
        <List dense disablePadding>
          {admins.map(admin => (
            <ListItem key={admin.id} disableGutters secondaryAction={admin.id !== currentUser?.uid && (
              <IconButton edge="end" aria-label={`Remove ${admin.name || admin.email}`} onClick={() => remove(admin)}><RemoveIcon /></IconButton>
            )}>
              <ListItemText primary={admin.name || admin.email} secondary={admin.email} />
            </ListItem>
          ))}
        </List>
        <Stack component="form" onSubmit={add} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1 }}>
          <TextField size="small" type="email" label="Teacher's email" value={email} onChange={event => setEmail(event.target.value)} fullWidth />
          <Button type="submit" variant="contained" disabled={busy || !email.trim()}>Make admin</Button>
        </Stack>
        {message && <Alert severity={message.type} sx={{ mt: 2 }} onClose={() => setMessage(null)}>{message.text}</Alert>}
      </CardContent>
    </Card>
  );
}
