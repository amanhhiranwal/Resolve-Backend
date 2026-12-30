import { Router } from 'express';
import * as moduleController from '../../controllers/module/moduleController.js';
import { requireAdmin, requireSignIn } from '../../middleware/authentication.js';
import { requireCourseManager } from '../../middleware/projectAccess.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const moduleRoutes = Router();
const manager = [requireSignIn, requireCourseManager];

moduleRoutes.get('/tree', requireSignIn, asyncHandler(moduleController.tree));

moduleRoutes.post('/modules', manager, asyncHandler(moduleController.createModule));
moduleRoutes.patch('/modules/:id', manager, asyncHandler(moduleController.updateModule));
moduleRoutes.delete('/modules/:id', requireAdmin, asyncHandler(moduleController.removeModule));

moduleRoutes.post('/modules/:id/submodules', manager, asyncHandler(moduleController.createSubmodule));
moduleRoutes.patch('/submodules/:id', manager, asyncHandler(moduleController.renameSubmodule));
moduleRoutes.delete('/submodules/:id', requireAdmin, asyncHandler(moduleController.removeSubmodule));
