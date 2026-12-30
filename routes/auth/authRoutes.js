import { Router } from 'express';
import * as authController from '../../controllers/auth/authController.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const authRoutes = Router();

authRoutes.post('/login', asyncHandler(authController.login));
authRoutes.post('/logout', asyncHandler(authController.logout));
authRoutes.get('/me', asyncHandler(authController.me));
authRoutes.post('/password', asyncHandler(authController.changePassword));
