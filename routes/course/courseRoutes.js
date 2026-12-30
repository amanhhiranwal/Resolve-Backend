import { Router } from 'express';
import * as courseController from '../../controllers/course/courseController.js';
import * as mediaController from '../../controllers/media/mediaController.js';
import { requireSignIn } from '../../middleware/authentication.js';
import { loadProject, requireCourseEditor } from '../../middleware/projectAccess.js';
import { receiveFile, requireSpace } from '../../middleware/upload.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

// Mounted at /api/projects.
export const courseRoutes = Router();
courseRoutes.use('/:id', requireSignIn, loadProject);

courseRoutes.get('/:id/course', asyncHandler(courseController.read));
courseRoutes.put('/:id/course', requireCourseEditor, asyncHandler(courseController.save));
courseRoutes.post('/:id/media', requireCourseEditor, requireSpace, receiveFile, asyncHandler(mediaController.upload));
courseRoutes.post('/:id/export', asyncHandler(courseController.download));
