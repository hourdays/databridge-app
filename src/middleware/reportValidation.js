import Joi from 'joi';
import { logger } from '../utils/logger.js';

// Report configuration schema
const reportConfigSchema = Joi.object({
  title: Joi.string().min(1).max(200).required(),
  customerName: Joi.string().min(1).max(200).required(),
  timePeriod: Joi.string().valid('quarterly', 'half-year', 'trimestriel', 'semestriel').required(),
  periodStartDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$|^\d{2}-\d{2}-\d{4}$/).required(),
  periodEndDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$|^\d{2}-\d{2}-\d{4}$/).required(),
  sections: Joi.object({
    energyTracking: Joi.boolean().default(false),
    correctiveBTTracking: Joi.boolean().default(false),
    topFlopSites: Joi.boolean().default(false),
    suspendedPlannedBT: Joi.boolean().default(false),
    preventiveBTAnalysis: Joi.boolean().default(false),
    detailedPreventiveBT: Joi.boolean().default(false),
    aiAnalysis: Joi.boolean().default(false)
  }).required()
});

// Main request schema
const reportRequestSchema = Joi.object({
  uploadId: Joi.string().uuid().required(),
  reportConfig: reportConfigSchema.required(),
  templateId: Joi.string().min(1).max(100).optional(),
  priority: Joi.string().valid('low', 'normal', 'high', 'urgent').default('normal'),
  emailNotification: Joi.boolean().default(false),
  emailAddress: Joi.string().email().when('emailNotification', {
    is: true,
    then: Joi.required(),
    otherwise: Joi.optional()
  })
});

export const validateReportRequest = (req, res, next) => {
  try {
    const { error, value } = reportRequestSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errorDetails = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value
      }));

      logger.warn('Report validation failed:', {
        errors: errorDetails,
        body: req.body
      });

      return res.status(400).json({
        error: 'Validation failed',
        message: 'Invalid report configuration',
        details: errorDetails
      });
    }

    // Add validated data to request
    req.validatedData = value;

    // Additional business logic validation
    const businessValidation = validateBusinessRules(value);
    if (!businessValidation.isValid) {
      return res.status(400).json({
        error: 'Business validation failed',
        message: businessValidation.message,
        details: businessValidation.details
      });
    }

    next();

  } catch (error) {
    logger.error('Report validation error:', error);
    res.status(500).json({
      error: 'Validation failed',
      message: 'An error occurred while validating the request'
    });
  }
};

function validateBusinessRules(data) {
  const { reportConfig } = data;
  const errors = [];

  // Validate date format and range
  try {
    // Parse dates - handle both DD-MM-YYYY and YYYY-MM-DD formats
    const parseDate = (dateStr) => {
      if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) {
        // DD-MM-YYYY format
        const [day, month, year] = dateStr.split('-');
        return new Date(year, month - 1, day);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        // YYYY-MM-DD format
        return new Date(dateStr);
      }
      return new Date(dateStr);
    };

    const startDate = parseDate(reportConfig.periodStartDate);
    const endDate = parseDate(reportConfig.periodEndDate);
    const now = new Date();
    const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());

    if (isNaN(startDate.getTime())) {
      errors.push('Invalid start date format');
    } else if (startDate < oneYearAgo) {
      errors.push('Start date cannot be more than one year in the past');
    }

    if (isNaN(endDate.getTime())) {
      errors.push('Invalid end date format');
    } else if (endDate > now) {
      errors.push('End date cannot be in the future');
    }

    if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime()) && startDate >= endDate) {
      errors.push('Start date must be before end date');
    }
  } catch (error) {
    errors.push('Invalid date format');
  }

  // Validate that at least one section is selected
  const selectedSections = Object.values(reportConfig.sections).filter(Boolean);
  if (selectedSections.length === 0) {
    errors.push('At least one report section must be selected');
  }

  return {
    isValid: errors.length === 0,
    message: errors.length > 0 ? errors.join('; ') : 'Validation passed',
    details: errors
  };
}
