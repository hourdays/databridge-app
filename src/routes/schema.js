import express from 'express';
import { schemaController } from '../controllers/schemaController.js';
import { validateSchemaRequest } from '../middleware/schemaValidation.js';

const router = express.Router();

// Extract client name from CSV and get schema suggestions
router.post('/extract-client', schemaController.extractClientAndSuggestSchemas);

// Get schema suggestions for a client name
router.get('/suggestions/:clientName', schemaController.getSchemaSuggestions);

// Create new schema
router.post('/create', validateSchemaRequest, schemaController.createSchema);

// Upload CSV to volume with schema
router.post('/upload-csv', schemaController.uploadCsvToSchema);

// List all schemas in catalog
router.get('/list', schemaController.listSchemas);

// Get schema details
router.get('/:schemaName', schemaController.getSchemaDetails);

export default router;
