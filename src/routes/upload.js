import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { fileTypeFromFile } from 'file-type';
import csv from 'csv-parser';
import { logger } from '../utils/logger.js';
import { validateCSVFile } from '../middleware/fileValidation.js';
import { uploadController } from '../controllers/uploadController.js';

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = process.env.UPLOAD_PATH || '/tmp/uploads';
    
    // Create upload directory if it doesn't exist
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${Date.now()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    // Check file type - be more lenient
    const allowedTypes = ['csv', 'txt'];
    const fileExt = path.extname(file.originalname).toLowerCase().substring(1);
    
    if (allowedTypes.includes(fileExt)) {
      cb(null, true);
    } else {
      cb(new Error(`File type .${fileExt} is not allowed. Allowed types: ${allowedTypes.join(', ')}`), false);
    }
  }
});

// Upload CSV file
router.post('/csv', upload.single('csvFile'), validateCSVFile, uploadController.uploadCSV);

// Get upload status
router.get('/status/:uploadId', uploadController.getUploadStatus);

// Validate CSV structure
router.post('/validate', upload.single('csvFile'), validateCSVFile, uploadController.validateCSV);

// Get supported file types
router.get('/supported-types', (req, res) => {
  res.json({
    supportedTypes: (process.env.ALLOWED_FILE_TYPES || 'csv').split(','),
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024,
    maxFileSizeMB: Math.round((parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024) / (1024 * 1024))
  });
});

// Extract client data from uploaded CSV
router.get('/:uploadId/extract-client', uploadController.extractClientData);

export default router;
