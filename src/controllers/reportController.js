import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';
import { databricksService } from '../services/databricksService.js';
import { reportService } from '../services/reportService.js';

class ReportController {
  // Store report status in memory (in production, use Redis or database)
  reportStatus = new Map();

  async generateReport(req, res) {
    try {
      const {
        uploadId,
        reportConfig,
        templateId = 'default',
        priority = 'normal'
      } = req.body;

      if (!uploadId || !reportConfig) {
        return res.status(400).json({
          error: 'Missing required fields',
          message: 'uploadId and reportConfig are required'
        });
      }

      // Validate required report config fields
      const { title, customerName, timePeriod, periodStartDate, periodEndDate, sections } = reportConfig;
      
      if (!title || !customerName || !timePeriod || !periodStartDate || !periodEndDate) {
        return res.status(400).json({
          error: 'Missing required report configuration',
          message: 'title, customerName, timePeriod, periodStartDate, and periodEndDate are required'
        });
      }

      const reportId = uuidv4();

      // Initialize report status
      this.reportStatus.set(reportId, {
        id: reportId,
        uploadId,
        status: 'queued',
        templateId,
        priority,
        config: reportConfig,
        createdAt: new Date().toISOString(),
        progress: 0,
        error: null,
        downloadUrl: null
      });

      // Start report generation asynchronously
      this.processReport(reportId, uploadId, reportConfig, templateId, priority);

      res.status(202).json({
        message: 'Report generation started',
        reportId,
        status: 'queued',
        estimatedTime: this.getEstimatedTime(priority)
      });

    } catch (error) {
      logger.error('Report generation error:', error);
      res.status(500).json({
        error: 'Report generation failed',
        message: error.message
      });
    }
  }

  async processReport(reportId, uploadId, reportConfig, templateId, priority) {
    try {
      // Update status to processing
      this.reportStatus.set(reportId, {
        ...this.reportStatus.get(reportId),
        status: 'processing',
        progress: 10
      });

      // Trigger Databricks job
      const jobRunId = await databricksService.triggerReportJob({
        uploadId,
        reportConfig,
        templateId,
        priority
      });

      // Update status with job info
      this.reportStatus.set(reportId, {
        ...this.reportStatus.get(reportId),
        jobRunId,
        progress: 30
      });

      // Monitor job progress
      await this.monitorJobProgress(reportId, jobRunId);

    } catch (error) {
      logger.error('Report processing error:', error);
      
      this.reportStatus.set(reportId, {
        ...this.reportStatus.get(reportId),
        status: 'error',
        error: error.message,
        completedAt: new Date().toISOString()
      });
    }
  }

  async monitorJobProgress(reportId, jobRunId) {
    try {
      let isComplete = false;
      let attempts = 0;
      const maxAttempts = 120; // 10 minutes max

      while (!isComplete && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
        
        const jobStatus = await databricksService.getJobStatus(jobRunId);
        attempts++;

        logger.info('Job status check', { 
          reportId, 
          jobRunId, 
          attempt: attempts, 
          state: jobStatus.state, 
          resultState: jobStatus.resultState 
        });

        // Only update progress if job is still running
        if (jobStatus.state === 'RUNNING' || jobStatus.state === 'PENDING' || jobStatus.state === 'TERMINATING') {
          const progress = Math.min(30 + (attempts * 2), 90);
          
          this.reportStatus.set(reportId, {
            ...this.reportStatus.get(reportId),
            progress,
            jobStatus: jobStatus.state
          });
        }

        // Check for successful completion - handle both state and resultState
        if (jobStatus.state === 'TERMINATED' && jobStatus.resultState === 'SUCCESS') {
          isComplete = true;
          
          try {
            // Get the job output to extract the actual PDF path
            let actualPdfPath = null;
            let pdfName = `DataBridge_Report_${reportId}.pdf`; // Initialize with default
            try {
              const jobOutput = await databricksService.getJobOutput(jobRunId);
              logger.info('Job output received', { reportId, jobRunId, output: jobOutput });
              
              if (jobOutput) {
                // Extract the PDF path from the notebook output
                if (jobOutput.notebook_output && jobOutput.notebook_output.result) {
                  const result = jobOutput.notebook_output.result;
                  
                  // Try to parse the result as JSON (since notebook returns json.dumps())
                  try {
                    const parsedResult = JSON.parse(result);
                    if (parsedResult.pdf_path) {
                      actualPdfPath = parsedResult.pdf_path;
                      pdfName = parsedResult.pdf_name || `DataBridge_Report_${reportId}.pdf`; // Store the actual PDF name
                      logger.info('Extracted PDF path and name from notebook JSON output', { 
                        reportId, 
                        actualPdfPath, 
                        pdfName: pdfName 
                      });
                    }
                  } catch (jsonError) {
                    // If it's not JSON, try direct property access
                    if (result.pdf_path) {
                      actualPdfPath = result.pdf_path;
                      logger.info('Extracted PDF path from notebook output (direct)', { reportId, actualPdfPath });
                    }
                  }
                }
              } else {
                logger.info('No job output available, will try to find PDF by listing directory', { reportId });
              }
            } catch (outputError) {
              logger.warn('Failed to get job output, will try to find PDF by listing directory', { reportId, error: outputError.message });
            }
            
            // Download the PDF from Databricks to local storage using the actual path and name
            await reportService.downloadPdfFromDatabricks(reportId, actualPdfPath, pdfName);
            
            // Generate download URL
            const downloadUrl = await reportService.generateDownloadUrl(reportId);
            
            this.reportStatus.set(reportId, {
              ...this.reportStatus.get(reportId),
              status: 'completed',
              progress: 100,
              downloadUrl,
              pdfName: pdfName, // Store the actual PDF name
              completedAt: new Date().toISOString()
            });

            logger.info('Report generation completed and PDF downloaded', { reportId, jobRunId, actualPdfPath });
          } catch (downloadError) {
            logger.error('Failed to download PDF, but job completed successfully', { reportId, jobRunId, error: downloadError.message });
            
            // Still mark as completed even if download fails
            const downloadUrl = await reportService.generateDownloadUrl(reportId);
            this.reportStatus.set(reportId, {
              ...this.reportStatus.get(reportId),
              status: 'completed',
              progress: 100,
              downloadUrl,
              pdfName: `DataBridge_Report_${reportId}.pdf`, // Fallback PDF name
              completedAt: new Date().toISOString()
            });
          }
          
          break; // Exit the loop immediately

        } else if (jobStatus.state === 'TERMINATED' && (jobStatus.resultState === 'FAILED' || jobStatus.resultState === 'CANCELLED')) {
          isComplete = true;
          
          this.reportStatus.set(reportId, {
            ...this.reportStatus.get(reportId),
            status: 'error',
            error: jobStatus.error || 'Job failed',
            completedAt: new Date().toISOString()
          });

          logger.error('Report generation failed', { reportId, jobRunId, error: jobStatus.error });
          break; // Exit the loop immediately
        }
      }

      if (attempts >= maxAttempts) {
        this.reportStatus.set(reportId, {
          ...this.reportStatus.get(reportId),
          status: 'timeout',
          error: 'Report generation timed out',
          completedAt: new Date().toISOString()
        });
      }

    } catch (error) {
      logger.error('Job monitoring error:', error);
      
      this.reportStatus.set(reportId, {
        ...this.reportStatus.get(reportId),
        status: 'error',
        error: error.message,
        completedAt: new Date().toISOString()
      });
    }
  }

  async getReportStatus(req, res) {
    try {
      const { reportId } = req.params;
      const status = this.reportStatus.get(reportId);

      if (!status) {
        return res.status(404).json({
          error: 'Report not found',
          message: 'Report ID not found or expired'
        });
      }

      res.json(status);

    } catch (error) {
      logger.error('Get report status error:', error);
      res.status(500).json({
        error: 'Failed to get report status',
        message: error.message
      });
    }
  }

  async downloadReport(req, res) {
    try {
      const { reportId } = req.params;
      const status = this.reportStatus.get(reportId);

      if (!status) {
        return res.status(404).json({
          error: 'Report not found',
          message: 'Report ID not found or expired'
        });
      }

      if (status.status !== 'completed') {
        return res.status(400).json({
          error: 'Report not ready',
          message: 'Report is not yet completed'
        });
      }

      // Serve the PDF file directly
      try {
        const pdfName = status.pdfName || `DataBridge_Report_${reportId}.pdf`; // Use the actual PDF name from Databricks
        const reportPath = await reportService.getReportFile(reportId, pdfName);
        
        // Set appropriate headers for PDF download
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${pdfName}"`);
        
        // Stream the file to the response
        const fs = await import('fs');
        const fileStream = fs.createReadStream(reportPath);
        fileStream.pipe(res);
        
        logger.info('PDF file served for download', { reportId, pdfName });
        
      } catch (fileError) {
        logger.error('Failed to serve PDF file:', fileError);
        res.status(500).json({
          error: 'Download failed',
          message: 'Failed to serve PDF file'
        });
      }

    } catch (error) {
      logger.error('Download report error:', error);
      res.status(500).json({
        error: 'Download failed',
        message: error.message
      });
    }
  }

  async listReports(req, res) {
    try {
      const { status, limit = 50, offset = 0 } = req.query;
      
      let reports = Array.from(this.reportStatus.values());
      
      if (status) {
        reports = reports.filter(report => report.status === status);
      }
      
      // Sort by creation date (newest first)
      reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      
      // Pagination
      const paginatedReports = reports.slice(parseInt(offset), parseInt(offset) + parseInt(limit));
      
      res.json({
        reports: paginatedReports,
        total: reports.length,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

    } catch (error) {
      logger.error('List reports error:', error);
      res.status(500).json({
        error: 'Failed to list reports',
        message: error.message
      });
    }
  }

  async getReportDetails(req, res) {
    try {
      const { reportId } = req.params;
      const status = this.reportStatus.get(reportId);

      if (!status) {
        return res.status(404).json({
          error: 'Report not found',
          message: 'Report ID not found or expired'
        });
      }

      res.json(status);

    } catch (error) {
      logger.error('Get report details error:', error);
      res.status(500).json({
        error: 'Failed to get report details',
        message: error.message
      });
    }
  }

  async cancelReport(req, res) {
    try {
      const { reportId } = req.params;
      const status = this.reportStatus.get(reportId);

      if (!status) {
        return res.status(404).json({
          error: 'Report not found',
          message: 'Report ID not found or expired'
        });
      }

      if (status.status === 'completed' || status.status === 'error') {
        return res.status(400).json({
          error: 'Cannot cancel report',
          message: 'Report is already completed or failed'
        });
      }

      // Cancel Databricks job if running
      if (status.jobRunId) {
        await databricksService.cancelJob(status.jobRunId);
      }

      // Update status
      this.reportStatus.set(reportId, {
        ...status,
        status: 'cancelled',
        cancelledAt: new Date().toISOString()
      });

      res.json({
        message: 'Report cancelled successfully',
        reportId,
        status: 'cancelled'
      });

    } catch (error) {
      logger.error('Cancel report error:', error);
      res.status(500).json({
        error: 'Failed to cancel report',
        message: error.message
      });
    }
  }

  async getTemplates(req, res) {
    try {
      const templates = await reportService.getTemplates();
      res.json({ templates });

    } catch (error) {
      logger.error('Get templates error:', error);
      res.status(500).json({
        error: 'Failed to get templates',
        message: error.message
      });
    }
  }

  async getConfigOptions(req, res) {
    try {
      const options = {
        timePeriods: [
          { value: 'daily', label: 'Daily' },
          { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' },
          { value: 'quarterly', label: 'Quarterly' },
          { value: 'yearly', label: 'Yearly' },
          { value: 'custom', label: 'Custom Range' }
        ],
        formats: [
          { value: 'executive', label: 'Executive Summary' },
          { value: 'detailed', label: 'Detailed Report' },
          { value: 'dashboard', label: 'Dashboard View' },
          { value: 'analytics', label: 'Analytics Report' }
        ],
        priorities: [
          { value: 'low', label: 'Low Priority' },
          { value: 'normal', label: 'Normal Priority' },
          { value: 'high', label: 'High Priority' },
          { value: 'urgent', label: 'Urgent' }
        ]
      };

      res.json(options);

    } catch (error) {
      logger.error('Get config options error:', error);
      res.status(500).json({
        error: 'Failed to get config options',
        message: error.message
      });
    }
  }

  getEstimatedTime(priority) {
    const estimates = {
      low: '10-15 minutes',
      normal: '5-10 minutes',
      high: '2-5 minutes',
      urgent: '1-2 minutes'
    };
    return estimates[priority] || estimates.normal;
  }
}

export const reportController = new ReportController();
