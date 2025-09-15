import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';
import { databricksService } from '../services/databricksService.js';
import { SchemaService } from '../services/schemaService.js';

// Lazy initialization of schema service
let schemaService = null;

function getSchemaService() {
  if (!schemaService) {
    schemaService = new SchemaService();
  }
  return schemaService;
}

class UploadController {
  constructor() {
    // Store upload status in memory (in production, use Redis or database)
    this.uploadStatus = new Map();
    
    // Bind methods to preserve 'this' context
    this.uploadCSV = this.uploadCSV.bind(this);
    this.processCSVFile = this.processCSVFile.bind(this);
    this.getUploadStatus = this.getUploadStatus.bind(this);
    this.validateCSV = this.validateCSV.bind(this);
    this.extractClientData = this.extractClientData.bind(this);
  }

  async uploadCSV(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'No file uploaded',
          message: 'Please select a CSV file to upload'
        });
      }

      const uploadId = uuidv4();
      const filePath = req.file.path;
      const originalName = req.file.originalname;

      logger.info('CSV file uploaded', {
        uploadId,
        originalName,
        filePath,
        size: req.file.size
      });

      // Initialize upload status
      this.uploadStatus.set(uploadId, {
        id: uploadId,
        status: 'processing',
        originalName,
        filePath,
        size: req.file.size,
        uploadedAt: new Date().toISOString(),
        progress: 0,
        error: null
      });

      // Process CSV file asynchronously
      this.processCSVFile(uploadId, filePath, originalName);

      res.status(202).json({
        message: 'File uploaded successfully',
        uploadId,
        status: 'processing',
        originalName,
        size: req.file.size
      });

    } catch (error) {
      logger.error('CSV upload error:', error);
      res.status(500).json({
        error: 'Upload failed',
        message: error.message
      });
    }
  }

  async processCSVFile(uploadId, filePath, originalName) {
    try {
      const results = [];
      let rowCount = 0;
      let headers = [];

      // Detect separator first
      const firstLine = fs.readFileSync(filePath, 'utf8').split('\n')[0];
      const separators = [',', ';', '\t', '|'];
      let maxFields = 0;
      let detectedSeparator = ',';
      
      for (const sep of separators) {
        const fields = firstLine.split(sep);
        if (fields.length > maxFields) {
          maxFields = fields.length;
          detectedSeparator = sep;
        }
      }

      // Read and parse CSV file
      await new Promise((resolve, reject) => {
        fs.createReadStream(filePath)
          .pipe(parse({
            columns: true,
            skip_empty_lines: true,
            trim: true,
            delimiter: detectedSeparator,
            quote: '"',
            escape: '"',
            relax_column_count: true,
            relax_quotes: true
          }))
          .on('data', (data) => {
            if (rowCount === 0) {
              headers = Object.keys(data);
            }
            results.push(data);
            rowCount++;
          })
          .on('end', () => {
            resolve();
          })
          .on('error', (error) => {
            reject(error);
          });
      });

      // Update upload status
      this.uploadStatus.set(uploadId, {
        ...this.uploadStatus.get(uploadId),
        status: 'completed',
        progress: 100,
        processedAt: new Date().toISOString(),
        rowCount,
        headers,
        sampleData: results.slice(0, 5) // First 5 rows as sample
      });

      logger.info('CSV file processed successfully', {
        uploadId,
        rowCount,
        headers,
        originalName
      });

    } catch (error) {
      logger.error('CSV processing error:', error);
      
      // Update upload status with error
      this.uploadStatus.set(uploadId, {
        ...this.uploadStatus.get(uploadId),
        status: 'error',
        error: error.message,
        processedAt: new Date().toISOString()
      });
    }
  }

  async getUploadStatus(req, res) {
    try {
      const { uploadId } = req.params;
      const status = this.uploadStatus.get(uploadId);

      if (!status) {
        return res.status(404).json({
          error: 'Upload not found',
          message: 'Upload ID not found or expired'
        });
      }

      res.json(status);

    } catch (error) {
      logger.error('Get upload status error:', error);
      res.status(500).json({
        error: 'Failed to get upload status',
        message: error.message
      });
    }
  }

  async validateCSV(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'No file uploaded',
          message: 'Please select a CSV file to validate'
        });
      }

      const filePath = req.file.path;
      const results = [];
      let rowCount = 0;
      let headers = [];
      let errors = [];

      // Read and validate CSV file
      await new Promise((resolve, reject) => {
        fs.createReadStream(filePath)
          .pipe(parse({
            columns: true,
            skip_empty_lines: true,
            trim: true
          }))
          .on('data', (data) => {
            if (rowCount === 0) {
              headers = Object.keys(data);
            }
            results.push(data);
            rowCount++;
          })
          .on('end', () => {
            resolve();
          })
          .on('error', (error) => {
            errors.push(error.message);
            reject(error);
          });
      });

      // Clean up temporary file
      fs.unlinkSync(filePath);

      // Basic validation
      const validation = {
        isValid: errors.length === 0,
        rowCount,
        headers,
        errors,
        sampleData: results.slice(0, 3),
        recommendations: []
      };

      // Add recommendations
      if (rowCount === 0) {
        validation.recommendations.push('File appears to be empty');
      }
      if (headers.length === 0) {
        validation.recommendations.push('No headers found in CSV file');
      }
      if (rowCount > 100000) {
        validation.recommendations.push('Large file detected - processing may take longer');
      }

      res.json(validation);

    } catch (error) {
      logger.error('CSV validation error:', error);
      res.status(500).json({
        error: 'Validation failed',
        message: error.message
      });
    }
  }

  async extractClientData(req, res) {
    try {
      const { uploadId } = req.params;
      
      if (!uploadId || uploadId === 'null') {
        return res.status(400).json({
          error: 'Invalid upload ID',
          message: 'Upload ID is required and cannot be null'
        });
      }
      
      const status = this.uploadStatus.get(uploadId);

      if (!status) {
        return res.status(404).json({
          error: 'Upload not found',
          message: 'Upload ID not found or expired'
        });
      }

      if (status.status !== 'completed') {
        return res.status(400).json({
          error: 'Upload not ready',
          message: 'Upload is still processing'
        });
      }

      // Read CSV file and extract client data
      const filePath = status.filePath;
      const results = [];
      let rowCount = 0;

      // Use the same parsing logic as the initial upload
      // Detect separator first
      const firstLine = fs.readFileSync(filePath, 'utf8').split('\n')[0];
      const separators = [',', ';', '\t', '|'];
      let maxFields = 0;
      let detectedSeparator = ',';
      
      for (const sep of separators) {
        const fields = firstLine.split(sep);
        if (fields.length > maxFields) {
          maxFields = fields.length;
          detectedSeparator = sep;
        }
      }

      await new Promise((resolve, reject) => {
        fs.createReadStream(filePath)
          .pipe(parse({
            columns: true,
            skip_empty_lines: true,
            trim: true,
            delimiter: detectedSeparator,
            quote: '"',
            escape: '"',
            relax_column_count: true,
            relax_quotes: true
          }))
          .on('data', (data) => {
            results.push(data);
            rowCount++;
          })
          .on('end', () => {
            resolve();
          })
          .on('error', (error) => {
            reject(error);
          });
      });

      // Extract client information
      const clientInfo = getSchemaService().extractClientName(results);

      if (!clientInfo) {
        return res.status(400).json({
          error: 'No client column found',
          message: 'CSV must contain a column with client information',
          suggestions: ['client', 'customer', 'company', 'organization', 'account']
        });
      }

      // Get schema suggestions
      const suggestions = await getSchemaService().getSchemaSuggestions(clientInfo.normalized);

      res.json({
        success: true,
        uploadId,
        clientInfo: {
          original: clientInfo.original,
          normalized: clientInfo.normalized,
          column: clientInfo.column,
          allClients: clientInfo.allClients
        },
        suggestions: suggestions.suggestions,
        hasExactMatch: suggestions.hasExactMatch,
        rowCount,
        sampleData: results.slice(0, 3)
      });

    } catch (error) {
      logger.error('Extract client data error:', error);
      res.status(500).json({
        error: 'Failed to extract client data',
        message: error.message
      });
    }
  }
}

export const uploadController = new UploadController();
