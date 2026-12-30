import { Router } from 'express';
import * as reportController from '../../controllers/report/reportController.js';
import { requireSignIn } from '../../middleware/authentication.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const reportRoutes = Router();

reportRoutes.get('/my-work', requireSignIn, asyncHandler(reportController.myWork));
reportRoutes.get('/report', requireSignIn, asyncHandler(reportController.report));
reportRoutes.get('/report/activity', requireSignIn, asyncHandler(reportController.activity));
