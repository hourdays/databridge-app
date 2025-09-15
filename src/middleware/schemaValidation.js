import Joi from 'joi';
import { logger } from '../utils/logger.js';

// Schema creation validation schema
const createSchemaSchema = Joi.object({
  schemaName: Joi.string()
    .min(1)
    .max(50)
    .pattern(/^[a-zA-Z0-9_\s-]+$/)
    .required()
    .messages({
      'string.pattern.base': 'Schema name can only contain letters, numbers, spaces, hyphens, and underscores',
      'string.min': 'Schema name must be at least 1 character long',
      'string.max': 'Schema name cannot exceed 50 characters'
    }),
  comment: Joi.string()
    .max(500)
    .optional()
    .messages({
      'string.max': 'Comment cannot exceed 500 characters'
    })
});

// CSV upload validation schema
const uploadCsvSchema = Joi.object({
  uploadId: Joi.string().uuid().required(),
  schemaName: Joi.string()
    .min(1)
    .max(50)
    .pattern(/^[a-z0-9_]+$/)
    .required()
    .messages({
      'string.pattern.base': 'Schema name must be lowercase with only letters, numbers, and underscores'
    }),
  clientName: Joi.string()
    .min(1)
    .max(100)
    .required()
});

export const validateSchemaRequest = (req, res, next) => {
  try {
    const { error, value } = createSchemaSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errorDetails = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context ? detail.context.value : undefined
      }));

      logger.warn('Schema validation failed:', {
        errors: errorDetails,
        body: req.body
      });

      return res.status(400).json({
        error: 'Validation failed',
        message: 'Invalid schema creation request',
        details: errorDetails
      });
    }

    // Normalize the schema name
    const normalizedName = value.schemaName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');

    // Add normalized name to request
    req.validatedData = {
      ...value,
      normalizedName
    };

    next();

  } catch (error) {
    logger.error('Schema validation error:', error);
    res.status(500).json({
      error: 'Validation failed',
      message: 'An error occurred while validating the request'
    });
  }
};

export const validateUploadCsvRequest = (req, res, next) => {
  try {
    const { error, value } = uploadCsvSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errorDetails = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context ? detail.context.value : undefined
      }));

      logger.warn('Upload CSV validation failed:', {
        errors: errorDetails,
        body: req.body
      });

      return res.status(400).json({
        error: 'Validation failed',
        message: 'Invalid upload CSV request',
        details: errorDetails
      });
    }

    req.validatedData = value;
    next();

  } catch (error) {
    logger.error('Upload CSV validation error:', error);
    res.status(500).json({
      error: 'Validation failed',
      message: 'An error occurred while validating the request'
    });
  }
};