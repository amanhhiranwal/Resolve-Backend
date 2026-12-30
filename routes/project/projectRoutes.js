import { Router } from 'express';
import * as projectController from '../../controllers/project/projectController.js';
import { requireSignIn } from '../../middleware/authentication.js';
import { loadProject, requireCourseManager, requireProjectManager, requireProjectOwner } from '../../middleware/projectAccess.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const projectRoutes = Router();
projectRoutes.use(requireSignIn);

projectRoutes.post('/', requireCourseManager, asyncHandler(projectController.create));
projectRoutes.get('/:id', loadProject, asyncHandler(projectController.read));
projectRoutes.patch('/:id', loadProject, requireProjectManager, asyncHandler(projectController.update));
projectRoutes.delete('/:id', loadProject, requireProjectOwner, asyncHandler(projectController.remove));

projectRoutes.post('/:id/team', loadProject, requireProjectManager, asyncHandler(projectController.addToTeam));
projectRoutes.delete('/:id/team/:userId', loadProject, requireProjectManager, asyncHandler(projectController.removeFromTeam));

projectRoutes.post('/:id/move', loadProject, asyncHandler(projectController.move));
projectRoutes.post('/:id/comments', loadProject, asyncHandler(projectController.comment));
