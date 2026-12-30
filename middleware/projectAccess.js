// Loads the project named in the address and checks what this person may do with it.
import * as projectModel from '../models/project/projectModel.js';
import * as workflowModel from '../models/workflow/workflowModel.js';
import { canDelete, canEditCourse, canManageCourses, canManageProject, canSee } from '../services/project/permissionService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { courseHasMoved, forbidden, notFound } from '../utils/httpErrors.js';

// Sets req.project. Someone who may not see it is told it doesn't exist.
export const loadProject = asyncHandler(async (req, _res, next) => {
  const project = await projectModel.findById(req.params.id);
  if (!project || !(await canSee(req.user, project))) throw notFound('That project');
  req.project = project;
  next();
});

// These come after loadProject.
export const requireProjectManager = asyncHandler(async (req, _res, next) => {
  if (!(await canManageProject(req.user, req.project))) throw forbidden();
  next();
});
export const requireProjectOwner = (req, _res, next) => {
  if (!canDelete(req.user, req.project)) throw forbidden();
  next();
};
export const requireCourseEditor = asyncHandler(async (req, _res, next) => {
  if (!(await canEditCourse(req.user, req.project, await workflowModel.readGraph()))) {
    throw courseHasMoved();
  }
  next();
});

// Modules, sub-modules and new projects.
export function requireCourseManager(req, _res, next) {
  if (!canManageCourses(req.user)) throw forbidden();
  next();
}
