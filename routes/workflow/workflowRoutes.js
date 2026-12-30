import { Router } from 'express';
import * as workflowController from '../../controllers/workflow/workflowController.js';
import { requireAdmin, requireSignIn } from '../../middleware/authentication.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const workflowRoutes = Router();

workflowRoutes.get('/', requireSignIn, asyncHandler(workflowController.read));
workflowRoutes.put('/', requireAdmin, asyncHandler(workflowController.save));
