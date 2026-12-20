process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pulseboard_test';
if (process.env.ALLOW_PRIVATE_TARGETS === undefined) {
  process.env.ALLOW_PRIVATE_TARGETS = 'true';
}
