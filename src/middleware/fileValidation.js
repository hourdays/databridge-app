import { fileTypeFromFile } from 'file-type';
import fs from 'fs';
import { parse } from 'csv-parse';
import { logger } from '../utils/logger.js';

export const validateCSVFile = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file provided',
        message: 'Please upload a CSV file'
      });
    }

    const filePath = req.file.path;
    const originalName = req.file.originalname;

    // Check file type using file-type library
    const fileType = await fileTypeFromFile(filePath);
    
    // Accept CSV files and also text files that might be CSV
    // Also check the file extension as a fallback
    const isCSVByMime = fileType && (
      fileType.mime === 'text/csv' || 
      fileType.mime === 'text/plain' ||
      fileType.mime === 'application/csv'
    );
    
    const isCSVByExtension = originalName.toLowerCase().endsWith('.csv') || 
                            originalName.toLowerCase().endsWith('.txt');
    
    // Log for debugging
    logger.info('File validation', {
      originalName,
      fileType: fileType?.mime,
      isCSVByMime,
      isCSVByExtension,
      isValid: isCSVByMime || isCSVByExtension
    });
    
    if (!isCSVByMime && !isCSVByExtension) {
      // Clean up the uploaded file
      fs.unlinkSync(filePath);
      
      return res.status(400).json({
        error: 'Invalid file type',
        message: 'Please upload a valid CSV file. Supported formats: .csv and .txt files'
      });
    }

    // Validate CSV structure
    const validationResult = await validateCSVStructure(filePath);
    
    if (!validationResult.isValid) {
      // Clean up the uploaded file
      fs.unlinkSync(filePath);
      
      return res.status(400).json({
        error: 'Invalid CSV file',
        message: validationResult.message,
        details: validationResult.details
      });
    }

    // Add validation results to request
    req.fileValidation = {
      isValid: true,
      rowCount: validationResult.rowCount,
      headers: validationResult.headers,
      sampleData: validationResult.sampleData
    };

    next();

  } catch (error) {
    logger.error('File validation error:', error);
    
    // Clean up the uploaded file if it exists
    if (req.file && req.file.path) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (cleanupError) {
        logger.error('Error cleaning up file:', cleanupError);
      }
    }

    res.status(500).json({
      error: 'File validation failed',
      message: 'An error occurred while validating the file'
    });
  }
};

async function validateCSVStructure(filePath) {
  return new Promise((resolve) => {
    const results = [];
    let rowCount = 0;
    let headers = [];
    let errors = [];
    let detectedSeparator = ',';

    // First, try to detect the separator by reading the first line
    const firstLine = fs.readFileSync(filePath, 'utf8').split('\n')[0];
    const separators = [',', ';', '\t', '|'];
    let maxFields = 0;
    
    for (const sep of separators) {
      const fields = firstLine.split(sep);
      if (fields.length > maxFields) {
        maxFields = fields.length;
        detectedSeparator = sep;
      }
    }

    const stream = fs.createReadStream(filePath)
      .pipe(parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        delimiter: detectedSeparator,
        quote: '"',
        escape: '"',
        relax_column_count: true,
        relax_quotes: true,
        skip_empty_lines: true
      }))
      .on('data', (data) => {
        try {
          if (rowCount === 0) {
            headers = Object.keys(data);
            
            // Clean headers - remove special characters but keep the original for display
            const cleanedHeaders = headers.map(header => {
              if (!header) return 'unnamed_column';
              return header
                .toString()
                .trim()
                .replace(/[^\w\s-]/g, '_')  // Replace special chars with underscore
                .replace(/\s+/g, '_')       // Replace spaces with underscore
                .replace(/_+/g, '_')        // Replace multiple underscores with single
                .replace(/^_|_$/g, '')      // Remove leading/trailing underscores
                .toLowerCase();
            });
            
            // Check if headers are valid
            if (headers.length === 0) {
              errors.push('No headers found in CSV file');
            }
            
            // Check for empty headers
            const emptyHeaders = headers.filter(header => !header || header.trim() === '');
            if (emptyHeaders.length > 0) {
              errors.push('Found empty column headers - these will be renamed automatically');
            }

            // Store cleaned headers for later use
            data._cleanedHeaders = cleanedHeaders;
          }

          // Check for client column (more flexible matching)
          const clientKeywords = ['client', 'customer', 'company', 'organization', 'account', 'cliente', 'client°'];
          const hasClientColumn = headers.some(header => 
            clientKeywords.some(keyword => 
              header.toLowerCase().includes(keyword.toLowerCase())
            )
          );
          
          if (rowCount === 0 && !hasClientColumn) {
            errors.push('No client column found. Looking for columns containing: client, customer, company, organization, account');
          }

          results.push(data);
          rowCount++;

          // Limit validation to first 1000 rows for performance
          if (rowCount > 1000) {
            stream.destroy();
            resolve({
              isValid: errors.length === 0,
              rowCount,
              headers,
              cleanedHeaders: results[0]?._cleanedHeaders || [],
              detectedSeparator,
              sampleData: results.slice(0, 5),
              message: errors.length > 0 ? errors.join('; ') : 'CSV file is valid',
              details: errors
            });
          }

        } catch (error) {
          errors.push(`Error parsing row ${rowCount + 1}: ${error.message}`);
        }
      })
      .on('end', () => {
        resolve({
          isValid: errors.length === 0,
          rowCount,
          headers,
          cleanedHeaders: results[0]?._cleanedHeaders || [],
          detectedSeparator,
          sampleData: results.slice(0, 5),
          message: errors.length > 0 ? errors.join('; ') : 'CSV file is valid',
          details: errors
        });
      })
      .on('error', (error) => {
        errors.push(`File parsing error: ${error.message}`);
        resolve({
          isValid: false,
          rowCount: 0,
          headers: [],
          cleanedHeaders: [],
          detectedSeparator: ',',
          sampleData: [],
          message: `File parsing error: ${error.message}`,
          details: errors
        });
      });
  });
}
