import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, Paper, Skeleton, Typography } from '@mui/material';
import { CampaignRounded, VerifiedUserRounded, WhatsApp, CalendarTodayRounded, AttachMoneyRounded, FeedbackRounded, PeopleRounded, BarChartRounded, TollRounded, EmojiEventsOutlined } from '@mui/icons-material';
import { collection, query, orderBy, onSnapshot } from '../../../services/studentData';
import { db } from '../../../config/firebase';
import { getDashboardAttendanceStats } from '../../../utils/dashboardAttendance';
import { rewardBalance } from '../../../utils/rewards';
import PodiumSection from '../../../components/PodiumSection';
import SchoolLoader from '../../../components/SchoolLoader';
import ActionGrid from '../../../components/ActionGrid';
import SchoolArtwork from '../../../components/SchoolArtwork';
import CountUp from '../../../components/CountUp';
import NotificationSetupCard from '../../../components/NotificationSetupCard';
import { useAuth } from '../../../contexts/AuthContext';

export default function AdminHomeTab() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setError(''); setLoading(true);
    return onSnapshot(collection(db, 'students'), snapshot => {
      setStudents(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    }, () => { setError('Could not load the dashboard. Check your connection and try again.'); setLoading(false); });
  }, [retry]);
  const overview = useMemo(() => {
    const ranked = students.map(student => ({ ...student, dollars: rewardBalance(student) })).sort((a, b) => b.dollars - a.dollars);
    return { ...getDashboardAttendanceStats(students), totalStudents: students.length, totalDollars: ranked.reduce((sum, student) => sum + student.dollars, 0), top: ranked.slice(0, 3) };
  }, [students]);
  const actions = [
    ['Broadcast', 'Send announcements', <CampaignRounded />, '#A18CD1', '#e9dcff', '/admin/notifications'],
    ['Complaints', 'Parent issues', <FeedbackRounded />, '#7F7FD5', '#dce6ff', '/admin/complaints'],
    ['Verify Teachers', 'Manage approvals', <VerifiedUserRounded />, '#419be9', '#d4f0ff', '/admin/verify-teachers'],
    ['Teachers Live Chat', 'Text, photos & voice notes', <WhatsApp />, '#4bae73', '#dff4e8', '/teacher/messaging'],
    ['Timetable', 'Sunday schedules', <CalendarTodayRounded />, '#d0785c', '#ffecd5', '/admin/timetable'],
    ['Give Dollars', 'Student rewards', <AttachMoneyRounded />, '#dc726e', '#ffdddd', '/teacher/dollars-giving'],
  ].map(([title, subtitle, icon, colorStart, colorEnd, path]) => ({ title, subtitle, icon, colorStart, colorEnd, onClick: () => navigate(path) }));
  if (error) return <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>Retry</Button>}>{error}</Alert>;
  if (loading) return <SchoolLoader role="admin" />;
  return <section className="admin-home admin-overview-layout" aria-label="School overview">
    <NotificationSetupCard currentUser={currentUser} />
    <Paper className="sunday-overview">
      <div className="sunday-attendance">
        <div><Typography fontWeight={750}>Sunday Attendance</Typography><Typography variant="body2">{overview.dateLabel}</Typography><Typography className="attendance-present"><strong><CountUp value={overview.todayPresentCount} /></strong> Present</Typography><Typography variant="body2"><CountUp value={overview.todayAbsentCount} /> Absent</Typography></div>
        <div className="attendance-ring" style={{ '--progress': overview.attendancePercentage }} role="img" aria-label={`${overview.attendancePercentage}% attendance`}><strong><CountUp value={overview.attendancePercentage} suffix="%" /></strong></div>
      </div>
      <div className="sunday-mini-stats">
        <div><PeopleRounded /><span>Total Students<strong><CountUp value={overview.totalStudents} /></strong></span></div>
        <div><BarChartRounded /><span>Attendance Rate<strong><CountUp value={overview.attendancePercentage} suffix="%" /></strong></span></div>
      </div>
    </Paper>
    {overview.top.length > 0 ? <PodiumSection topStudents={overview.top} /> : <Alert severity="info" sx={{ mb: 3 }}>Add your first student to start tracking attendance and rewards.</Alert>}
    <div className="admin-quick-heading">
      <Typography component="h2" variant="h5"><span aria-hidden="true">⚡</span> Quick Actions</Typography>
    </div>
    <ActionGrid actions={actions} />
    <div className="admin-stats">
      {[
        ['Total Students', overview.totalStudents.toLocaleString(), <PeopleRounded />],
        ['Attendance Rate', `${overview.attendancePercentage}%`, <BarChartRounded />],
        ['Total Dollars Given', `$${overview.totalDollars.toLocaleString()}`, <TollRounded />],
      ].map(([label, value, icon], index) => <Paper key={label} className="admin-stat" data-tone={index}><div className="admin-stat-icon">{icon}</div><div><Typography color="text.secondary" sx={{ fontSize: '.875rem' }}>{label}</Typography><Typography className="school-stat-number" sx={{ lineHeight: 1.25, fontWeight: 900 }}>{value}</Typography></div>{index === 0 && <SchoolArtwork name="books" className="stat-books" />}</Paper>)}
    </div>
    <div className="admin-attendance-line"><span>{overview.dateLabel || 'Sunday attendance'}</span><Chip size="small" color="success" variant="outlined" label={`${overview.todayPresentCount} Present`} /><Chip size="small" variant="outlined" label={`${overview.todayAbsentCount} Absent`} /><Button size="small" onClick={() => navigate('/teacher/attendance-summary')}>View summary</Button></div>
  </section>;
}
