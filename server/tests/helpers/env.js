process.env.NODE_ENV = 'test';
if (process.env.ALLOW_PRIVATE_TARGETS === undefined) {
  process.env.ALLOW_PRIVATE_TARGETS = 'true';
}
