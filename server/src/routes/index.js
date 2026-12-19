const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const monitorRoutes = require('./monitorRoutes');
const demoRoutes = require('./demoRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/monitors', monitorRoutes);
router.use('/demo', demoRoutes);

module.exports = router;
