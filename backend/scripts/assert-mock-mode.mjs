if (process.env.APP_MODE !== 'mock') {
  throw new Error('dev:mock and mock:reset require APP_MODE=mock in backend/.env');
}
