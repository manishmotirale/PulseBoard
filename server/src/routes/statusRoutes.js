const express = require('express');
const statusController = require('../controllers/statusController');
const validate = require('../middleware/validate');
const { userIdParamSchema } = require('../validators/commonValidator');

const router = express.Router();

// Public read-only status page endpoint (no Bearer JWT required)
router.get('/:userId', validate({ params: userIdParamSchema }), statusController.getPublicStatus);

module.exports = router;
