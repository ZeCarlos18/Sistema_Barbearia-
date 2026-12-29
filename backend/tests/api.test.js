const { after, before, describe } = require('node:test');
const { startApi, stopApi } = require('./support');

describe('API', () => {
  before(startApi);
  after(stopApi);

  require('./api/permissions');
  require('./api/booking');
  require('./api/client-agenda');
  require('./api/services');
  require('./api/blocks');
  require('./api/reschedule');
  require('./api/waitlist');
  require('./api/password-reset');
  require('./api/timezone');
  require('./api/account');
  require('./api/responses');
  require('./api/summary');
});
