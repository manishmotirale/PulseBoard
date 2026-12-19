const express = require('express');
const incidentController = require('../controllers/incidentController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParamSchema } = require('../validators/commonValidator');
const {
  listIncidentsQuerySchema,
  addIncidentNoteSchema,
} = require('../validators/incidentValidator');

const router = express.Router();

router.use(requireAuth);

router.get('/', validate({ query: listIncidentsQuerySchema }), incidentController.listIncidents);
router.get('/:id', validate({ params: idParamSchema }), incidentController.getIncident);
router.patch(
  '/:id/acknowledge',
  validate({ params: idParamSchema }),
  incidentController.acknowledgeIncident
);
router.patch(
  '/:id/resolve',
  validate({ params: idParamSchema }),
  incidentController.resolveIncident
);
router.post(
  '/:id/notes',
  validate({ params: idParamSchema, body: addIncidentNoteSchema }),
  incidentController.addNote
);

module.exports = router;
