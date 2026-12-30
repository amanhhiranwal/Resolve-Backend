// One line in the server's log for each request, once it is answered: time, person's address,
// what was asked, the answer and how long it took. Search words and course contents stay out.
export function logRequests(req, res, next) {
  const started = Date.now();
  const address = req.path; // read now: routers change it on the way
  res.once('close', () => {
    const status = res.writableFinished ? res.statusCode : 'cancelled';
    console.log(`${new Date().toISOString()} ${req.ip} ${req.method} ${address} ${status} ${Date.now() - started}ms ${req.user?.id || '-'}`);
  });
  next();
}
