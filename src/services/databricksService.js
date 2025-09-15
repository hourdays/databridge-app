import axios from 'axios';
import { logger } from '../utils/logger.js';

class DatabricksService {
  constructor() {
    this._initialized = false;
    this._api = null;
  }

  _initialize() {
    if (this._initialized) return;

    this.baseURL = process.env.DATABRICKS_HOST;
    this.token = process.env.DATABRICKS_TOKEN;
    this.workspaceId = process.env.DATABRICKS_WORKSPACE_ID;
    this.warehouseId = process.env.DATABRICKS_WAREHOUSE_ID;
    this.jobId = process.env.DATABRICKS_JOB_ID;

    logger.info('Databricks configuration loaded', {
      hasBaseURL: !!this.baseURL,
      hasToken: !!this.token,
      hasWorkspaceId: !!this.workspaceId,
      hasWarehouseId: !!this.warehouseId,
      hasJobId: !!this.jobId,
      baseURL: this.baseURL,
      jobId: this.jobId
    });

    if (!this.baseURL || !this.token) {
      logger.warn('Databricks configuration incomplete', {
        hasBaseURL: !!this.baseURL,
        hasToken: !!this.token
      });
    }

    // Configure axios defaults for API 2.0
    this._api = axios.create({
      baseURL: `${this.baseURL}/api/2.0`,
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });

    // Configure axios defaults for API 2.1 (needed for job output)
    this._api21 = axios.create({
      baseURL: `${this.baseURL}/api/2.1`,
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });

    this._initialized = true;
  }

  get api() {
    this._initialize();
    return this._api;
  }

  get api21() {
    this._initialize();
    return this._api21;
  }

  async healthCheck() {
    this._initialize();
    try {
      const response = await this.api.get('/workspace/list', {
        params: { path: '/' }
      });
      
      logger.info('Databricks health check successful');
      return { status: 'healthy', response: response.data };
      
    } catch (error) {
      logger.error('Databricks health check failed:', error.message);
      throw new Error(`Databricks connection failed: ${error.message}`);
    }
  }

  async triggerReportJob({ uploadId, reportConfig, templateId, priority }) {
    this._initialize();
    try {
      // Use the existing "Generate PDF Report" job
      const jobId = this.jobId || '575180826518239';
      
      // Extract parameters from reportConfig
      const { title, customerName, timePeriod, periodStartDate, periodEndDate, sections } = reportConfig;
      
      // Convert sections to comma-separated string for the notebook
      const selectedSections = Object.entries(sections)
        .filter(([key, value]) => value)
        .map(([key, value]) => {
          // Map section keys to French names as expected by the notebook
          const sectionMap = {
            energyTracking: 'Suivi énergétique',
            correctiveBTTracking: 'Suivi des BT correctifs',
            topFlopSites: 'Top / Flop des sites',
            suspendedPlannedBT: 'BT correctifs en suspens et planifiés',
            preventiveBTAnalysis: 'Analyse des BT préventifs',
            detailedPreventiveBT: 'Suivi détaillé des BT préventifs',
            aiAnalysis: 'Analyse IA'
          };
          return sectionMap[key] || key;
        })
        .join(', ');

      // Prepare job parameters as expected by the notebook
      const jobParameters = {
        'Customer Name': customerName,
        'Period End Date (YYYY-MM-DD)': periodEndDate,
        'Period Start Date (YYYY-MM-DD)': periodStartDate,
        'Report Title': title,
        'Unity Catalog Name': 'hugues_demo',
        'Volume Name': 'downloads',
        'Schema Name': 'casteljaloux',
        'Selected Sections (comma-separated)': selectedSections
      };

      const response = await this.api.post('/jobs/run-now', {
        job_id: jobId,
        notebook_params: jobParameters
      });

      const runId = response.data.run_id;

      logger.info('Databricks job triggered', {
        runId,
        jobId,
        uploadId,
        parameters: jobParameters
      });

      return runId;

    } catch (error) {
      logger.error('Failed to trigger Databricks job:', error);
      throw new Error(`Failed to trigger report generation: ${error.message}`);
    }
  }

  async getJobStatus(runId) {
    this._initialize();
    try {
      const response = await this.api.get(`/jobs/runs/get`, {
        params: { run_id: runId }
      });

      const jobRun = response.data;
      
      return {
        runId: jobRun.run_id,
        state: jobRun.state.life_cycle_state,
        resultState: jobRun.state.result_state,
        startTime: jobRun.start_time,
        endTime: jobRun.end_time,
        error: jobRun.state.state_message,
        tasks: jobRun.tasks || []
      };

    } catch (error) {
      logger.error('Failed to get job status:', error);
      throw new Error(`Failed to get job status: ${error.message}`);
    }
  }

  async getJobOutput(runId) {
    this._initialize();
    try {
      // First, get the job run details using API 2.1 (not 2.0) to get task information
      const jobRun = await this.api21.get(`/jobs/runs/get`, {
        params: { run_id: runId }
      });

      logger.info('Job run details retrieved (API 2.1)', { 
        runId, 
        jobRunId: jobRun.data.run_id,
        jobId: jobRun.data.job_id,
        state: jobRun.data.state,
        format: jobRun.data.format,
        tasks: jobRun.data.tasks,
        runPageUrl: jobRun.data.run_page_url,
        fullResponse: JSON.stringify(jobRun.data, null, 2)
      });

      const tasks = jobRun.data.tasks || [];
      const format = jobRun.data.format;
      
      // For SINGLE_TASK format jobs, we need to use the task run ID
      if (format === 'SINGLE_TASK') {
        logger.info('Detected SINGLE_TASK format job', { runId, format, tasksCount: tasks.length });
        
        if (tasks.length > 0) {
          // We have tasks, use the first one
          const mainTask = tasks[0];
          const taskRunId = mainTask.run_id;
          
          logger.info('Found task in SINGLE_TASK job', { 
            runId, 
            taskRunId, 
            taskName: mainTask.task_key,
            taskDetails: mainTask
          });
          
          // Get the output from the specific task run
          const response = await this.api21.get(`/jobs/runs/get-output`, {
            params: { run_id: taskRunId }
          });

          logger.info('Successfully retrieved output from SINGLE_TASK', { taskRunId });
          return response.data;
        } else {
          // No tasks found in SINGLE_TASK job - this might be a different structure
          logger.warn('SINGLE_TASK job but no tasks found in response', { runId, format });
          
          // Try to get output directly from the job run ID
          try {
            const response = await this.api21.get(`/jobs/runs/get-output`, {
              params: { run_id: runId }
            });
            logger.info('Successfully retrieved output directly from job run ID for SINGLE_TASK', { runId });
            return response.data;
          } catch (directError) {
            logger.warn('Direct approach failed for SINGLE_TASK', { 
              runId, 
              error: directError.message,
              errorResponse: directError.response?.data 
            });
            return null;
          }
        }
      } else if (tasks.length > 0) {
        // Multi-task job - use the traditional approach
        const mainTask = tasks[0];
        const taskRunId = mainTask.run_id;
        
        logger.info('Getting output from main task (multi-task job)', { 
          runId, 
          taskRunId, 
          taskName: mainTask.task_key,
          taskDetails: mainTask
        });
        
        // Get the output from the specific task run
        const response = await this.api21.get(`/jobs/runs/get-output`, {
          params: { run_id: taskRunId }
        });

        logger.info('Successfully retrieved output from multi-task job', { taskRunId });
        return response.data;
      } else {
        // Fallback for other cases
        logger.warn('Unknown job format or no tasks found', { runId, format, tasks: tasks.length });
        return null;
      }

    } catch (error) {
      logger.error('Failed to get job output:', error);
      return null;
    }
  }

  async cancelJob(runId) {
    this._initialize();
    try {
      await this.api.post('/jobs/runs/cancel', {
        run_id: runId
      });

      logger.info('Databricks job cancelled', { runId });
      return true;

    } catch (error) {
      logger.error('Failed to cancel job:', error);
      throw new Error(`Failed to cancel job: ${error.message}`);
    }
  }

  async uploadFileToDatabricks(filePath, targetPath) {
    this._initialize();
    try {
      const fs = await import('fs');
      const FormData = (await import('form-data')).default;
      
      const form = new FormData();
      form.append('file', fs.createReadStream(filePath));
      form.append('path', targetPath);
      form.append('overwrite', 'true');

      const response = await axios.post(
        `${this.baseURL}/api/2.0/dbfs/put`,
        form,
        {
          headers: {
            ...form.getHeaders(),
            'Authorization': `Bearer ${this.token}`
          }
        }
      );

      logger.info('File uploaded to Databricks', { targetPath });
      return response.data;

    } catch (error) {
      logger.error('Failed to upload file to Databricks:', error);
      throw new Error(`Failed to upload file: ${error.message}`);
    }
  }

  async downloadFileFromDatabricks(volumePath, localPath) {
    this._initialize();
    try {
      // Use Unity Catalog Files API instead of DBFS API
      const response = await this.api.get(`/fs/files${volumePath}`, {
        responseType: 'arraybuffer' // Important for binary files like PDFs
      });

      const fs = await import('fs');
      const path = await import('path');
      
      // Ensure directory exists
      const dir = path.dirname(localPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Write file (response.data is already a Buffer for arraybuffer response)
      fs.writeFileSync(localPath, response.data);

      logger.info('File downloaded from Unity Catalog volume', { volumePath, localPath });
      return localPath;

    } catch (error) {
      logger.error('Failed to download file from Unity Catalog volume:', error);
      throw new Error(`Failed to download file: ${error.message}`);
    }
  }

  async listJobs() {
    this._initialize();
    try {
      const response = await this.api.get('/jobs/list', {
        params: { limit: 100 }
      });

      return response.data.jobs || [];

    } catch (error) {
      logger.error('Failed to list jobs:', error);
      throw new Error(`Failed to list jobs: ${error.message}`);
    }
  }

  async getJobDetails(jobId) {
    this._initialize();
    try {
      const response = await this.api.get('/jobs/get', {
        params: { job_id: jobId }
      });

      return response.data;

    } catch (error) {
      logger.error('Failed to get job details:', error);
      throw new Error(`Failed to get job details: ${error.message}`);
    }
  }

  // SQL Warehouses don't use node types or worker counts
  // Priority affects timeout and concurrent runs instead

  getTimeoutForPriority(priority) {
    const timeouts = {
      low: 3600,    // 1 hour
      normal: 1800, // 30 minutes
      high: 900,    // 15 minutes
      urgent: 600   // 10 minutes
    };
    return timeouts[priority] || timeouts.normal;
  }
}

export const databricksService = new DatabricksService();
