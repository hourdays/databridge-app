import express from 'express';
import { reportController } from '../controllers/reportController.js';
import { validateReportRequest } from '../middleware/reportValidation.js';

const router = express.Router();

// Generate PDF report
router.post('/generate', validateReportRequest, (req, res) => reportController.generateReport(req, res));

// Get report status
router.get('/status/:reportId', (req, res) => reportController.getReportStatus(req, res));

// Download report
router.get('/download/:reportId', (req, res) => reportController.downloadReport(req, res));

// List user reports
router.get('/list', (req, res) => reportController.listReports(req, res));

// Get report details
router.get('/:reportId', (req, res) => reportController.getReportDetails(req, res));

// Cancel report generation
router.delete('/:reportId', (req, res) => reportController.cancelReport(req, res));

// Get report templates
router.get('/templates/list', (req, res) => reportController.getTemplates(req, res));

// Get report configuration options
router.get('/config/options', (req, res) => reportController.getConfigOptions(req, res));

export default router;
