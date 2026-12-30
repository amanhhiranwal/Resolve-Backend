// Every address the API answers, by service. Each service has its own folder:
//   routes/<service>/       which address runs what, and who may use it
//   controllers/<service>/  reads the request, does the work, sends the answer
import { Router } from 'express';
import { HttpError } from '../utils/httpErrors.js';
import { authRoutes } from './auth/authRoutes.js';
import { courseRoutes } from './course/courseRoutes.js';
import { libraryRoutes } from './library/libraryRoutes.js';
import { moduleRoutes } from './module/moduleRoutes.js';
import { projectRoutes } from './project/projectRoutes.js';
import { reportRoutes } from './report/reportRoutes.js';
import { userRoutes } from './user/userRoutes.js';
import { workflowRoutes } from './workflow/workflowRoutes.js';

export const apiRoutes = Router();

apiRoutes.use('/auth', authRoutes);
apiRoutes.use('/people', userRoutes);
apiRoutes.use('/workflow', workflowRoutes);
apiRoutes.use('/projects', projectRoutes);
apiRoutes.use('/projects', courseRoutes); // /projects/:id/course, /media and /export
apiRoutes.use(moduleRoutes);              // /tree, /modules and /submodules
apiRoutes.use(reportRoutes);              // /my-work and /report
apiRoutes.use(libraryRoutes);             // /course-templates and /saved-blocks

apiRoutes.use(() => { throw new HttpError(404, 'The app is out of date. Reload the page.'); });
