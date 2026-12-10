import SchoolLoader from '../../../components/SchoolLoader';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AppBar,
  Toolbar,
  Box,
  Paper,
  Typography,
  Button,
  Card,
  CardContent,
  TextField,
  Chip,
  Alert,
  Grid,
  Container,
  IconButton,
  Avatar,
  MenuItem,
  InputAdornment,
  Fade,
  Grow,
  Divider,
  useTheme
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  PersonOff as AbsentIcon,
  LocationOn as PlaceIcon,
  Class as ClassIcon,
  Event as DateIcon,
  Phone as PhoneIcon,
  PictureAsPdf as PdfIcon,
  Image as ImageIcon
} from '@mui/icons-material';
import {
  collection,
  query,
  orderBy,
  onSnapshot
} from '../../../services/studentData';
import { format } from 'date-fns';
import { db } from '../../../config/firebase';
import { handleBackNavigation } from '../../../utils/navigation';
import {
  downloadAbsentStudentsPdf,
  downloadAbsentStudentsImageAll,
  downloadAbsentStudentsImagesByPlace
} from '../../../utils/absentStudentsExport';
import { placeLabel } from '../../../utils/places';

const AbsentStudentsPage = () => {
  const navigate = useNavigate();
  
  const handleBack = () => {
    handleBackNavigation(navigate);
  };
  
  const [allStudents, setAllStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exportLoading, setExportLoading] = useState(null);
  const [selectedClass, setSelectedClass] = useState('All');
  const [selectedPlace, setSelectedPlace] = useState('All');
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const getStudentDocPhone = (student) => {
    const value =
      student.parentPhone ||
      student.mobileNumber ||
      student.phone ||
      student.phoneNumber ||
      student.contactNumber ||
      student.parentContact ||
      student.fatherPhone ||
      student.motherPhone ||
      '';
    return String(value).trim();
  };

  const getParentPhone = (student) => {
    const fromStudent = getStudentDocPhone(student);
    const value = fromStudent || '';
    return String(value).trim();
  };

  const openDialer = (rawPhone) => {
    const sanitized = rawPhone.replace(/[^\d+]/g, '');
    if (!sanitized) return;
    window.open(`tel:${sanitized}`, '_self');
  };

  const classOptions = ['All', 'Beginner', 'Primary', 'Secondary'];
  const placeOptions = ['All', 'Kandrika', 'Krishna Lanka', 'Gandhiji Conly', 'Other'];

  useEffect(() => {
    const studentsQuery = query(collection(db, 'students'), orderBy('studentId'));
    const unsubscribe = onSnapshot(studentsQuery, (snapshot) => {
      setAllStudents(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    }, (error) => {
      console.error('Error fetching absent students:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const students = useMemo(() => {
    let studentsData = [...allStudents];

    if (selectedClass !== 'All') {
      studentsData = studentsData.filter((s) => s.classType === selectedClass);
    }

    if (selectedPlace !== 'All') {
      if (selectedPlace === 'Other') {
        studentsData = studentsData.filter((s) => {
          const loc = s.location || s.place || '';
          return !['Kandrika', 'Krishna Lanka', 'Gandhiji Conly'].includes(loc);
        });
      } else {
        studentsData = studentsData.filter((s) => {
          const loc = s.location || s.place || '';
          return loc === selectedPlace;
        });
      }
    }

    return studentsData.filter((student) => {
      const absentDates = student.absentDates || [];
      return absentDates.some((date) => date && date.startsWith(selectedDate));
    });
  }, [allStudents, selectedClass, selectedPlace, selectedDate]);

  const exportParams = {
    students: allStudents,
    selectedDate,
    selectedClass,
    selectedPlace
  };

  const runExport = async (type, fn) => {
    setExportLoading(type);
    try {
      await fn(exportParams);
    } catch (err) {
      console.error(`${type} export failed:`, err);
      alert(`Could not download ${type}. Please try again.`);
    } finally {
      setExportLoading(null);
    }
  };

  const handleDownloadPdf = () => runExport('pdf', async (p) => downloadAbsentStudentsPdf(p));
  const handleDownloadImage = () => runExport('image', async (p) => downloadAbsentStudentsImageAll(p));
  const handleDownloadImagesByPlace = () =>
    runExport('images', async (p) => downloadAbsentStudentsImagesByPlace(p));

  return (
    <Box 
      sx={{ 
        display: 'flex', 
        flexDirection: 'column', 
        minHeight: '100vh', 
        // Red/Rose Gradient for "Absent/Alert" context
        background: 'linear-gradient(135deg, #FFF5F5 0%, #FFEBEE 100%)',
      }}
    >
      
      {/* 1. Glass Header (Sticky) */}
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'rgba(255, 255, 255, 0.92)',
          backgroundImage: 'none',
          borderBottom: `1px solid rgba(0,0,0,0.08)`,
          backdropFilter: 'blur(22px)',
          zIndex: 1000
        }}
      >
        <Toolbar sx={{ py: 1, px: { xs: 1, sm: 2 } }}>
           <IconButton onClick={handleBack} sx={{ mr: 1, color: '#000', bgcolor: 'rgba(0,0,0,0.04)' }}>
              <BackIcon />
            </IconButton>
            <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: '900', color: '#000', letterSpacing: '-0.03em', fontSize: { xs: '1.1rem', sm: '1.25rem' } }}>
              Absent List
            </Typography>
            <Chip 
              icon={<AbsentIcon style={{ color: 'white' }} />} 
              label={`${students.length} Absent`} 
              size="small"
              sx={{ bgcolor: '#d32f2f', color: 'white', fontWeight: 'bold' }} 
            />
        </Toolbar>
      </AppBar>

      {/* Main Page Content */}
      <Container maxWidth="lg" sx={{ pt: 3, pb: 12 }}>
          {/* Scrollable Filters */}
          <Box className="hide-scrollbar" sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 2, mb: 1, '&::-webkit-scrollbar': { display: 'none' } }}>
            <TextField
              type="date"
              size="small"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              sx={{ minWidth: 150, flexShrink: 0, bgcolor: 'white', borderRadius: 1 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><DateIcon fontSize="small" color="error" /></InputAdornment>
              }}
            />
            
            <TextField
              select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              size="small"
              sx={{ minWidth: 130, flexShrink: 0, bgcolor: 'white', borderRadius: 1 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><ClassIcon fontSize="small" color="action" /></InputAdornment>
              }}
            >
              {classOptions.map(opt => <MenuItem key={opt} value={opt}>{placeLabel(opt)}</MenuItem>)}
            </TextField>

            <TextField
              select
              value={selectedPlace}
              onChange={(e) => setSelectedPlace(e.target.value)}
              size="small"
              sx={{ minWidth: 150, flexShrink: 0, bgcolor: 'white', borderRadius: 1 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><PlaceIcon fontSize="small" color="action" /></InputAdornment>
              }}
            >
              {placeOptions.map(opt => <MenuItem key={opt} value={opt}>{placeLabel(opt)}</MenuItem>)}
            </TextField>

            <Button
              variant="contained"
              color="error"
              size="small"
              startIcon={exportLoading === 'pdf' ? <SchoolLoader inline /> : <PdfIcon />}
              onClick={handleDownloadPdf}
              disabled={!!exportLoading || loading}
              sx={{ flexShrink: 0, borderRadius: 1, textTransform: 'none', fontWeight: 'bold', px: 1.5 }}
            >
              PDF
            </Button>
            <Button
              variant="outlined"
              color="error"
              size="small"
              startIcon={exportLoading === 'image' ? <SchoolLoader /> : <ImageIcon />}
              onClick={handleDownloadImage}
              disabled={!!exportLoading || loading}
              sx={{ flexShrink: 0, borderRadius: 1, textTransform: 'none', fontWeight: 'bold', px: 1.5, bgcolor: 'white' }}
            >
              Image
            </Button>
            <Button
              variant="outlined"
              color="error"
              size="small"
              startIcon={exportLoading === 'images' ? <SchoolLoader /> : <ImageIcon />}
              onClick={handleDownloadImagesByPlace}
              disabled={!!exportLoading || loading}
              sx={{ flexShrink: 0, borderRadius: 1, textTransform: 'none', fontWeight: 'bold', px: 1.5, bgcolor: 'white' }}
            >
              Images (by place)
            </Button>
          </Box>

      {/* 2. Content Grid */}
        {loading ? (
          <Box display="flex" justifyContent="center" py={8}>
            <SchoolLoader />
          </Box>
        ) : students.length === 0 ? (
          <Fade in={true}>
            <Box display="flex" flexDirection="column" alignItems="center" mt={6} sx={{ opacity: 0.7 }}>
              <AbsentIcon sx={{ fontSize: 60, color: 'text.disabled', mb: 2 }} />
              <Typography variant="h6" color="text.secondary">No students absent.</Typography>
              <Typography variant="body2" color="text.secondary">Check the date or change filters.</Typography>
            </Box>
          </Fade>
        ) : (
          <Grid container spacing={2}>
            {students.map((student, index) => (
              <Grid item xs={12} sm={6} md={4} key={student.id}>
                <Grow in={true} timeout={index * 100 + 300}>
                  <Card 
                    elevation={0}
                    sx={{ 
                      borderRadius: 3,
                      border: '1px solid',
                      borderColor: 'error.light', // Red border for alert context
                      bgcolor: 'white',
                      transition: 'transform 0.2s',
                      '&:hover': { transform: 'translateY(-4px)', boxShadow: 4 }
                    }}
                  >
                    <CardContent sx={{ p: 2 }}>
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                        
                        {/* Student Info */}
                        <Box sx={{ display: 'flex', gap: 2 }}>
                          <Avatar 
                            sx={{ 
                              bgcolor: 'error.50', 
                              color: 'error.main', 
                              width: 50, 
                              height: 50,
                              fontWeight: 'bold',
                              border: '1px solid',
                              borderColor: 'error.main'
                            }}
                          >
                            {student.name ? student.name.charAt(0) : '?'}
                          </Avatar>
                          <Box>
                            <Typography variant="h6" fontWeight="bold" lineHeight={1.2}>
                              {student.name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                              {student.studentId}
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                                <Chip 
                                    label={student.classType} 
                                    size="small" 
                                    sx={{ height: 20, fontSize: '0.65rem', bgcolor: 'grey.100' }} 
                                />
                                <Chip 
                                    icon={<PlaceIcon style={{ fontSize: 12 }} />}
                                    label={placeLabel(student.location || student.place) || 'Unknown'} 
                                    size="small" 
                                    sx={{ height: 20, fontSize: '0.65rem', bgcolor: 'grey.100' }} 
                                />
                            </Box>
                          </Box>
                        </Box>
                      </Box>

                      <Divider sx={{ my: 2 }} />

                      {/* Actions */}
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="error.main" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center' }}>
                            <AbsentIcon fontSize="small" sx={{ mr: 0.5 }} /> ABSENT
                        </Typography>
                        
                        <Box sx={{ textAlign: 'right' }}>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                            Parent Number
                          </Typography>
                          <Typography variant="body2" fontWeight="bold" sx={{ mb: 1 }}>
                            {getParentPhone(student) || 'Not available'}
                          </Typography>
                          {getStudentDocPhone(student) && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              Student record: {getStudentDocPhone(student)}
                            </Typography>
                          )}
                          <Button 
                              variant="outlined" 
                              color="error" 
                              size="small" 
                              startIcon={<PhoneIcon />}
                              disabled={!getParentPhone(student)}
                              onClick={() => {
                                  const phoneNum = getParentPhone(student);
                                  if (phoneNum) {
                                      openDialer(phoneNum);
                                  } else {
                                      alert(`No phone number recorded for ${student.name}'s parent.`);
                                  }
                              }}
                              sx={{ borderRadius: 2, textTransform: 'none' }}
                          >
                              Call Parent
                          </Button>
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                </Grow>
              </Grid>
            ))}
          </Grid>
        )}
      </Container>
    </Box>
  );
};

export default AbsentStudentsPage;