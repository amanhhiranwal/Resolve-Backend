// Controllers are async. This passes anything they throw to errorHandler, so they don't
// each need a try/catch:   router.get('/me', asyncHandler(authController.me));
export const asyncHandler = (controller) => async (req, res, next) => {
  try {
    await controller(req, res, next);
  } catch (error) {
    next(error);
  }
};
