import { logger } from '../utils/logger.js';
import { SchemaService } from '../services/schemaService.js';

// Lazy initialization of schema service
let schemaService = null;

function getSchemaService() {
  if (!schemaService) {
    schemaService = new SchemaService();
  }
  return schemaService;
}

class SchemaController {
  async extractClientAndSuggestSchemas(req, res) {
    try {
      const { csvData } = req.body;

      if (!csvData || !Array.isArray(csvData) || csvData.length === 0) {
        return res.status(400).json({
          error: 'Invalid CSV data',
          message: 'CSV data is required and must be an array'
        });
      }

      // Extract client name from CSV
      const clientInfo = getSchemaService().extractClientName(csvData);

      if (!clientInfo) {
        return res.status(400).json({
          error: 'No client column found',
          message: 'CSV must contain a column with client information (client, customer, company, etc.)',
          suggestions: ['client', 'customer', 'company', 'organization', 'account']
        });
      }

      // Get schema suggestions
      const suggestions = await getSchemaService().getSchemaSuggestions(clientInfo.normalized);

      res.json({
        success: true,
        clientInfo: {
          original: clientInfo.original,
          normalized: clientInfo.normalized,
          column: clientInfo.column,
          allClients: clientInfo.allClients
        },
        suggestions: suggestions.suggestions,
        hasExactMatch: suggestions.hasExactMatch,
        message: suggestions.hasExactMatch 
          ? `Found exact match for "${clientInfo.normalized}"`
          : `No exact match found for "${clientInfo.normalized}". Here are some suggestions:`
      });

    } catch (error) {
      logger.error('Extract client and suggest schemas error:', error);
      res.status(500).json({
        error: 'Failed to extract client and suggest schemas',
        message: error.message
      });
    }
  }

  async getSchemaSuggestions(req, res) {
    try {
      const { clientName } = req.params;

      if (!clientName) {
        return res.status(400).json({
          error: 'Client name required',
          message: 'Client name parameter is required'
        });
      }

      const suggestions = await getSchemaService().getSchemaSuggestions(clientName);

      res.json({
        success: true,
        clientName: suggestions.clientName,
        suggestions: suggestions.suggestions,
        hasExactMatch: suggestions.hasExactMatch
      });

    } catch (error) {
      logger.error('Get schema suggestions error:', error);
      res.status(500).json({
        error: 'Failed to get schema suggestions',
        message: error.message
      });
    }
  }

  async createSchema(req, res) {
    try {
      const { schemaName, comment } = req.body;

      if (!schemaName) {
        return res.status(400).json({
          error: 'Schema name required',
          message: 'Schema name is required'
        });
      }

      const normalizedName = getSchemaService().normalizeSchemaName(schemaName);
      
      if (!normalizedName) {
        return res.status(400).json({
          error: 'Invalid schema name',
          message: 'Schema name must contain valid characters (letters, numbers, underscores only)'
        });
      }

      const schema = await getSchemaService().createSchema(schemaName, comment);

      res.json({
        success: true,
        schema,
        message: `Schema "${schema.name}" created successfully`
      });

    } catch (error) {
      logger.error('Create schema error:', error);
      res.status(500).json({
        error: 'Failed to create schema',
        message: error.message
      });
    }
  }

  async uploadCsvToSchema(req, res) {
    try {
      const { uploadId, schemaName, clientName } = req.body;

      if (!uploadId || !schemaName || !clientName) {
        return res.status(400).json({
          error: 'Missing required fields',
          message: 'uploadId, schemaName, and clientName are required'
        });
      }

      // Get the uploaded file path from upload status
      const uploadStatus = req.app.locals.uploadStatus?.get(uploadId);
      
      if (!uploadStatus || !uploadStatus.filePath) {
        return res.status(404).json({
          error: 'Upload not found',
          message: 'Upload ID not found or file not available'
        });
      }

      const result = await getSchemaService().uploadCsvToVolume(
        uploadStatus.filePath,
        clientName,
        uploadStatus.originalName
      );

      res.json({
        success: true,
        result,
        message: `CSV uploaded successfully to schema "${schemaName}"`
      });

    } catch (error) {
      logger.error('Upload CSV to schema error:', error);
      res.status(500).json({
        error: 'Failed to upload CSV to schema',
        message: error.message
      });
    }
  }

  async listSchemas(req, res) {
    try {
      const { query } = req.query;
      
      let suggestions;
      if (query) {
        suggestions = await getSchemaService().getSchemaSuggestions(query);
      } else {
        // Get all schemas
        const searchResults = await getSchemaService().searchSchemas('');
        suggestions = {
          suggestions: {
            all: searchResults.allSchemas
          }
        };
      }

      res.json({
        success: true,
        schemas: suggestions.suggestions.all,
        total: suggestions.suggestions.all.length
      });

    } catch (error) {
      logger.error('List schemas error:', error);
      res.status(500).json({
        error: 'Failed to list schemas',
        message: error.message
      });
    }
  }

  async getSchemaDetails(req, res) {
    try {
      const { schemaName } = req.params;

      if (!schemaName) {
        return res.status(400).json({
          error: 'Schema name required',
          message: 'Schema name parameter is required'
        });
      }

      const suggestions = await getSchemaService().getSchemaSuggestions(schemaName);
      const exactMatch = suggestions.suggestions.exact[0];

      if (!exactMatch) {
        return res.status(404).json({
          error: 'Schema not found',
          message: `Schema "${schemaName}" not found`
        });
      }

      res.json({
        success: true,
        schema: exactMatch
      });

    } catch (error) {
      logger.error('Get schema details error:', error);
      res.status(500).json({
        error: 'Failed to get schema details',
        message: error.message
      });
    }
  }
}

export const schemaController = new SchemaController();
