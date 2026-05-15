import { Router } from 'express';
import { requireAuth } from '../auth';
import { login, register, verifyEmail, getProfile, updateProfile } from '../controllers/authController';

const authRoutes = Router();

authRoutes.post('/register', register);
authRoutes.post('/login', login);
authRoutes.get('/verify-email', verifyEmail);
authRoutes.get('/profile', requireAuth, getProfile);
authRoutes.patch('/profile', requireAuth, updateProfile);

export default authRoutes;
