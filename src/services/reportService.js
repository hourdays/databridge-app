import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';

class ReportService {
  constructor() {
    this.reportsPath = process.env.REPORTS_PATH || '/tmp/reports';
    this.ensureReportsDirectory();
  }

  ensureReportsDirectory() {
    if (!fs.existsSync(this.reportsPath)) {
      fs.mkdirSync(this.reportsPath, { recursive: true });
      logger.info('Created reports directory', { path: this.reportsPath });
    }
  }

  async generateDownloadUrl(reportId) {
    try {
      // Generate a local download URL that will serve the PDF from the public folder
      const downloadUrl = `/api/reports/download/${reportId}`;
      
      logger.info('Generated local download URL', { reportId, downloadUrl });
      return downloadUrl;

    } catch (error) {
      logger.error('Failed to generate download URL:', error);
      throw new Error(`Failed to generate download URL: ${error.message}`);
    }
  }

  async downloadPdfFromDatabricks(reportId, actualPdfPath = null, pdfName = null) {
    try {
      // Import databricksService here to avoid circular dependency
      const { databricksService } = await import('./databricksService.js');
      
      let volumePath;
      let localFilename;
      
      if (actualPdfPath && pdfName) {
        // Use the actual path and name returned by the notebook
        volumePath = actualPdfPath;
        localFilename = pdfName; // Use the actual PDF name for local storage
        logger.info('Using actual PDF path and name from notebook output', { reportId, volumePath, localFilename });
      } else {
        // Fallback: Generate the expected filename based on the current timestamp
        const now = new Date();
        const timestamp = now.toISOString().replace(/[:.]/g, '').slice(0, 15);
        localFilename = `DataBridge_${timestamp}.pdf`;
        volumePath = `/Volumes/hugues_demo/casteljaloux/downloads/reports/${localFilename}`;
        logger.info('Using fallback PDF path with timestamp', { reportId, volumePath, localFilename });
      }
      
      // Local path where we'll save the PDF
      const localPath = path.join(this.reportsPath, localFilename);
      
      // Download the file from Unity Catalog volume
      await databricksService.downloadFileFromDatabricks(volumePath, localPath);
      
      logger.info('PDF downloaded from Unity Catalog volume', { reportId, volumePath, localPath });
      return localPath;

    } catch (error) {
      logger.error('Failed to download PDF from Unity Catalog volume:', error);
      throw new Error(`Failed to download PDF from Unity Catalog volume: ${error.message}`);
    }
  }

  async getReportFile(reportId, pdfName = null) {
    try {
      let localPath;
      if (pdfName) {
        // Use the actual PDF name if provided
        localPath = path.join(this.reportsPath, pdfName);
      } else {
        // Fallback to reportId-based filename
        localPath = path.join(this.reportsPath, `${reportId}.pdf`);
      }
      
      // Check if file exists
      const fs = await import('fs');
      if (!fs.existsSync(localPath)) {
        throw new Error(`Report file not found at ${localPath}`);
      }
      
      return localPath;
    } catch (error) {
      logger.error('Failed to get report file:', error);
      throw new Error(`Failed to get report file: ${error.message}`);
    }
  }

  async getTemplates() {
    try {
      const templates = [
        {
          id: 'executive',
          name: 'Executive Summary',
          description: 'High-level overview with key metrics and insights',
          features: ['Summary statistics', 'Key trends', 'Executive dashboard'],
          estimatedTime: '2-5 minutes'
        },
        {
          id: 'detailed',
          name: 'Detailed Report',
          description: 'Comprehensive analysis with full data breakdown',
          features: ['Complete data analysis', 'Detailed charts', 'Raw data tables'],
          estimatedTime: '5-10 minutes'
        },
        {
          id: 'dashboard',
          name: 'Dashboard View',
          description: 'Interactive dashboard-style visualization',
          features: ['Interactive charts', 'Filterable data', 'Real-time metrics'],
          estimatedTime: '3-7 minutes'
        },
        {
          id: 'analytics',
          name: 'Analytics Report',
          description: 'Advanced statistical analysis and insights',
          features: ['Statistical analysis', 'Trend analysis', 'Predictive insights'],
          estimatedTime: '7-15 minutes'
        }
      ];

      return templates;

    } catch (error) {
      logger.error('Failed to get templates:', error);
      throw new Error(`Failed to get templates: ${error.message}`);
    }
  }

  async createReportFile(reportId, data) {
    try {
      const reportPath = path.join(this.reportsPath, `${reportId}.pdf`);
      
      // In a real implementation, this would generate the actual PDF
      // For now, create a placeholder file
      const placeholderContent = `DataBridge Report
Report ID: ${reportId}
Generated: ${new Date().toISOString()}
Status: Generated successfully

This is a placeholder for the actual PDF report.
In production, this would contain the generated PDF content.`;

      fs.writeFileSync(reportPath, placeholderContent);
      
      logger.info('Report file created', { reportId, reportPath });
      return reportPath;

    } catch (error) {
      logger.error('Failed to create report file:', error);
      throw new Error(`Failed to create report file: ${error.message}`);
    }
  }


  async deleteReportFile(reportId) {
    try {
      const reportPath = path.join(this.reportsPath, `${reportId}.pdf`);
      
      if (fs.existsSync(reportPath)) {
        fs.unlinkSync(reportPath);
        logger.info('Report file deleted', { reportId, reportPath });
        return true;
      }

      return false;

    } catch (error) {
      logger.error('Failed to delete report file:', error);
      throw new Error(`Failed to delete report file: ${error.message}`);
    }
  }

  async cleanupOldReports(maxAge = 7 * 24 * 60 * 60 * 1000) { // 7 days
    try {
      const files = fs.readdirSync(this.reportsPath);
      const now = Date.now();
      let cleanedCount = 0;

      for (const file of files) {
        const filePath = path.join(this.reportsPath, file);
        const stats = fs.statSync(filePath);
        
        if (now - stats.mtime.getTime() > maxAge) {
          fs.unlinkSync(filePath);
          cleanedCount++;
        }
      }

      if (cleanedCount > 0) {
        logger.info('Cleaned up old reports', { cleanedCount });
      }

      return cleanedCount;

    } catch (error) {
      logger.error('Failed to cleanup old reports:', error);
      throw new Error(`Failed to cleanup old reports: ${error.message}`);
    }
  }

  async getReportStats() {
    try {
      const files = fs.readdirSync(this.reportsPath);
      const stats = {
        totalReports: files.length,
        totalSize: 0,
        oldestReport: null,
        newestReport: null
      };

      let oldestTime = Infinity;
      let newestTime = 0;

      for (const file of files) {
        const filePath = path.join(this.reportsPath, file);
        const fileStats = fs.statSync(filePath);
        
        stats.totalSize += fileStats.size;
        
        const fileTime = fileStats.mtime.getTime();
        if (fileTime < oldestTime) {
          oldestTime = fileTime;
          stats.oldestReport = fileStats.mtime;
        }
        if (fileTime > newestTime) {
          newestTime = fileTime;
          stats.newestReport = fileStats.mtime;
        }
      }

      stats.totalSizeMB = Math.round(stats.totalSize / (1024 * 1024) * 100) / 100;

      return stats;

    } catch (error) {
      logger.error('Failed to get report stats:', error);
      throw new Error(`Failed to get report stats: ${error.message}`);
    }
  }
}

export const reportService = new ReportService();
