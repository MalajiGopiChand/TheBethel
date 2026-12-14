import AuthLayout, { AuthPasswordField } from '../../components/AuthLayout';
import SchoolLoader from '../../components/SchoolLoader';
import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Container,
  Box,
  TextField,
  Button,
  Typography,
  Paper,
  Alert,
  Link as MuiLink,
  InputAdornment,
  Avatar,
  Fade
} from '@mui/material';
import {
  Email as EmailIcon,
  Lock as LockIcon,
  AdminPanelSettings as AdminIcon,
  ArrowBack as ArrowBackIcon
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { UserRole } from '../../types';

const AdminLogin = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, logout, error, clearError, currentUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    clearError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redirect if already logged in as admin
  // Admins are the built-in emails plus anyone added in Settings → Admins (role resolved at sign-in).
  const attemptedRef = React.useRef(false);
  useEffect(() => {
    if (currentUser) {
      const isAdmin = currentUser.role === UserRole.ADMIN ||
        currentUser.email === 'gop1@gmail.com' ||
        currentUser.email === 'premkumartenali@gmail.com';
      if (isAdmin) {
        navigate('/admin/dashboard');
      } else if (attemptedRef.current) {
        attemptedRef.current = false;
        setLoading(false);
        logout().finally(() => alert('This account does not have admin access. Use the teacher or parent login instead.'));
      }
    }
  }, [currentUser, navigate, logout]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    clearError();

    try {
      attemptedRef.current = true;
      await login(email.trim().toLowerCase(), password, UserRole.ADMIN);
      // Navigation will happen via useEffect when currentUser updates
    } catch (err) {
      // Error is handled by context
      setLoading(false);
    }
  };

  return (
    <AuthLayout role="admin">
      {error && (
              <Alert severity="error" sx={{ width: '100%', mb: 2, borderRadius: 2 }} onClose={clearError}>
                {error}
              </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit} sx={{ mt: 1, width: '100%' }}>
              <TextField
                margin="normal"
                required
                fullWidth
                id="email"
                label="Email Address"
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailIcon color="action" />
                    </InputAdornment>
                  ),
                }}
                sx={{ mb: 2 }}
              />
              <AuthPasswordField
                margin="normal"
                required
                fullWidth
                name="password"
                label="Password"

                id="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockIcon color="action" />
                    </InputAdornment>
                  ),
                }}
              />

              <Button
                type="submit"
                fullWidth
                variant="contained"
                color="primary"
                size="large"
                sx={{
                  mt: 4,
                  mb: 2,
                  py: 1.5,
                  borderRadius: 2,
                  fontWeight: 'bold',
                  textTransform: 'none',
                  fontSize: '1rem',
                  boxShadow: '0 4px 12px rgba(102, 89, 198, 0.2)',
                  '&:hover': {
                    bgcolor: 'primary.dark',
                  }
                }}
                disabled={loading}
              >
                {loading ? <SchoolLoader inline /> : 'Access Dashboard'}
              </Button>

              <Box textAlign="center" mt={2}>
                <MuiLink
                  component={Link}
                  to="/"
                  variant="body2"
                  sx={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', color: 'text.secondary', '&:hover': { color: 'warning.main' } }}
                >
                  <ArrowBackIcon sx={{ fontSize: 16, mr: 0.5 }} /> Back to Home
                </MuiLink>
              </Box>
            </Box>
    </AuthLayout>
  );
};

export default AdminLogin;
