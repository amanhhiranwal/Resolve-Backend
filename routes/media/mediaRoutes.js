import { Router } from 'express';
import * as mediaController from '../../controllers/media/mediaController.js';
import { requireSignIn } from '../../middleware/authentication.js';

// Mounted at /media: files used in courses, for people who are signed in.
// Uploading is in routes/course/courseRoutes.js, because a file is always added to a course.
export const mediaRoutes = Router();
mediaRoutes.use(requireSignIn, mediaController.serve);
