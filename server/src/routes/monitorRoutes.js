const express = require('express');
const monitorController = require('../controllers/monitorController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParamSchema } = require('../validators/commonValidator');
const {
  createMonitorSchema,
  updateMonitorSchema,
  listMonitorsQuerySchema,
  listChecksQuerySchema,
  monitorStatsQuerySchema,
  exportChecksQuerySchema,
} = require('../validators/monitorValidator');

const router = express.Router();

// All monitor endpoints require authentication
router.use(requireAuth);

router
  .route('/')
  .get(validate({ query: listMonitorsQuerySchema }), monitorController.listMonitors)
  .post(validate({ body: createMonitorSchema }), monitorController.createMonitor);

router
  .route('/:id')
  .get(validate({ params: idParamSchema }), monitorController.getMonitor)
  .patch(
    validate({ params: idParamSchema, body: updateMonitorSchema }),
    monitorController.updateMonitor
  )
  .delete(validate({ params: idParamSchema }), monitorController.deleteMonitor);

router.post('/:id/pause', validate({ params: idParamSchema }), monitorController.pauseMonitor);
router.post('/:id/resume', validate({ params: idParamSchema }), monitorController.resumeMonitor);
router.post('/:id/check', validate({ params: idParamSchema }), monitorController.triggerCheck);

router.get(
  '/:id/checks/export',
  validate({ params: idParamSchema, query: exportChecksQuerySchema }),
  monitorController.exportChecks
);

router.get(
  '/:id/checks',
  validate({ params: idParamSchema, query: listChecksQuerySchema }),
  monitorController.listChecks
);

router.get(
  '/:id/stats',
  validate({ params: idParamSchema, query: monitorStatsQuerySchema }),
  monitorController.getStats
);

module.exports = router;
