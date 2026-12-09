if (process.env.APP_MODE !== 'offline') {
  throw new Error('dev:offline requires APP_MODE=offline in backend/.env');
}
