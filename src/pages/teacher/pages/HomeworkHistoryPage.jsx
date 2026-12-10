import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, Container, Paper, Typography, IconButton, TextField, MenuItem, Chip, Stack, Alert,
  InputAdornment, Card, CardContent, Grid,
} from '@mui/material';
import {
  ArrowBack as BackIcon, Search as SearchIcon, Class as ClassIcon, Place as PlaceIcon,
  Person as PersonIcon, Event as DateIcon, HistoryEdu as HistoryIcon,
} from '@mui/icons-material';
import { format } from 'date-fns';
import SchoolLoader from '../../../components/SchoolLoader';
import { collection, query, orderBy, onSnapshot } from '../../../services/notifyingFirestore';
import { db } from '../../../config/firebase';
import { useAuth } from '../../../contexts/AuthContext';
import { handleBackNavigation } from '../../../utils/navigation';
import { placeLabel } from '../../../utils/places';
import { homeworkAssignedAt, homeworkExpiresAt, isHomeworkCurrent } from '../../../utils/homeworkWindow';

const CLASSES = ['All', 'Beginner', 'Primary', 'Secondary'];
const PLACES = ['All', 'Kandrika', 'Krishna Lanka', 'Gandhiji Conly', 'Other'];
const KNOWN_PLACES = PLACES.slice(1, -1);
const norm = value => String(value || '').trim().toLowerCase();

// Homework set for "All classes" / "All locations" belongs to every class and place.
const matchesClass = (homework, selected) => selected === 'All' || !homework.classType || norm(homework.classType) === 'all' || norm(homework.classType) === norm(selected);
const matchesPlace = (homework, selected) => {
  if (selected === 'All') return true;
  const place = norm(homework.place);
  if (!place || place === 'all') return true;
  if (selected === 'Other') return !KNOWN_PLACES.some(known => norm(known) === place);
  return place === norm(selected);
};

const HomeworkHistoryPage = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  // Filters live in the URL so Back from another page restores them.
  const [params, setParams] = useSearchParams();
  const selectedClass = CLASSES.includes(params.get('class')) ? params.get('class') : 'All';
  const selectedPlace = PLACES.includes(params.get('place')) ? params.get('place') : 'All';
  const search = params.get('q') || '';
  const setFilter = (key, value) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (!value || value === 'All') next.delete(key); else next.set(key, value);
    return next;
  }, { replace: true });

  const [homeworks, setHomeworks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => onSnapshot(query(collection(db, 'homeworks'), orderBy('createdAt', 'desc')), snapshot => {
    setHomeworks(snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
    setLoading(false);
    setError('');
  }, () => { setError('Could not load homework history. Check your connection and try again.'); setLoading(false); }), []);

  const filtered = useMemo(() => {
    const term = norm(search);
    return homeworks.filter(homework => matchesClass(homework, selectedClass) && matchesPlace(homework, selectedPlace) &&
      (!term || [homework.title, homework.description, homework.subject, homework.teacherName].some(field => norm(field).includes(term))));
  }, [homeworks, selectedClass, selectedPlace, search]);

  // Group by the week each assignment ran (its Sunday 10 AM deadline).
  const weeks = useMemo(() => {
    const groups = new Map();
    for (const homework of filtered) {
      const assigned = homeworkAssignedAt(homework);
      const key = assigned ? format(homeworkExpiresAt(assigned), 'yyyy-MM-dd') : 'pending';
      if (!groups.has(key)) groups.set(key, { key, until: assigned ? homeworkExpiresAt(assigned) : null, items: [] });
      groups.get(key).items.push(homework);
    }
    return [...groups.values()];
  }, [filtered]);

  const countBy = (values, matcher) => values.slice(1).map(value => [value, homeworks.filter(homework => matcher(homework, value)).length]);

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f7fa' }}>
      <Paper elevation={0} className="no-motion" sx={{ p: 2, position: 'sticky', top: 0, zIndex: 100, borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
        <Container maxWidth="lg" disableGutters sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <IconButton aria-label="Go back" onClick={() => handleBackNavigation(navigate, currentUser, '/teacher/homework')}><BackIcon /></IconButton>
          <Box>
            <Typography variant="h6" fontWeight={800} sx={{ lineHeight: 1.2 }}>Homework History</Typography>
            <Typography variant="caption" color="text.secondary">Every assignment, by class and location</Typography>
          </Box>
        </Container>
      </Paper>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        <Paper elevation={0} sx={{ p: 2, mb: 3, border: '1px solid', borderColor: 'divider', borderRadius: 3 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <TextField fullWidth size="small" placeholder="Search title, subject or teacher" value={search} onChange={event => setFilter('q', event.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }} />
            </Grid>
            <Grid item xs={6} md={3.5}>
              <TextField select fullWidth size="small" label="Class" value={selectedClass} onChange={event => setFilter('class', event.target.value)}>
                {CLASSES.map(option => <MenuItem key={option} value={option}>{option === 'All' ? 'All classes' : option}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} md={3.5}>
              <TextField select fullWidth size="small" label="Location" value={selectedPlace} onChange={event => setFilter('place', event.target.value)}>
                {PLACES.map(option => <MenuItem key={option} value={option}>{option === 'All' ? 'All locations' : placeLabel(option)}</MenuItem>)}
              </TextField>
            </Grid>
          </Grid>
          {!loading && (
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 2 }}>
              <Chip label={`${filtered.length} shown`} color="primary" size="small" />
              {countBy(CLASSES, matchesClass).map(([value, count]) => (
                <Chip key={value} size="small" variant={selectedClass === value ? 'filled' : 'outlined'} icon={<ClassIcon />} label={`${value}: ${count}`} onClick={() => setFilter('class', selectedClass === value ? 'All' : value)} />
              ))}
              {countBy(PLACES, matchesPlace).map(([value, count]) => (
                <Chip key={value} size="small" variant={selectedPlace === value ? 'filled' : 'outlined'} icon={<PlaceIcon />} label={`${placeLabel(value)}: ${count}`} onClick={() => setFilter('place', selectedPlace === value ? 'All' : value)} />
              ))}
            </Stack>
          )}
        </Paper>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {loading ? <Box display="flex" justifyContent="center" py={8}><SchoolLoader /></Box> : weeks.length === 0 ? (
          <Box textAlign="center" py={8}>
            <HistoryIcon sx={{ fontSize: 56, color: 'text.secondary' }} />
            <Typography variant="h6" sx={{ mt: 1 }}>No homework found</Typography>
            <Typography variant="body2" color="text.secondary">Try another class, location or search.</Typography>
          </Box>
        ) : weeks.map(week => (
          <Box key={week.key} sx={{ mb: 4 }}>
            <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" spacing={1} sx={{ mb: 1.5 }}>
              <Typography variant="subtitle1" fontWeight={800}>
                {week.until ? `Week ending ${format(week.until, 'EEE, d MMM yyyy')}` : 'Just assigned'}
              </Typography>
              {week.until && Date.now() < week.until.getTime() && <Chip size="small" color="success" label="This week" />}
              <Chip size="small" variant="outlined" label={`${week.items.length} homework`} />
            </Stack>
            <Grid container spacing={2}>
              {week.items.map(homework => {
                const assigned = homeworkAssignedAt(homework);
                return (
                  <Grid item xs={12} md={6} lg={4} key={homework.id}>
                    <Card elevation={0} sx={{ height: '100%', borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
                      <CardContent>
                        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                          <Typography variant="subtitle1" fontWeight={800} sx={{ lineHeight: 1.3 }}>{homework.title || 'Homework'}</Typography>
                          <Chip size="small" label={isHomeworkCurrent(homework) ? 'Current' : 'Past'} color={isHomeworkCurrent(homework) ? 'success' : 'default'} />
                        </Stack>
                        {homework.description && <Typography variant="body2" color="text.secondary" sx={{ mt: 1, whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{homework.description}</Typography>}
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.5 }}>
                          {homework.subject && <Chip size="small" label={homework.subject} sx={{ bgcolor: '#ede7ff', color: '#4c2fb0', fontWeight: 700 }} />}
                          <Chip size="small" variant="outlined" icon={<ClassIcon />} label={homework.classType || 'All classes'} />
                          <Chip size="small" variant="outlined" icon={<PlaceIcon />} label={placeLabel(homework.place) || 'All locations'} />
                        </Stack>
                        <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" sx={{ mt: 1.5, color: 'text.secondary' }}>
                          {homework.teacherName && <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><PersonIcon sx={{ fontSize: 16 }} />{homework.teacherName}</Typography>}
                          {assigned && <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><DateIcon sx={{ fontSize: 16 }} />Assigned {format(assigned, 'd MMM yyyy, h:mm a')}</Typography>}
                        </Stack>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          </Box>
        ))}
      </Container>
    </Box>
  );
};

export default HomeworkHistoryPage;
