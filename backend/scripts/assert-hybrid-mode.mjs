if (process.env.APP_MODE !== 'hybrid') {
  throw new Error('dev:hybrid requires APP_MODE=hybrid in backend/.env');
}
