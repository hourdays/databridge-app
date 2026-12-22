// CommonJS version of DatabricksService
const axios = require('axios');

class DatabricksService {
  constructor() {
    this._initialized = false;
    this._api = null;
    this._api21 = null;
  }

  _initialize() {
    if (this._initialized) return;

    // Use the environment variables that match the quiz app pattern
    this.baseURL = process.env.DATABRICKS_WORKSPACE_URL || process.env.DATABRICKS_HOST;
    this.token = process.env.DATABRICKS_ACCESS_TOKEN || process.env.DATABRICKS_TOKEN;
    
    // Ensure baseURL has proper protocol
    if (this.baseURL && !this.baseURL.startsWith('http')) {
      this.baseURL = 'https://' + this.baseURL;
    }
    this.workspaceId = process.env.DATABRICKS_WORKSPACE_ID;
    this.warehouseId = process.env.DATABRICKS_WAREHOUSE_ID;
    this.jobId = process.env.DATABRICKS_JOB_ID;

    console.log('Databricks configuration loaded', {
      hasBaseURL: !!this.baseURL,
      hasToken: !!this.token,
      hasWorkspaceId: !!this.workspaceId,
      hasWarehouseId: !!this.warehouseId,
      hasJobId: !!this.jobId,
      baseURL: this.baseURL,
      jobId: this.jobId,
      tokenLength: this.token ? this.token.length : 0,
      tokenStart: this.token ? this.token.substring(0, 20) + '...' : 'NONE'
    });

    if (!this.baseURL || !this.token) {
      console.warn('Databricks configuration incomplete - running in mock mode', {
        hasBaseURL: !!this.baseURL,
        hasToken: !!this.token,
        availableEnvVars: Object.keys(process.env).filter(key => key.includes('DATABRICKS'))
      });
      
      if (!this.token) {
        console.error('DATABRICKS_ACCESS_TOKEN or DATABRICKS_TOKEN not found in environment variables');
        console.error('Available environment variables:', Object.keys(process.env).filter(key => key.includes('DATABRICKS')));
      }
      
      this._initialized = true;
      return;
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

    // Configure axios defaults for API 2.1 (needed for Unity Catalog volumes and job output)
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

  async triggerReportJob({ uploadId, reportConfig, templateId = 'default', priority = 'normal' }) {
    this._initialize();
    
    if (!this._api || !this.jobId) {
      console.log('Databricks not configured - returning mock job result');
      return {
        run_id: 'mock-run-' + Date.now(),
        number_in_job: 1
      };
    }

    try {
      // Extract parameters from reportConfig (like alpha version)
      const { title, customerName, timePeriod, periodStartDate, periodEndDate, sections } = reportConfig;
      
      // Convert sections to comma-separated string for the notebook (like alpha version)
      const selectedSections = Object.entries(sections || {})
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

      // Prepare job parameters as expected by the notebook (like alpha version)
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
      
      console.log('Triggering Databricks job', {
        jobId: this.jobId,
        uploadId,
        customerName,
        jobParameters,
        templateId,
        priority
      });

      const response = await this._api.post(`/jobs/run-now`, {
        job_id: this.jobId,
        notebook_params: jobParameters
      });

      console.log('Job triggered successfully', response.data);
      return response.data;

    } catch (error) {
      console.error('Error triggering job:', error.response?.data || error.message);
      throw new Error(`Failed to trigger job: ${error.response?.data?.message || error.message}`);
    }
  }

  async getJobStatus(runId) {
    this._initialize();
    
    if (!this._api) {
      console.log('Databricks not configured - returning mock job status');
      return {
        runId: runId,
        state: {
          life_cycle_state: 'TERMINATED',
          result_state: 'SUCCESS'
        },
        startTime: Date.now() - 60000,
        endTime: Date.now()
      };
    }

    try {
      const response = await this._api.get(`/jobs/runs/get`, {
        params: { run_id: runId }
      });

      return {
        runId: response.data.run_id,
        state: response.data.state,
        startTime: response.data.start_time,
        endTime: response.data.end_time,
        resultState: response.data.state.result_state,
        lifeCycleState: response.data.state.life_cycle_state
      };

    } catch (error) {
      console.error('Error getting job status:', error.response?.data || error.message);
      throw new Error(`Failed to get job status: ${error.response?.data?.message || error.message}`);
    }
  }

  async getJobOutput(runId) {
    this._initialize();
    
    if (!this._api21) {
      console.log('Databricks not configured - returning mock job output');
      return {
        run_id: runId,
        notebook_output: {
          result: 'Mock PDF generated successfully'
        }
      };
    }

    try {
      // First, get the job run details using API 2.1 to get task information (like alpha version)
      const jobRun = await this._api21.get(`/jobs/runs/get`, {
        params: { run_id: runId }
      });

      console.log('Job run details retrieved (API 2.1)', { 
        runId, 
        jobRunId: jobRun.data.run_id,
        jobId: jobRun.data.job_id,
        state: jobRun.data.state,
        format: jobRun.data.format,
        tasks: jobRun.data.tasks
      });

      const tasks = jobRun.data.tasks || [];
      const format = jobRun.data.format;
      
      // For SINGLE_TASK format jobs, we need to use the task run ID (like alpha version)
      if (format === 'SINGLE_TASK') {
        console.log('Detected SINGLE_TASK format job', { runId, format, tasksCount: tasks.length });
        
        if (tasks.length > 0) {
          // We have tasks, use the first one
          const mainTask = tasks[0];
          const taskRunId = mainTask.run_id;
          
          console.log('Found task in SINGLE_TASK job', { 
            runId, 
            taskRunId, 
            taskName: mainTask.task_key
          });
          
          // Get the output from the specific task run (like alpha version)
          const response = await this._api21.get(`/jobs/runs/get-output`, {
            params: { run_id: taskRunId }
          });

          console.log('Successfully retrieved output from SINGLE_TASK', { taskRunId });
          return response.data;
        } else {
          // No tasks found in SINGLE_TASK job - this might be a different structure
          console.log('SINGLE_TASK job but no tasks found in response', { runId, format });
          
          // Try to get output directly from the job run ID
          try {
            const response = await this._api21.get(`/jobs/runs/get-output`, {
              params: { run_id: runId }
            });
            console.log('Successfully retrieved output directly from job run ID for SINGLE_TASK', { runId });
            return response.data;
          } catch (directError) {
            console.warn('Direct approach failed for SINGLE_TASK', { 
              runId, 
              error: directError.message,
              errorResponse: directError.response?.data 
            });
            return null;
          }
        }
      } else if (tasks.length > 0) {
        // Multi-task job - use the traditional approach (like alpha version)
        const mainTask = tasks[0];
        const taskRunId = mainTask.run_id;
        
        console.log('Getting output from main task (multi-task job)', { 
          runId, 
          taskRunId, 
          taskName: mainTask.task_key,
          taskDetails: mainTask
        });
        
        // Get the output from the specific task run
        const response = await this._api21.get(`/jobs/runs/get-output`, {
          params: { run_id: taskRunId }
        });

        console.log('Successfully retrieved output from multi-task job', { taskRunId });
        console.log('Job output data:', JSON.stringify(response.data, null, 2));
        return response.data;
      } else {
        // Fallback for other cases
        console.warn('Unknown job format or no tasks found', { runId, format, tasks: tasks.length });
        return null;
      }

    } catch (error) {
      console.error('Error getting job output:', error.response?.data || error.message);
      throw new Error(`Failed to get job output: ${error.response?.data?.message || error.message}`);
    }
  }

  async searchSchemas(query) {
    this._initialize();
    
    if (!this._api) {
      console.log('Databricks not configured - returning mock schemas');
      return [
        {
          name: 'casteljaloux',
          catalog: 'hugues_demo',
          comment: 'Casteljaloux data schema',
          properties: {}
        }
      ];
    }

    try {
      // Search for schemas in Unity Catalog
      const response = await this._api.get('/unity-catalog/schemas', {
        params: {
          catalog_name: 'hugues_demo',
          name_pattern: `*${query}*`
        }
      });

      return response.data.schemas || [];

    } catch (error) {
      console.error('Error searching schemas:', error.response?.data || error.message);
      throw new Error(`Failed to search schemas: ${error.response?.data?.message || error.message}`);
    }
  }

  async extractClientAndSearchSchemas(uploadId) {
    this._initialize();
    
    if (!this._api) {
      console.log('Databricks not configured - returning mock client extraction');
      return {
        clientInfo: {
          original: 'casteljaloux',
          normalized: 'casteljaloux',
          column: 'client_name',
          confidence: 0.95
        },
        hasExactMatch: true,
        suggestions: {
          exact: [
            {
              name: 'casteljaloux',
              catalog: 'hugues_demo',
              comment: 'Casteljaloux data schema',
              properties: {}
            }
          ],
          partial: [],
          all: []
        }
      };
    }

    try {
      // This would analyze the uploaded CSV file to extract client name
      // For now, return a mock response
      const clientName = 'casteljaloux';
      const schemas = await this.searchSchemas(clientName);
      
      const hasExactMatch = schemas.some(schema => 
        schema.name.toLowerCase() === clientName.toLowerCase()
      );
      
      const exact = schemas.filter(schema => 
        schema.name.toLowerCase() === clientName.toLowerCase()
      );
      
      const partial = schemas.filter(schema => 
        schema.name.toLowerCase().includes(clientName.toLowerCase()) &&
        schema.name.toLowerCase() !== clientName.toLowerCase()
      );

      return {
        clientInfo: {
          original: clientName,
          normalized: clientName,
          column: 'client_name',
          confidence: 0.95
        },
        hasExactMatch: hasExactMatch,
        suggestions: {
          exact: exact,
          partial: partial,
          all: schemas
        }
      };

    } catch (error) {
      console.error('Error extracting client and searching schemas:', error);
      throw new Error(`Failed to extract client: ${error.message}`);
    }
  }

  extractPdfUrl(jobOutput) {
    try {
      console.log('Extracting PDF URL from job output:', JSON.stringify(jobOutput, null, 2));
      
      // Check if jobOutput has notebook_output
      if (jobOutput && jobOutput.notebook_output) {
        const notebookOutput = jobOutput.notebook_output;
        console.log('Notebook output found:', notebookOutput);
        
        // Check if there's a result field
        if (notebookOutput.result) {
          console.log('Notebook result found:', notebookOutput.result);
          
          try {
            // Try to parse the result as JSON
            const result = JSON.parse(notebookOutput.result);
            console.log('Parsed notebook result:', result);
            
            if (result.pdf_path) {
              console.log('PDF path found in result:', result.pdf_path);
              return result.pdf_path;
            }
          } catch (parseError) {
            console.log('Could not parse notebook result as JSON:', parseError.message);
            console.log('Raw result:', notebookOutput.result);
          }
        }
      }
      
      // Check if jobOutput has any other structure
      if (jobOutput && typeof jobOutput === 'object') {
        console.log('Checking jobOutput for PDF path...');
        const jsonString = JSON.stringify(jobOutput);
        const pdfPathMatch = jsonString.match(/"pdf_path":\s*"([^"]+)"/);
        if (pdfPathMatch) {
          console.log('PDF path found via regex:', pdfPathMatch[1]);
          return pdfPathMatch[1];
        }
      }
      
      console.log('No PDF path found in job output');
      return '#';
      
    } catch (error) {
      console.error('Error extracting PDF URL:', error);
      return '#';
    }
  }

  async uploadFileToVolume(filePath, fileName, volumePath = '/Volumes/hugues_demo/casteljaloux/uploads/') {
    this._initialize();
    
    if (!this._api) {
      console.log('Databricks not configured - returning mock file upload');
      return {
        success: true,
        filePath: volumePath + fileName,
        message: 'File uploaded successfully (mock)'
      };
    }

    try {
      // Use Unity Catalog Files API like the alpha version 0.1.0 (this is what actually worked!)
      const fs = require('fs');
      
      // Create timestamped subdirectory (YYYY-MM-DD_HH-MM-SS) like alpha version
      const now = new Date();
      const timestamp = now.toISOString()
        .replace('T', '_')
        .replace(/:/g, '-')
        .split('.')[0]; // Remove milliseconds
      
      // Use the same structure as alpha version: /Volumes/hugues_demo/casteljaloux/uploads/CSVs/YYYY-MM-DD_HH-MM-SS/
      const csvSubdirectory = 'CSVs';
      const fullPath = `${volumePath}${csvSubdirectory}/${timestamp}/${fileName}`;
      
      // Read file content as buffer
      const fileBuffer = fs.readFileSync(filePath);

      // Use Unity Catalog Files API with PUT request (like alpha version)
      const response = await this._api.put(`/fs/files${fullPath}`, fileBuffer, {
        headers: {
          'Content-Type': 'application/octet-stream'
        }
      });

      console.log('File uploaded to Unity Catalog volume with timestamped directory (like alpha version):', fullPath);
      
      return {
        success: true,
        filePath: fullPath,
        message: 'File uploaded successfully to Unity Catalog volume with timestamped directory'
      };

    } catch (error) {
      console.error('Error uploading file to Unity Catalog volume:', error.response?.data || error.message);
      throw new Error(`Failed to upload file: ${error.response?.data?.message || error.message}`);
    }
  }

  async downloadFileFromDatabricks(volumePath, localPath) {
    this._initialize();
    
    if (!this._api) {
      console.log('Databricks not configured - returning mock file download');
      return localPath;
    }

    try {
      // Use Unity Catalog Files API to download the file
      const response = await this._api.get(`/fs/files${volumePath}`, {
        responseType: 'arraybuffer' // Important for binary files like PDFs
      });

      const fs = require('fs');
      const path = require('path');
      
      // Ensure directory exists
      const dir = path.dirname(localPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Write file (response.data is already a Buffer for arraybuffer response)
      fs.writeFileSync(localPath, response.data);

      console.log('File downloaded from Unity Catalog volume', { volumePath, localPath });
      return localPath;

    } catch (error) {
      console.error('Failed to download file from Unity Catalog volume:', error.response?.data || error.message);
      throw new Error(`Failed to download file: ${error.response?.data?.message || error.message}`);
    }
  }
}

module.exports = DatabricksService;
