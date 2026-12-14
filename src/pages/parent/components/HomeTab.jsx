import SchoolLoader from '../../../components/SchoolLoader';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Typography, Box } from '@mui/material';
import {
  CampaignOutlined as NewsIcon, ChevronRightRounded as ChevronIcon, PersonSearchRounded as ChildIcon,
  MenuBookRounded as HomeworkIcon, EmojiEventsRounded as TrophyIcon, SupportAgentRounded as HelpIcon,
  CheckCircleRounded as PresentIcon, CancelRounded as AbsentIcon, EventRounded as CalendarIcon,
  LocalFireDepartmentRounded as FireIcon, PaidRounded as DollarIcon, ShowChartRounded as RateIcon,
} from '@mui/icons-material';
import { parentAttendance, parentRewards, activityDate } from '../../../utils/parentActivity';
import ParentHistoryDialog from './ParentHistoryDialog';
import ParentAnnouncements from './ParentAnnouncements';
import { tParent } from '../../../utils/parentI18n';
import { placeLabel } from '../../../utils/places';
import CountUp from '../../../components/CountUp';
import NotificationSetupCard from '../../../components/NotificationSetupCard';

const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');

const HomeTab = ({ student, parentUser, parentLang = 'te' }) => {
  const te = parentLang === 'te';
  const label = (en, telugu) => (te ? telugu : en);
  const locale = te ? 'te-IN' : 'en-IN';
  const [history, setHistory] = useState(null);

  if (!student) {
    return (
      <Box p={4} textAlign="center">
        <Typography variant="h6" color="text.secondary">{label('Loading student details…', 'విద్యార్థి వివరాలు లోడ్ అవుతున్నాయి…')}</Typography>
        <SchoolLoader />
      </Box>
    );
  }

  const records = parentAttendance(student);
  const rewards = parentRewards(student);
  const present = records.filter(record => record.status === 'present').length;
  const absent = records.filter(record => record.status === 'absent').length;
  const total = present + absent;
  const rate = total ? Math.round((present / total) * 100) : 0;
  const latest = records[0];
  const latestDate = activityDate(latest?.date);
  const recentSundays = records.slice(0, 8).reverse();
  const place = placeLabel(student.location || student.place);
  const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const shortFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return label('Good morning', 'శుభోదయం');
    if (hour < 17) return label('Good afternoon', 'శుభ మధ్యాహ్నం');
    return label('Good evening', 'శుభ సాయంత్రం');
  })();

  const shortcuts = [
    { to: '/parent/child', icon: <ChildIcon />, title: label('Child details', 'పిల్లల వివరాలు'), note: label('Profile & records', 'ప్రొఫైల్ & రికార్డులు'), tone: 'violet' },
    { to: '/parent/dashboard?tab=homework', icon: <HomeworkIcon />, title: label('Homework', 'హోమ్‌వర్క్'), note: label('This week', 'ఈ వారం'), tone: 'blue' },
    { to: '/parent/dashboard?tab=leaderboard', icon: <TrophyIcon />, title: label('Leaderboard', 'ర్యాంకులు'), note: label('See the top stars', 'టాప్ విద్యార్థులు'), tone: 'amber' },
    { to: '/parent/complaints', icon: <HelpIcon />, title: tParent(parentLang, 'complaints'), note: tParent(parentLang, 'raiseNow'), tone: 'rose' },
  ];

  return (
    <div className="ph">
      {/* Child card */}
      <section className="ph-hero">
        <p className="ph-greeting">{greeting} 👋</p>
        <div className="ph-child">
          <div className="ph-avatar" aria-hidden="true">{initials(student.name)}</div>
          <div className="ph-child-text">
            <h1>{student.name}</h1>
            <p>{[student.classType, place].filter(Boolean).join(' · ')}</p>
            {student.studentId && <span className="ph-id">ID {student.studentId}</span>}
          </div>
        </div>
        <div className="ph-stats">
          <button type="button" onClick={() => setHistory('attendance')} aria-label={label('Open attendance history', 'హాజరు చరిత్ర చూడండి')}>
            <span className="ph-ring" style={{ '--rate': `${rate}%` }}><b><CountUp value={rate} suffix="%" /></b></span>
            <small><RateIcon />{label('Attendance', 'హాజరు')}</small>
          </button>
          <button type="button" onClick={() => setHistory('points')} aria-label={label('Open dollar history', 'డాలర్ చరిత్ర చూడండి')}>
            <strong><CountUp value={student.dollarPoints || 0} prefix="$" /></strong>
            <small><DollarIcon />{label('Dollars', 'డాలర్లు')}</small>
          </button>
          <button type="button" onClick={() => setHistory('attendance')} aria-label={label('Open attendance history', 'హాజరు చరిత్ర చూడండి')}>
            <strong><CountUp value={student.currentStreak || 0} /></strong>
            <small><FireIcon />{label('Sunday streak', 'వరుస ఆదివారాలు')}</small>
          </button>
        </div>
      </section>

      <NotificationSetupCard currentUser={parentUser} lang={te ? 'te' : 'en'} />

      {/* Last Sunday */}
      <button type="button" className={`ph-card ph-last ${latest ? `is-${latest.status}` : ''}`} onClick={() => setHistory('attendance')}>
        <span className="ph-last-icon" aria-hidden="true">{latest?.status === 'absent' ? <AbsentIcon /> : latest ? <PresentIcon /> : <CalendarIcon />}</span>
        <span className="ph-last-text">
          <small>{label('Last Sunday School', 'గత ఆదివారం తరగతి')}</small>
          <b>{latest ? (latest.status === 'present' ? label('Present', 'హాజరయ్యారు') : label('Absent', 'గైర్హాజరు')) : label('No attendance yet', 'ఇంకా హాజరు లేదు')}</b>
          {latestDate && <em>{dayFormat.format(latestDate)}</em>}
        </span>
        <ChevronIcon className="ph-chevron" />
      </button>

      {recentSundays.length > 0 && (
        <section className="ph-card ph-timeline" aria-label={label('Recent attendance', 'ఇటీవలి హాజరు')}>
          <div className="ph-section-head">
            <h2>{label('Recent Sundays', 'ఇటీవలి ఆదివారాలు')}</h2>
            <span>{label(`${present} present · ${absent} absent`, `${present} హాజరు · ${absent} గైర్హాజరు`)}</span>
          </div>
          <ol>
            {recentSundays.map(record => {
              const date = activityDate(record.date);
              return (
                <li key={record.date} className={`is-${record.status}`} title={date ? dayFormat.format(date) : record.date}>
                  <i aria-hidden="true">{record.status === 'present' ? '✓' : '✕'}</i>
                  <span>{date ? shortFormat.format(date) : record.date}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Shortcuts */}
      <nav className="ph-shortcuts" aria-label={label('Shortcuts', 'షార్ట్‌కట్‌లు')}>
        {shortcuts.map(item => (
          <Link key={item.to} to={item.to} className={`ph-shortcut tone-${item.tone}`}>
            <span className="ph-shortcut-icon" aria-hidden="true">{item.icon}</span>
            <b>{item.title}</b>
            <small>{item.note}</small>
          </Link>
        ))}
      </nav>

      {/* Recent dollars */}
      <section className="ph-card">
        <div className="ph-section-head">
          <h2>{label('Recent dollars', 'ఇటీవలి డాలర్లు')}</h2>
          {rewards.length > 0 && <button type="button" className="ph-link" onClick={() => setHistory('points')}>{label('View all', 'అన్నీ చూడండి')}</button>}
        </div>
        {rewards.length === 0 ? (
          <p className="ph-empty">{label('No dollars yet. They will appear here when a teacher gives them.', 'ఇంకా డాలర్లు లేవు. టీచర్ ఇచ్చినప్పుడు ఇక్కడ కనిపిస్తాయి.')}</p>
        ) : (
          <ul className="ph-rewards">
            {rewards.slice(0, 3).map((reward, index) => {
              const date = activityDate(reward.date);
              const amount = Number(reward.dollars) || 0;
              return (
                <li key={`${reward.date}-${index}`}>
                  <span className={`ph-amount ${amount < 0 ? 'is-minus' : ''}`}>{amount > 0 ? '+' : ''}{amount}</span>
                  <span className="ph-reward-text">
                    <b>{reward.reason || label('Reward', 'బహుమతి')}</b>
                    <small>{[date && shortFormat.format(date), reward.teacher].filter(Boolean).join(' · ')}</small>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Announcements */}
      <section className="ph-updates">
        <div className="ph-section-head">
          <h2><NewsIcon />{label('Announcements', 'ప్రకటనలు')}</h2>
          <Link className="ph-link" to="/parent/notifications">{label('View all', 'అన్నీ చూడండి')}</Link>
        </div>
        <ParentAnnouncements parentLang={parentLang} maximum={5} />
      </section>

      {history && <ParentHistoryDialog kind={history} rewards={rewards} records={records} parentLang={parentLang} onClose={() => setHistory(null)} />}
    </div>
  );
};

export default HomeTab;
