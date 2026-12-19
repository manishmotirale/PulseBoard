const express = require('express');
const demoController = require('../controllers/demoController');
const validate = require('../middleware/validate');
const { flakyDemoQuerySchema } = require('../validators/demoValidator');

const router = express.Router();

router.get('/flaky', validate({ query: flakyDemoQuerySchema }), demoController.getFlakyDemo);

module.exports = router;
