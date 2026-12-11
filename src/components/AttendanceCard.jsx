import React, { useEffect, useState } from 'react';
import CountUp from './CountUp';
import { Card, Box, Typography, CircularProgress, alpha } from '@mui/material';

const AttendanceCard = ({ data, canEdit }) => {
  // The ring starts empty and fills to today's rate (MUI animates the change).
  // Hooks run before the early return so their order never changes between renders.
  const [ringShown, setRingShown] = useState(0);
  const totalStudents = data?.totalStudents || 0;
  const todayPresentCount = data?.todayPresentCount || 0;
  const todayAbsentCount = data?.todayAbsentCount || 0;
  const attendancePercentage = data?.attendancePercentage || 0;
  const attendanceDateLabel = data?.attendanceDateLabel || '';
  const progress = totalStudents > 0 ? todayPresentCount / totalStudents : 0;

  useEffect(() => {
    const frame = requestAnimationFrame(() => setRingShown(progress * 100));
    return () => cancelAnimationFrame(frame);
  }, [progress]);

  if (!data) {
    return null;
  }

  const gradientColors = canEdit 
    ? ['#4A00E0', '#8E2DE2'] 
    : ['#6B7280', '#9CA3AF'];

  return (
    <Card className="flow-card"
      className="attendance-overview-card"
      sx={{
        width: '100%',
        height: 200,
        borderRadius: 3,
        boxShadow: 10,
        overflow: 'hidden',
        background: `linear-gradient(135deg, ${gradientColors[0]} 0%, ${gradientColors[1]} 100%)`,
        position: 'relative',
        mb: 2
      }}
    >
      {!canEdit && (
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            bgcolor: alpha('#000', 0.1),
            zIndex: 1
          }}
        />
      )}
      
      <Box
        sx={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          p: 3,
          position: 'relative',
          zIndex: 2
        }}
      >
        <Box sx={{ flex: 1 }}>
          <Typography
            variant="h6"
            sx={{
              color: alpha('#fff', 0.8),
              mb: 1
            }}
          >
            Sunday Attendance
          </Typography>
          {attendanceDateLabel && (
            <Typography variant="caption" sx={{ color: alpha('#fff', 0.75), display: 'block', mb: 0.5 }}>
              {attendanceDateLabel}
            </Typography>
          )}
          <Typography
            variant="h3"
            sx={{
              color: '#fff',
              fontWeight: 'bold',
              mb: 0.5
            }}
          >
            <CountUp value={todayPresentCount} /> Present
          </Typography>
          <Typography
            variant="body1"
            sx={{
              color: alpha('#fff', 0.7)
            }}
          >
            <CountUp value={todayAbsentCount} /> Absent
          </Typography>
        </Box>

        <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress
            variant="determinate"
            value={100}
            size={90}
            thickness={8}
            sx={{
              position: 'absolute',
              color: '#d6c3f5',
            }}
          />
          <CircularProgress
            variant="determinate"
            value={ringShown}
            size={90}
            thickness={8}
            sx={{
              color: '#38f4a0',
              position: 'relative',
            }}
          />
          <Box
            sx={{
              position: 'absolute',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Typography
              variant="h6"
              sx={{
                color: '#fff',
                fontWeight: 'bold'
              }}
            >
              <CountUp value={attendancePercentage} suffix="%" />
            </Typography>
            {!canEdit && (
              <Typography
                variant="caption"
                sx={{
                  color: alpha('#fff', 0.7),
                  fontSize: '0.65rem'
                }}
              >
                View Only
              </Typography>
            )}
          </Box>
        </Box>
      </Box>
    </Card>
  );
};

export default AttendanceCard;

