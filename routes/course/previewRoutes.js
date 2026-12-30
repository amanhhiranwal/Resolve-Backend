import { Router } from 'express';
import * as courseController from '../../controllers/course/courseController.js';
import { requireSignIn } from '../../middleware/authentication.js';
import { loadProject } from '../../middleware/projectAccess.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

// Mounted at /preview: the course as learners see it, as a page.
export const previewRoutes = Router();
previewRoutes.get('/:id', requireSignIn, loadProject, asyncHandler(courseController.preview));
