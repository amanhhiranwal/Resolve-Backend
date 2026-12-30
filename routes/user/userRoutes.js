import { Router } from 'express';
import * as userController from '../../controllers/user/userController.js';
import { requireAdmin, requireSignIn } from '../../middleware/authentication.js';
import { requireCourseManager } from '../../middleware/projectAccess.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const userRoutes = Router();

userRoutes.get('/choices', requireSignIn, requireCourseManager, asyncHandler(userController.listChoices));

userRoutes.use(requireAdmin); // everything below is for a Super Admin
userRoutes.get('/', asyncHandler(userController.list));
userRoutes.post('/', asyncHandler(userController.create));
userRoutes.patch('/:id', asyncHandler(userController.update));
userRoutes.delete('/:id', asyncHandler(userController.remove));
userRoutes.post('/:id/password', asyncHandler(userController.resetPassword));
