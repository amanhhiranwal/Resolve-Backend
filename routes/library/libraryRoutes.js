import { Router } from 'express';
import * as libraryController from '../../controllers/library/libraryController.js';
import { requireSignIn } from '../../middleware/authentication.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const libraryRoutes = Router();

libraryRoutes.get('/course-templates', requireSignIn, asyncHandler(libraryController.listCourseTemplates));

libraryRoutes.get('/saved-blocks', requireSignIn, asyncHandler(libraryController.listSavedBlocks));
libraryRoutes.post('/saved-blocks', requireSignIn, asyncHandler(libraryController.saveBlock));
libraryRoutes.delete('/saved-blocks/:id', requireSignIn, asyncHandler(libraryController.removeSavedBlock));
