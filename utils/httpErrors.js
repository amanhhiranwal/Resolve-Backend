// Errors meant for the person using the app. Throw one anywhere and errorHandler sends it.
export class HttpError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export const badRequest = (message, details) => new HttpError(400, message, details);
export const notSignedIn = () => new HttpError(401, 'Please sign in.');
export const forbidden = (message = 'Your role can’t do that.') => new HttpError(403, message);
export const courseHasMoved = () => forbidden('This course has moved to another step, so you can’t change it now.');
export const notFound = (what) => new HttpError(404, `${what} wasn’t found. It may have been deleted, or you’re not on its team.`);
export const conflict = (message, details) => new HttpError(409, message, details);
