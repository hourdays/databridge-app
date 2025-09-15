import express from 'express';
import { healthController } from '../controllers/healthController.js';

const router = express.Router();

// Health check endpoint
router.get('/', healthController.healthCheck);

// Detailed health status
router.get('/detailed', healthController.detailedHealthCheck);

// Readiness probe
router.get('/ready', healthController.readinessCheck);

// Liveness probe
router.get('/live', healthController.livenessCheck);

export default router;
