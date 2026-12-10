import SchoolLoader from '../../../components/SchoolLoader';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, TextField, IconButton, Avatar, Menu, MenuItem, ListItemIcon,
  AppBar, Toolbar, Popover, Alert, Button, Dialog, DialogTitle, DialogContent,
  DialogActions, Fab, Badge, Snackbar,
} from '@mui/material';
import {
  ArrowBack as BackIcon, Send as SendIcon, Edit as EditIcon, DeleteOutline as DeleteIcon,
  Image as ImageIcon, Close as CloseIcon, Mic as MicIcon, EmojiEmotionsOutlined as MoodIcon,
  Reply as ReplyIcon, ContentCopy as CopyIcon, KeyboardArrowDown as DownIcon,
  PlayArrowRounded as PlayIcon, PauseRounded as PauseIcon, Block as BlockIcon,
  Groups as GroupIcon, Download as DownloadIcon, ExpandMore as ChevronIcon,
} from '@mui/icons-material';
import {
  collection, query, orderBy, addDoc, updateDoc, doc, onSnapshot, serverTimestamp, limit,
  setDoc, deleteField, where,
} from '../../../services/notifyingFirestore';
import { chatRetentionCutoff, KEEP_MONTHS } from '../../../../server/chatRetention.js';
import { db } from '../../../config/firebase';
import { useAuth } from '../../../contexts/AuthContext';
import { UserRole } from '../../../types';
import { format, isToday, isYesterday, isSameDay } from 'date-fns';
import { handleBackNavigation } from '../../../utils/navigation';
import EmojiPicker from 'emoji-picker-react';

const GLOBAL_CHAT_ID = 'chat_global_room';
const CHAT_TITLE = 'Teachers Live Chat';
const PAGE_SIZE = 100;
const MAX_VOICE_SECONDS = 120;
// Attachments live inside the Firestore message (1 MB document limit), so keep them well below it.
const MAX_ATTACHMENT_CHARS = 700_000;
const LONG_PRESS_MS = 450;
const NAME_COLORS = ['#1f7aec', '#c2185b', '#7b1fa2', '#00897b', '#ef6c00', '#5d4037', '#3949ab', '#2e7d32'];

const isAdminUser = user => user?.role === UserRole.ADMIN || ['gop1@gmail.com', 'premkumartenali@gmail.com'].includes(user?.email);
const toDate = timestamp => (timestamp?.toDate ? timestamp.toDate() : timestamp ? new Date(timestamp) : null);
const nameColor = name => NAME_COLORS[[...(name || '?')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % NAME_COLORS.length];
const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const readAsDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Phone photos are several MB; shrink to a chat-sized JPEG that fits in one Firestore document. */
async function compressImage(file) {
  const bitmap = await createImageBitmap(file).catch(async () => {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(url); }
  });
  for (const [maxSide, quality] of [[1600, 0.8], [1280, 0.72], [1024, 0.65], [800, 0.6], [640, 0.55]]) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_ATTACHMENT_CHARS) return dataUrl;
  }
  throw new Error('This photo is too large to send. Try a smaller one.');
}

const messagePreview = message => {
  if (!message) return '';
  if (message.deleted) return 'Deleted message';
  if (message.content) return message.content.slice(0, 120);
  if (message.audioUrl) return '🎤 Voice message';
  if (message.imageUrl) return '📷 Photo';
  return 'Message';
};

/** WhatsApp-style voice note: play/pause, seekable progress and duration. Only one plays at a time. */
const VoiceNote = ({ src, duration, own }) => {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [length, setLength] = useState(duration || 0);

  useEffect(() => {
    const stopOthers = event => { if (event.detail !== audioRef.current) audioRef.current?.pause(); };
    window.addEventListener('chat-audio-play', stopOthers);
    return () => window.removeEventListener('chat-audio-play', stopOthers);
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      window.dispatchEvent(new CustomEvent('chat-audio-play', { detail: audio }));
      audio.play().catch(() => setPlaying(false));
    } else audio.pause();
  };
  const seek = event => {
    const audio = audioRef.current;
    if (!audio || !length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    audio.currentTime = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * length;
  };
  const progress = length ? Math.min(100, (position / length) * 100) : 0;
  const accent = own ? '#1f8f6d' : '#3a8de0';

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: { xs: 220, sm: 260 }, maxWidth: '100%', py: 0.5 }}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setPosition(0); }}
        onTimeUpdate={event => setPosition(event.currentTarget.currentTime)}
        onLoadedMetadata={event => { const d = event.currentTarget.duration; if (Number.isFinite(d) && d > 0) setLength(d); }}
      />
      <IconButton onClick={toggle} aria-label={playing ? 'Pause voice message' : 'Play voice message'} sx={{ bgcolor: accent, color: '#fff', width: 40, height: 40, '&:hover': { bgcolor: accent } }}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </IconButton>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box onClick={seek} role="slider" aria-label="Voice message position" aria-valuemin={0} aria-valuemax={Math.round(length)} aria-valuenow={Math.round(position)} sx={{ height: 18, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
          <Box sx={{ position: 'relative', height: 4, width: '100%', borderRadius: 2, bgcolor: 'rgba(0,0,0,0.15)' }}>
            <Box sx={{ position: 'absolute', inset: 0, width: `${progress}%`, borderRadius: 2, bgcolor: accent }} />
            <Box sx={{ position: 'absolute', top: '50%', left: `${progress}%`, width: 12, height: 12, borderRadius: '50%', bgcolor: accent, translate: '-50% -50%' }} />
          </Box>
        </Box>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
          {clock(playing || position ? position : length)}
        </Typography>
      </Box>
      <MicIcon sx={{ color: accent, fontSize: 20 }} />
    </Box>
  );
};

const MessageBubble = React.memo(({ message, own, showName, onOpenMenu, onOpenImage, onJumpTo, formatTime }) => {
  const pressTimer = useRef(null);
  const bubbleRef = useRef(null);
  const cancelPress = () => { clearTimeout(pressTimer.current); pressTimer.current = null; };
  const startPress = () => {
    cancelPress();
    pressTimer.current = setTimeout(() => { navigator.vibrate?.(15); onOpenMenu(bubbleRef.current, message); }, LONG_PRESS_MS);
  };
  const deleted = message.deleted;

  return (
    <Box id={`msg-${message.id}`} sx={{ display: 'flex', justifyContent: own ? 'flex-end' : 'flex-start', mb: 0.5, px: { xs: 0.5, sm: 2 } }}>
      <Box
        ref={bubbleRef}
        className="chat-bubble no-motion"
        onTouchStart={deleted ? undefined : startPress}
        onTouchEnd={cancelPress}
        onTouchMove={cancelPress}
        onContextMenu={event => { if (deleted) return; event.preventDefault(); onOpenMenu(bubbleRef.current, message); }}
        sx={{
          position: 'relative',
          maxWidth: { xs: '82%', sm: '65%' },
          minWidth: 80,
          px: 1.25,
          pt: showName ? 0.75 : 0.75,
          pb: 0.5,
          borderRadius: '10px',
          borderTopRightRadius: own ? 2 : '10px',
          borderTopLeftRadius: own ? '10px' : 2,
          bgcolor: own ? '#d9fdd3' : '#ffffff',
          color: '#111b21',
          boxShadow: '0 1px 0.5px rgba(11,20,26,0.13)',
          userSelect: 'text',
          WebkitTouchCallout: 'none',
          '&:hover .chat-bubble-menu': { opacity: 1 },
        }}
      >
        {showName && !own && (
          <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, color: nameColor(message.senderName), lineHeight: 1.4 }}>
            {message.senderName || 'Teacher'}
          </Typography>
        )}

        {deleted ? (
          <Typography variant="body2" sx={{ color: '#667781', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: 0.75, pr: 6 }}>
            <BlockIcon sx={{ fontSize: 16 }} />
            {own ? 'You deleted this message' : 'This message was deleted'}
          </Typography>
        ) : (
          <>
            {message.replyTo && (
              <Box
                onClick={() => onJumpTo(message.replyTo.id)}
                sx={{ cursor: 'pointer', borderLeft: `4px solid ${nameColor(message.replyTo.senderName)}`, bgcolor: own ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.04)', borderRadius: '6px', px: 1, py: 0.5, mb: 0.5 }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: nameColor(message.replyTo.senderName), display: 'block' }}>{message.replyTo.senderName}</Typography>
                <Typography variant="caption" sx={{ color: '#667781', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{message.replyTo.preview}</Typography>
              </Box>
            )}
            {message.imageUrl && (
              <Box
                component="img"
                src={message.imageUrl}
                alt="Shared photo"
                loading="lazy"
                onClick={() => onOpenImage(message)}
                sx={{ display: 'block', width: { xs: 240, sm: 300 }, maxWidth: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: '8px', cursor: 'zoom-in', mt: 0.25, mb: message.content ? 0.5 : 0 }}
              />
            )}
            {message.audioUrl && <VoiceNote src={message.audioUrl} duration={message.duration} own={own} />}
            {message.content && (
              <Typography variant="body1" component="div" sx={{ fontSize: '0.95rem', lineHeight: 1.4, wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>
                {message.content}
                {/* Spacer keeps the time from overlapping the last line, as in WhatsApp. */}
                <Box component="span" sx={{ display: 'inline-block', width: message.isEdited ? 96 : 58 }} />
              </Typography>
            )}
          </>
        )}

        <Box sx={{ position: message.content || deleted ? 'absolute' : 'static', right: 8, bottom: 3, display: 'flex', justifyContent: 'flex-end', gap: 0.5, mt: message.content || deleted ? 0 : 0.25 }}>
          {message.isEdited && !deleted && <Typography variant="caption" sx={{ fontSize: '0.68rem', color: '#667781' }}>edited</Typography>}
          <Typography variant="caption" sx={{ fontSize: '0.68rem', color: '#667781' }}>{formatTime(message.timestamp)}</Typography>
        </Box>

        {!deleted && (
          <IconButton
            className="chat-bubble-menu"
            aria-label="Message options"
            size="small"
            onClick={event => onOpenMenu(event.currentTarget, message)}
            sx={{
              position: 'absolute', top: 0, right: 0, p: 0.25, opacity: { xs: 0, md: 0 },
              background: `linear-gradient(to left, ${own ? '#d9fdd3' : '#fff'} 60%, transparent)`,
              borderRadius: '0 10px 0 10px', transition: 'opacity 120ms',
              '@media (hover: none)': { display: 'none' },
            }}
          >
            <ChevronIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
    </Box>
  );
});
MessageBubble.displayName = 'MessageBubble';

const MessagingPage = () => {
  const { currentUser, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const isAdmin = isAdminUser(currentUser);
  const allowed = currentUser?.role === UserRole.TEACHER || isAdmin;

  const [messages, setMessages] = useState([]);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [chatError, setChatError] = useState('');
  const [toast, setToast] = useState('');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [editingMessage, setEditingMessage] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [pendingImage, setPendingImage] = useState(null); // { dataUrl, name }
  const [preparingImage, setPreparingImage] = useState(false);
  const [menu, setMenu] = useState(null); // { anchor, message }
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [viewerImage, setViewerImage] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);

  const sendingRef = useRef(false);
  const listRef = useRef(null);
  const atBottomRef = useRef(true);
  const lastCountRef = useRef(0);
  const fileInputRef = useRef(null);
  const textInputRef = useRef(null);
  const composerRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const recordingStartRef = useRef(0);
  const sendVoiceRef = useRef(false);

  const typingRef = useMemo(() => doc(db, 'chats', GLOBAL_CHAT_ID, 'status', 'typing'), []);

  // Leave cleanly: stop the microphone and clear our typing flag.
  useEffect(() => () => {
    clearInterval(recordingTimerRef.current);
    clearTimeout(typingTimeoutRef.current);
    sendVoiceRef.current = false;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
    if (currentUser?.uid) updateDoc(typingRef, { [currentUser.uid]: deleteField() }).catch(() => {});
  }, [currentUser?.uid, typingRef]);

  useEffect(() => {
    if (!authLoading && !allowed) navigate('/', { replace: true });
  }, [authLoading, allowed, navigate]);

  useEffect(() => {
    if (!currentUser?.uid || !allowed) return undefined;
    return onSnapshot(typingRef, snapshot => {
      const others = Object.entries(snapshot.data() || {}).filter(([uid]) => uid !== currentUser.uid);
      setTypingUsers(Object.fromEntries(others));
    }, () => setTypingUsers({}));
  }, [currentUser?.uid, allowed, typingRef]);

  useEffect(() => {
    if (!currentUser?.uid || !allowed) return undefined;
    // Hide anything past the 3-month window right away; the nightly job then deletes it.
    const messagesQuery = query(collection(db, 'chats', GLOBAL_CHAT_ID, 'messages'), where('timestamp', '>=', chatRetentionCutoff()), orderBy('timestamp', 'desc'), limit(pageSize));
    return onSnapshot(messagesQuery, snapshot => {
      setMessages(snapshot.docs.map(item => ({ id: item.id, ...item.data() })).reverse());
      setHasMore(snapshot.size >= pageSize);
      setChatError('');
      setLoading(false);
    }, () => {
      setChatError('Could not load the chat. Check your connection and try again.');
      setLoading(false);
    });
  }, [currentUser?.uid, allowed, pageSize]);

  const scrollToBottom = useCallback((smooth = false) => {
    const list = listRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    setUnseen(0);
  }, []);

  // Stick to the bottom like WhatsApp; if reading older messages, count new ones instead.
  useEffect(() => {
    const added = messages.length - lastCountRef.current;
    const ownLatest = messages[messages.length - 1]?.senderId === currentUser?.uid;
    if (atBottomRef.current || ownLatest || lastCountRef.current === 0) requestAnimationFrame(() => scrollToBottom());
    else if (added > 0) setUnseen(count => count + added);
    lastCountRef.current = messages.length;
  }, [messages, currentUser?.uid, scrollToBottom]);

  const onScroll = event => {
    const el = event.currentTarget;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    atBottomRef.current = bottom;
    setAtBottom(bottom);
    if (bottom) setUnseen(0);
  };

  const formatTime = useCallback(timestamp => {
    const date = toDate(timestamp);
    return date ? format(date, 'h:mm a') : '';
  }, []);

  const dayLabel = date => (isToday(date) ? 'Today' : isYesterday(date) ? 'Yesterday' : format(date, 'd MMMM yyyy'));

  const handleTyping = event => {
    setMessageText(event.target.value);
    if (!currentUser) return;
    if (!typingTimeoutRef.current) setDoc(typingRef, { [currentUser.uid]: currentUser.name || 'Someone' }, { merge: true }).catch(() => {});
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      updateDoc(typingRef, { [currentUser.uid]: deleteField() }).catch(() => {});
      typingTimeoutRef.current = null;
    }, 2000);
  };

  const replyPayload = () => (replyingTo ? { replyTo: { id: replyingTo.id, senderName: replyingTo.senderName || 'Teacher', preview: messagePreview(replyingTo) } } : {});

  const postMessage = async fields => {
    await addDoc(collection(db, 'chats', GLOBAL_CHAT_ID, 'messages'), {
      senderId: currentUser.uid,
      senderName: currentUser.name || 'Teacher',
      content: '',
      imageUrl: '',
      audioUrl: '',
      timestamp: serverTimestamp(),
      isEdited: false,
      ...replyPayload(),
      ...fields,
    });
    setReplyingTo(null);
    atBottomRef.current = true;
  };

  const handleSend = async () => {
    const text = messageText.trim();
    if (sendingRef.current || isRecording || (!text && !pendingImage) || !currentUser) return;
    if (text.length > 10000) { setChatError('Please keep messages under 10,000 characters.'); return; }
    sendingRef.current = true;
    setSending(true);
    setChatError('');
    try {
      if (editingMessage) {
        if (!text) throw new Error('A message cannot be empty.');
        await updateDoc(doc(db, 'chats', GLOBAL_CHAT_ID, 'messages', editingMessage.id), { content: text, isEdited: true });
        setEditingMessage(null);
      } else {
        await postMessage({ content: text, imageUrl: pendingImage?.dataUrl || '', type: pendingImage ? 'image' : 'text' });
        setPendingImage(null);
      }
      setMessageText('');
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
      updateDoc(typingRef, { [currentUser.uid]: deleteField() }).catch(() => {});
    } catch (error) {
      setChatError(error.message || 'Message not sent. Please try again.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const pickImage = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setChatError('Please choose a photo.'); return; }
    setPreparingImage(true);
    setChatError('');
    try {
      setPendingImage({ dataUrl: await compressImage(file), name: file.name });
      textInputRef.current?.focus();
    } catch (error) {
      setChatError(error.message || 'Could not prepare this photo.');
    } finally {
      setPreparingImage(false);
    }
  };

  const stopTimer = () => { clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; };

  const finishRecording = send => {
    sendVoiceRef.current = send;
    stopTimer();
    setIsRecording(false);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    else streamRef.current?.getTracks().forEach(track => track.stop());
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Voice messages are not supported in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 24000 } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        if (!sendVoiceRef.current) return;
        sendVoiceRef.current = false;
        const seconds = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        try {
          const dataUrl = await readAsDataUrl(new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' }));
          if (dataUrl.length > MAX_ATTACHMENT_CHARS) throw new Error('Voice message is too long. Please record a shorter one.');
          await postMessage({ audioUrl: dataUrl, type: 'audio', duration: seconds });
        } catch (error) {
          setChatError(error.message || 'Voice message not sent. Please try again.');
        }
      };
      recorder.start(250);
      recordingStartRef.current = Date.now();
      setRecordingTime(0);
      setIsRecording(true);
      recordingTimerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setRecordingTime(elapsed);
        if (elapsed >= MAX_VOICE_SECONDS) finishRecording(true);
      }, 250);
    } catch (error) {
      streamRef.current?.getTracks().forEach(track => track.stop());
      setChatError(error.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in your browser settings to send voice messages.' : (error.message || 'Could not start the microphone.'));
    }
  };

  const openMenu = useCallback((anchor, message) => setMenu({ anchor, message }), []);
  const closeMenu = () => setMenu(null);

  const startReply = message => {
    closeMenu();
    setEditingMessage(null);
    setReplyingTo(message);
    textInputRef.current?.focus();
  };
  const startEdit = message => {
    closeMenu();
    setReplyingTo(null);
    setPendingImage(null);
    setEditingMessage(message);
    setMessageText(message.content || '');
    textInputRef.current?.focus();
  };
  const copyText = async message => {
    closeMenu();
    try { await navigator.clipboard.writeText(message.content || ''); setToast('Message copied'); }
    catch { setToast('Could not copy on this device'); }
  };

  // "Delete for everyone": the bubble stays as "This message was deleted", like WhatsApp,
  // and the text/photo/voice data is removed from the database.
  const deleteForEveryone = async message => {
    setConfirmDelete(null);
    try {
      await updateDoc(doc(db, 'chats', GLOBAL_CHAT_ID, 'messages', message.id), {
        deleted: true, deletedBy: currentUser.uid, deletedAt: serverTimestamp(),
        content: '', imageUrl: '', audioUrl: '', replyTo: deleteField(),
      });
      if (editingMessage?.id === message.id) { setEditingMessage(null); setMessageText(''); }
    } catch (error) {
      setChatError(error.message || 'Could not delete this message.');
    }
  };

  const jumpTo = useCallback(id => {
    const target = document.getElementById(`msg-${id}`);
    if (!target) { setToast('That message is older than the loaded history'); return; }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.animate?.([{ backgroundColor: 'rgba(0,168,132,0.18)' }, { backgroundColor: 'transparent' }], { duration: 1200 });
  }, []);

  if (authLoading || loading) {
    return <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh"><SchoolLoader /></Box>;
  }
  if (!allowed) return null;

  const typingNames = Object.values(typingUsers);
  const subtitle = typingNames.length
    ? `${typingNames.slice(0, 2).join(', ')}${typingNames.length > 2 ? ` +${typingNames.length - 2}` : ''} typing…`
    : 'Teachers and admins · tap and hold a message for options';
  const menuMessage = menu?.message;
  const ownMenu = menuMessage?.senderId === currentUser.uid;
  const canSend = Boolean(messageText.trim() || pendingImage);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh', minHeight: 0, bgcolor: '#efeae2' }}>
      <AppBar position="static" elevation={0} className="no-motion" sx={{ bgcolor: '#008069', backgroundImage: 'none', flexShrink: 0 }}>
        <Toolbar sx={{ minHeight: '60px !important', px: { xs: 1, sm: 2 } }}>
          <IconButton aria-label="Go back" edge="start" color="inherit" onClick={() => handleBackNavigation(navigate, currentUser)} sx={{ mr: 0.5 }}>
            <BackIcon />
          </IconButton>
          <Avatar sx={{ mr: 1.5, bgcolor: '#25D366', width: 40, height: 40 }}><GroupIcon /></Avatar>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }} noWrap>{CHAT_TITLE}</Typography>
            <Typography variant="caption" noWrap sx={{ display: 'block', opacity: 0.85, fontStyle: typingNames.length ? 'italic' : 'normal' }}>{subtitle}</Typography>
          </Box>
        </Toolbar>
      </AppBar>

      {chatError && <Alert severity="error" onClose={() => setChatError('')} sx={{ borderRadius: 0, flexShrink: 0 }}>{chatError}</Alert>}

      <Box
        ref={listRef}
        onScroll={onScroll}
        sx={{
          flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', py: 1.5,
          backgroundImage: 'url("/admin-chat-pattern.svg")', backgroundRepeat: 'repeat', backgroundSize: '320px',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1.5, px: 2 }}>
          <Typography sx={{ bgcolor: '#fff8c4', color: '#54656f', fontSize: '0.72rem', px: 1.5, py: 0.5, borderRadius: 2, textAlign: 'center' }}>
            🔒 Messages are kept for {KEEP_MONTHS} months, then removed automatically.
          </Typography>
        </Box>
        {hasMore && (
          <Box sx={{ textAlign: 'center', mb: 1 }}>
            <Button size="small" variant="contained" color="inherit" onClick={() => { atBottomRef.current = false; setPageSize(size => size + PAGE_SIZE); }} sx={{ bgcolor: '#fff', borderRadius: 4, boxShadow: 1, textTransform: 'none' }}>
              Load earlier messages
            </Button>
          </Box>
        )}
        {messages.length === 0 && !chatError && (
          <Box sx={{ textAlign: 'center', mt: 6, px: 3 }}>
            <Typography sx={{ display: 'inline-block', bgcolor: '#fff8c4', borderRadius: 2, px: 2, py: 1, fontSize: '0.85rem', color: '#54656f' }}>
              No messages yet. Say hello to the team 👋
            </Typography>
          </Box>
        )}
        {messages.map((message, index) => {
          const prev = messages[index - 1];
          const date = toDate(message.timestamp);
          const prevDate = toDate(prev?.timestamp);
          const newDay = date && (!prevDate || !isSameDay(date, prevDate));
          const own = message.senderId === currentUser.uid;
          const showName = !own && (newDay || prev?.senderId !== message.senderId);
          return (
            <React.Fragment key={message.id}>
              {newDay && (
                <Box sx={{ display: 'flex', justifyContent: 'center', my: 1.5 }}>
                  <Typography sx={{ bgcolor: '#ffffff', color: '#54656f', fontSize: '0.75rem', px: 1.5, py: 0.5, borderRadius: 2, boxShadow: '0 1px 0.5px rgba(11,20,26,0.13)' }}>{dayLabel(date)}</Typography>
                </Box>
              )}
              {!newDay && prev?.senderId !== message.senderId && <Box sx={{ height: 6 }} />}
              <MessageBubble message={message} own={own} showName={showName} onOpenMenu={openMenu} onOpenImage={setViewerImage} onJumpTo={jumpTo} formatTime={formatTime} />
            </React.Fragment>
          );
        })}
        {typingNames.length > 0 && (
          <Box sx={{ px: { xs: 0.5, sm: 2 }, mt: 0.5 }}>
            <Typography sx={{ display: 'inline-block', bgcolor: '#fff', borderRadius: '10px', px: 1.5, py: 0.75, fontSize: '0.85rem', color: '#00a884', fontStyle: 'italic', boxShadow: '0 1px 0.5px rgba(11,20,26,0.13)' }}>
              {subtitle}
            </Typography>
          </Box>
        )}
      </Box>

      {!atBottom && (
        <Badge badgeContent={unseen} color="success" sx={{ position: 'fixed', right: 18, bottom: 'calc(96px + env(safe-area-inset-bottom))', zIndex: 20 }}>
          <Fab size="small" aria-label="Scroll to latest messages" onClick={() => scrollToBottom(true)} sx={{ bgcolor: '#fff', color: '#54656f', '&:hover': { bgcolor: '#f5f5f5' } }}>
            <DownIcon />
          </Fab>
        </Badge>
      )}

      {/* Composer */}
      <Box ref={composerRef} sx={{ flexShrink: 0, bgcolor: '#f0f2f5', px: { xs: 1, sm: 2 }, pt: 1, pb: 'calc(8px + env(safe-area-inset-bottom))' }}>
        {(replyingTo || editingMessage || pendingImage) && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: '#fff', borderRadius: '10px 10px 0 0', p: 1, mb: '-2px', borderLeft: `4px solid ${editingMessage ? '#00a884' : replyingTo ? nameColor(replyingTo.senderName) : '#53bdeb'}` }}>
            {pendingImage && <Box component="img" src={pendingImage.dataUrl} alt="" sx={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 1 }} />}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: editingMessage ? '#00a884' : replyingTo ? nameColor(replyingTo.senderName) : '#027eb5', display: 'block' }}>
                {editingMessage ? 'Edit message' : replyingTo ? `Replying to ${replyingTo.senderId === currentUser.uid ? 'yourself' : replyingTo.senderName}` : 'Photo ready to send — add a caption'}
              </Typography>
              <Typography variant="body2" noWrap color="text.secondary">
                {editingMessage ? editingMessage.content : replyingTo ? messagePreview(replyingTo) : pendingImage?.name}
              </Typography>
            </Box>
            <IconButton size="small" aria-label="Cancel" onClick={() => { if (editingMessage) setMessageText(''); setEditingMessage(null); setReplyingTo(null); setPendingImage(null); }}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        )}

        <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={pickImage} />

        <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
          {isRecording ? (
            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', gap: 1.5, bgcolor: '#fff', borderRadius: '24px', px: 1, minHeight: 48 }}>
              <IconButton aria-label="Cancel recording" onClick={() => finishRecording(false)} sx={{ color: '#e53935' }}><DeleteIcon /></IconButton>
              <Box className="chat-rec-dot" sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#e53935' }} />
              <Typography sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{clock(recordingTime)}</Typography>
              <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1 }}>Recording… max {MAX_VOICE_SECONDS / 60} min</Typography>
            </Box>
          ) : (
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-end', bgcolor: '#fff', borderRadius: '24px', px: 0.5 }}>
              <IconButton aria-label="Emoji" onClick={() => setShowEmojiPicker(open => !open)} sx={{ color: showEmojiPicker ? '#00a884' : '#54656f', mb: 0.25 }}><MoodIcon /></IconButton>
              <TextField
                inputRef={textInputRef}
                fullWidth
                multiline
                maxRows={5}
                variant="standard"
                placeholder={pendingImage ? 'Add a caption' : 'Message'}
                value={messageText}
                onChange={handleTyping}
                disabled={sending}
                onKeyDown={event => {
                  // Enter sends on computers; on phones Enter adds a new line, like WhatsApp.
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(hover: hover)').matches) {
                    event.preventDefault();
                    handleSend();
                  }
                }}
                InputProps={{ disableUnderline: true, sx: { py: 1.25, fontSize: '0.98rem' } }}
                inputProps={{ 'aria-label': 'Message', maxLength: 10000 }}
              />
              {!editingMessage && (
                <IconButton aria-label="Attach photo" onClick={() => fileInputRef.current?.click()} disabled={preparingImage || sending} sx={{ color: '#54656f', mb: 0.25 }}>
                  {preparingImage ? <SchoolLoader inline /> : <ImageIcon />}
                </IconButton>
              )}
            </Box>
          )}

          <IconButton
            aria-label={isRecording ? 'Send voice message' : canSend || editingMessage ? (editingMessage ? 'Save edit' : 'Send message') : 'Record voice message'}
            onClick={isRecording ? () => finishRecording(true) : canSend || editingMessage ? handleSend : startRecording}
            disabled={sending || preparingImage}
            sx={{ bgcolor: '#00a884', color: '#fff', width: 48, height: 48, flexShrink: 0, '&:hover': { bgcolor: '#008f72' }, '&.Mui-disabled': { bgcolor: '#8fd8c6', color: '#fff' } }}
          >
            {sending ? <SchoolLoader inline /> : editingMessage ? <EditIcon /> : canSend || isRecording ? <SendIcon sx={{ ml: 0.25 }} /> : <MicIcon />}
          </IconButton>
        </Box>
      </Box>

      <Popover
        open={showEmojiPicker}
        anchorEl={composerRef.current}
        onClose={() => setShowEmojiPicker(false)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <EmojiPicker onEmojiClick={emoji => setMessageText(text => text + emoji.emoji)} width={320} height={380} lazyLoadEmojis />
      </Popover>

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={closeMenu} anchorOrigin={{ vertical: 'bottom', horizontal: ownMenu ? 'right' : 'left' }} transformOrigin={{ vertical: 'top', horizontal: ownMenu ? 'right' : 'left' }} PaperProps={{ sx: { borderRadius: 2, minWidth: 180 } }}>
        <MenuItem onClick={() => startReply(menuMessage)}><ListItemIcon><ReplyIcon fontSize="small" /></ListItemIcon>Reply</MenuItem>
        {menuMessage?.content && <MenuItem onClick={() => copyText(menuMessage)}><ListItemIcon><CopyIcon fontSize="small" /></ListItemIcon>Copy</MenuItem>}
        {ownMenu && menuMessage?.content && !menuMessage?.audioUrl && <MenuItem onClick={() => startEdit(menuMessage)}><ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>Edit</MenuItem>}
        {(ownMenu || isAdmin) && (
          <MenuItem onClick={() => { const message = menuMessage; closeMenu(); setConfirmDelete(message); }} sx={{ color: 'error.main' }}>
            <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>Delete for everyone
          </MenuItem>
        )}
      </Menu>

      <Dialog open={Boolean(confirmDelete)} onClose={() => setConfirmDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete message?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            {confirmDelete?.senderId === currentUser.uid ? 'This message will be deleted for everyone in the chat.' : `This deletes ${confirmDelete?.senderName || 'this teacher'}'s message for everyone.`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => deleteForEveryone(confirmDelete)}>Delete for everyone</Button>
        </DialogActions>
      </Dialog>

      <Dialog fullScreen open={Boolean(viewerImage)} onClose={() => setViewerImage(null)} PaperProps={{ sx: { bgcolor: '#0b141a' } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1, color: '#e9edef' }}>
          <IconButton aria-label="Close photo" onClick={() => setViewerImage(null)} sx={{ color: 'inherit' }}><BackIcon /></IconButton>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600 }}>{viewerImage?.senderId === currentUser.uid ? 'You' : viewerImage?.senderName}</Typography>
            <Typography variant="caption" sx={{ opacity: 0.7 }}>{toDate(viewerImage?.timestamp) ? format(toDate(viewerImage.timestamp), 'd MMM yyyy, h:mm a') : ''}</Typography>
          </Box>
          <IconButton aria-label="Download photo" component="a" href={viewerImage?.imageUrl} download={`bethel-chat-${viewerImage?.id || 'photo'}.jpg`} sx={{ color: 'inherit' }}><DownloadIcon /></IconButton>
        </Box>
        <Box onClick={() => setViewerImage(null)} sx={{ flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', p: 1 }}>
          {viewerImage && <Box component="img" src={viewerImage.imageUrl} alt="Shared photo" onClick={event => event.stopPropagation()} sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />}
        </Box>
        {viewerImage?.content && <Typography sx={{ color: '#e9edef', textAlign: 'center', p: 2, whiteSpace: 'pre-wrap' }}>{viewerImage.content}</Typography>}
      </Dialog>

      <Snackbar open={Boolean(toast)} autoHideDuration={2000} onClose={() => setToast('')} message={toast} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Box>
  );
};

export default MessagingPage;
