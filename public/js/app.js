// DataBridge Frontend Application
class DataBridgeApp {
  constructor() {
    this.currentStep = 1;
    this.uploadedFile = null;
    this.uploadId = null;
    this.reportId = null;
    this.statusCheckInterval = null;
    this.clientInfo = null;
    this.selectedSchema = null;
    this.currentLanguage = 'en';
    this.translations = {};
    
    this.init();
  }

  init() {
    this.initializeLanguage();
    this.bindEvents();
    this.updateStepDisplay();
    this.initializeButtonStates();
  }

  bindEvents() {
    // File upload events
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('file-input');
    const browseBtn = document.getElementById('browse-btn');
    const removeFileBtn = document.getElementById('remove-file-btn');

    uploadArea.addEventListener('click', () => fileInput.click());
    browseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });
    fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
    removeFileBtn.addEventListener('click', () => this.removeFile());

    // Drag and drop events
    uploadArea.addEventListener('dragover', (e) => this.handleDragOver(e));
    uploadArea.addEventListener('dragleave', (e) => this.handleDragLeave(e));
    uploadArea.addEventListener('drop', (e) => this.handleDrop(e));

    // Step navigation
    document.getElementById('next-step-1').addEventListener('click', () => this.nextStep());
    document.getElementById('prev-step-2').addEventListener('click', () => this.prevStep());
    document.getElementById('next-step-2').addEventListener('click', () => this.nextStep());
    document.getElementById('prev-step-3').addEventListener('click', () => this.prevStep());
    document.getElementById('prev-step-4').addEventListener('click', () => this.prevStep());

    // Report generation
    document.getElementById('generate-report').addEventListener('click', () => this.generateReport());
    document.getElementById('download-report').addEventListener('click', () => this.downloadReport());
    document.getElementById('cancel-report').addEventListener('click', () => this.cancelReport());

    // Form events
    document.getElementById('report-title').addEventListener('input', () => this.updateTitlePreview());
    document.getElementById('customer-name').addEventListener('input', () => this.updateTitlePreview());
    document.getElementById('time-period').addEventListener('change', () => this.updateTitlePreview());
    document.getElementById('period-start-date').addEventListener('change', () => this.updateTitlePreview());
    
    // Schema events
    const useExactMatchBtn = document.getElementById('use-exact-match');
    console.log('useExactMatchBtn found:', !!useExactMatchBtn);
    if (useExactMatchBtn) {
      useExactMatchBtn.addEventListener('click', (e) => {
        console.log('use-exact-match button clicked', e);
        e.preventDefault();
        this.useExactMatch();
      });
      console.log('Event listener attached to use-exact-match button');
    } else {
      console.error('use-exact-match button not found');
    }
    document.getElementById('create-schema-btn').addEventListener('click', () => this.createSchema());
    document.getElementById('new-schema-name').addEventListener('input', (e) => this.updateSchemaNamePreview(e));
    
    // Event delegation for dynamically created buttons
    document.addEventListener('click', (e) => {
      if (e.target.matches('button[data-schema-name]')) {
        const schemaName = e.target.getAttribute('data-schema-name');
        console.log('Button clicked for:', schemaName);
        this.selectSchema(schemaName);
      }
    });

    // Language selector
    document.getElementById('language-selector').addEventListener('change', (e) => {
      this.changeLanguage(e.target.value);
    });
  }

  // File Upload Methods
  handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
      this.processFile(file);
    }
  }

  handleDragOver(event) {
    event.preventDefault();
    event.currentTarget.classList.add('dragover');
  }

  handleDragLeave(event) {
    event.preventDefault();
    event.currentTarget.classList.remove('dragover');
  }

  handleDrop(event) {
    event.preventDefault();
    event.currentTarget.classList.remove('dragover');
    
    const files = event.dataTransfer.files;
    if (files.length > 0) {
      this.processFile(files[0]);
    }
  }

  async processFile(file) {
    // Validate file type - be more flexible
    const validExtensions = ['.csv', '.txt'];
    const hasValidExtension = validExtensions.some(ext => 
      file.name.toLowerCase().endsWith(ext)
    );
    
    if (!hasValidExtension) {
      this.showToast('messages.selectCsvFile', 'error');
      return;
    }

    // Validate file size (10MB)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      this.showToast('messages.fileSizeError', 'error');
      return;
    }

    this.uploadedFile = file;
    this.displayFileInfo(file);
    
    // Upload the file immediately
    try {
      this.showLoading(true);
      const uploadResult = await this.uploadFile();
      this.uploadId = uploadResult.uploadId;
      this.showToast('messages.fileUploaded', 'success');
      this.enableNextStep();
    } catch (error) {
      console.error('Upload error:', error);
      
      // Show more helpful error messages
      let errorMessage = 'messages.fileUploadFailed';
      if (error.message.includes('client column')) {
        errorMessage = 'messages.noClientColumn';
      } else if (error.message.includes('Invalid file type')) {
        errorMessage = 'messages.invalidFileType';
      } else if (error.message.includes('parsing error')) {
        errorMessage = 'messages.parsingError';
      } else {
        errorMessage = error.message || 'messages.fileUploadFailed';
      }
      
      this.showToast(errorMessage, 'error');
      this.removeFile();
    } finally {
      this.showLoading(false);
    }
  }

  displayFileInfo(file) {
    const fileInfo = document.getElementById('file-info');
    const fileName = document.getElementById('file-name');
    const fileSize = document.getElementById('file-size');
    const fileStatus = document.getElementById('file-status');

    fileName.textContent = file.name;
    fileSize.textContent = this.formatFileSize(file.size);
    fileStatus.textContent = this.getTranslation('upload.fileReady', 'Ready to upload');

    fileInfo.style.display = 'block';
    document.getElementById('upload-area').style.display = 'none';
  }

  removeFile() {
    this.uploadedFile = null;
    document.getElementById('file-info').style.display = 'none';
    document.getElementById('upload-area').style.display = 'block';
    document.getElementById('file-input').value = '';
    this.disableNextStep();
  }

  // Step Navigation Methods
  async nextStep() {
    if (this.currentStep < 4) {
      // Handle step-specific logic before moving to next step
      if (this.currentStep === 2) {
        // Upload CSV to Databricks before moving to step 3
        await this.uploadCsvToDatabricks();
      } else if (this.currentStep === 1) {
        this.extractClientData();
      }
      
      this.currentStep++;
      this.updateStepDisplay();
      
      // Set up step 3 defaults when entering configuration
      if (this.currentStep === 3) {
        this.setupStep3Defaults();
      }
    }
  }

  prevStep() {
    if (this.currentStep > 1) {
      this.currentStep--;
      this.updateStepDisplay();
    }
  }

  updateStepDisplay() {
    // Update progress steps
    document.querySelectorAll('.step').forEach((step, index) => {
      const stepNumber = index + 1;
      step.classList.remove('active', 'completed');
      
      if (stepNumber === this.currentStep) {
        step.classList.add('active');
      } else if (stepNumber < this.currentStep) {
        step.classList.add('completed');
      }
    });

    // Update step content
    document.querySelectorAll('.step-content').forEach((content, index) => {
      const stepNumber = index + 1;
      content.classList.toggle('active', stepNumber === this.currentStep);
    });
  }

  initializeButtonStates() {
    // Ensure the next button for step 2 is hidden initially
    const nextButton = document.getElementById('next-step-2');
    if (nextButton) {
      nextButton.style.display = 'none';
    }
  }

  enableNextStep() {
    document.getElementById('next-step-1').disabled = false;
  }

  disableNextStep() {
    document.getElementById('next-step-1').disabled = true;
  }

  // Form Methods
  updateTitlePreview() {
    const reportTitle = document.getElementById('report-title').value;
    const customerName = document.getElementById('customer-name').value;
    const timePeriod = document.getElementById('time-period').value;
    const startDate = document.getElementById('period-start-date').value;
    
    const previewContainer = document.getElementById('title-preview');
    const line1 = document.getElementById('preview-line-1');
    const line2 = document.getElementById('preview-line-2');
    const line3 = document.getElementById('preview-line-3');
    
    if (!reportTitle || !customerName || !timePeriod || !startDate) {
      // Show placeholder text
      line1.textContent = this.getTranslation('configure.titlePreview', 'Title Preview');
      line2.textContent = this.getTranslation('configure.fillFields', 'Fill in all fields to see preview');
      line3.textContent = '';
      previewContainer.classList.remove('has-content');
      return;
    }
    
    // Calculate end date based on time period
    const start = new Date(startDate);
    const end = new Date(start);
    
    if (timePeriod === 'quarterly') {
      end.setMonth(end.getMonth() + 3);
    } else if (timePeriod === 'half-year') {
      end.setMonth(end.getMonth() + 6);
    }
    
    // Format dates
    const formatDate = (date) => {
      return date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    };
    
    // Get time period text
    const timePeriodText = timePeriod === 'quarterly' 
      ? this.getTranslation('configure.quarterly', 'Quarterly')
      : this.getTranslation('configure.halfYear', 'Half-year');
    
    // Build preview
    line1.textContent = `${reportTitle} ${timePeriodText}`;
    line2.textContent = customerName;
    line3.textContent = `${this.getTranslation('configure.periodFrom', 'Période du')} ${formatDate(start)} ${this.getTranslation('configure.periodTo', 'au')} ${formatDate(end)}`;
    
    previewContainer.classList.add('has-content');
  }

  setupStep3Defaults() {
    // Set default customer name from client info
    if (this.clientInfo && this.clientInfo.original) {
      document.getElementById('customer-name').value = this.clientInfo.original;
    }
    
    // Set default start date to beginning of current quarter
    const now = new Date();
    const currentQuarter = Math.floor(now.getMonth() / 3);
    const startOfQuarter = new Date(now.getFullYear(), currentQuarter * 3, 1);
    document.getElementById('period-start-date').value = startOfQuarter.toISOString().split('T')[0];
    
    // Update preview
    this.updateTitlePreview();
  }

  // Report Generation Methods
  async generateReport() {
    try {
      this.showLoading(true);
      
      // Generate the report (file already uploaded)
      const reportResult = await this.generateReportRequest();
      this.reportId = reportResult.reportId;

      // Move to step 4 and start monitoring
      this.currentStep = 4;
      this.updateStepDisplay();
      this.startStatusMonitoring();

      this.showToast('messages.reportStarted', 'success');

    } catch (error) {
      console.error('Report generation error:', error);
      this.showToast(error.message || 'Failed to generate report', 'error');
    } finally {
      this.showLoading(false);
    }
  }

  async uploadFile() {
    const formData = new FormData();
    formData.append('csvFile', this.uploadedFile);

    const response = await fetch('/api/upload/csv', {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Upload failed');
    }

    return await response.json();
  }

  async generateReportRequest() {
    const formData = this.getFormData();
    
    const response = await fetch('/api/reports/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        uploadId: this.uploadId,
        reportConfig: formData
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Report generation failed');
    }

    return await response.json();
  }

  getFormData() {
    const form = document.getElementById('report-config-form');
    const formData = new FormData(form);
    const data = {};

    // Get user input fields (keep as entered by user)
    data.title = formData.get('title') || '';
    data.customerName = formData.get('customerName') || '';
    
    // Get time period and dates for calculation
    const timePeriod = formData.get('timePeriod') || '';
    const periodStartDate = formData.get('periodStartDate') || '';

    // Calculate end date for the report
    if (periodStartDate && timePeriod) {
      const start = new Date(periodStartDate);
      const end = new Date(start);
      
      if (timePeriod === 'quarterly') {
        end.setMonth(end.getMonth() + 3);
      } else if (timePeriod === 'half-year') {
        end.setMonth(end.getMonth() + 6);
      }
      
      // Format dates and time period based on language
      if (this.currentLanguage === 'fr') {
        // French format: DD-MM-YYYY
        data.periodStartDate = this.formatDateFrench(start);
        data.periodEndDate = this.formatDateFrench(end);
        // Convert time period to French lowercase
        data.timePeriod = timePeriod === 'quarterly' ? 'trimestriel' : 'semestriel';
      } else {
        // English format: YYYY-MM-DD
        data.periodStartDate = start.toISOString().split('T')[0];
        data.periodEndDate = end.toISOString().split('T')[0];
        // Keep English time period as is
        data.timePeriod = timePeriod;
      }
    } else {
      data.timePeriod = timePeriod;
      data.periodStartDate = periodStartDate;
      data.periodEndDate = '';
    }

    // Get selected sections
    data.sections = {
      energyTracking: document.querySelector('input[name="energyTracking"]').checked,
      correctiveBTTracking: document.querySelector('input[name="correctiveBTTracking"]').checked,
      topFlopSites: document.querySelector('input[name="topFlopSites"]').checked,
      suspendedPlannedBT: document.querySelector('input[name="suspendedPlannedBT"]').checked,
      preventiveBTAnalysis: document.querySelector('input[name="preventiveBTAnalysis"]').checked,
      detailedPreventiveBT: document.querySelector('input[name="detailedPreventiveBT"]').checked,
      aiAnalysis: document.querySelector('input[name="aiAnalysis"]').checked
    };

    return data;
  }

  formatDateFrench(date) {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  }

  startStatusMonitoring() {
    if (this.statusCheckInterval) {
      clearInterval(this.statusCheckInterval);
    }

    this.statusCheckInterval = setInterval(() => {
      this.checkReportStatus();
    }, 2000); // Check every 2 seconds
  }

  async checkReportStatus() {
    try {
      const response = await fetch(`/api/reports/status/${this.reportId}`);
      const status = await response.json();

      this.updateReportStatus(status);

      if (status.status === 'completed' || status.status === 'error' || status.status === 'cancelled') {
        clearInterval(this.statusCheckInterval);
        this.statusCheckInterval = null;
      }

    } catch (error) {
      console.error('Status check error:', error);
    }
  }

  updateReportStatus(status) {
    const statusTitle = document.getElementById('status-title');
    const statusMessage = document.getElementById('status-message');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const reportDetails = document.getElementById('report-details');
    const downloadBtn = document.getElementById('download-report');
    const cancelBtn = document.getElementById('cancel-report');

    // Update status display
    switch (status.status) {
      case 'queued':
        statusTitle.textContent = 'Report Queued';
        statusMessage.textContent = 'Your report is in the queue and will start processing shortly.';
        break;
      case 'processing':
        statusTitle.textContent = 'Generating Report...';
        statusMessage.textContent = 'Please wait while we process your data and generate your PDF report.';
        break;
      case 'completed':
        statusTitle.textContent = 'Report Ready!';
        statusMessage.textContent = 'Your PDF report has been generated successfully.';
        downloadBtn.style.display = 'inline-flex';
        cancelBtn.style.display = 'none';
        break;
      case 'error':
        statusTitle.textContent = 'Generation Failed';
        statusMessage.textContent = status.error || 'An error occurred while generating your report.';
        cancelBtn.style.display = 'none';
        break;
      case 'cancelled':
        statusTitle.textContent = 'Report Cancelled';
        statusMessage.textContent = 'Report generation has been cancelled.';
        cancelBtn.style.display = 'none';
        break;
    }

    // Update progress
    const progress = status.progress || 0;
    progressFill.style.width = `${progress}%`;
    progressText.textContent = `${progress}%`;
    
    // Show green progress bar and checkmark when completed
    const statusSpinner = document.getElementById('status-spinner');
    const statusCheckmark = document.getElementById('status-checkmark');
    
    if (status.status === 'completed' && progress === 100) {
      progressFill.classList.add('completed');
      // Hide the spinner and show checkmark in its place
      if (statusSpinner) {
        statusSpinner.style.display = 'none';
      }
      if (statusCheckmark) {
        statusCheckmark.classList.add('show');
      }
      // Make step 4 circle green when completed
      const step4 = document.querySelector('.step[data-step="4"]');
      if (step4) {
        step4.classList.add('completed');
      }
    } else {
      progressFill.classList.remove('completed');
      // Show the spinner and hide checkmark
      if (statusSpinner) {
        statusSpinner.style.display = 'block';
      }
      if (statusCheckmark) {
        statusCheckmark.classList.remove('show');
      }
      // Remove green styling from step 4 if not completed
      const step4 = document.querySelector('.step[data-step="4"]');
      if (step4) {
        step4.classList.remove('completed');
      }
    }

    // Update report details
    if (status.id) {
      document.getElementById('report-id').textContent = status.id;
      document.getElementById('report-status-text').textContent = status.status;
      document.getElementById('report-created').textContent = new Date(status.createdAt).toLocaleString();
      reportDetails.style.display = 'block';
    }

    // Show cancel button for active reports
    if (status.status === 'queued' || status.status === 'processing') {
      cancelBtn.style.display = 'inline-flex';
    }
  }

  async downloadReport() {
    try {
      // Directly download from the API endpoint
      window.open(`/api/reports/download/${this.reportId}`, '_blank');
      this.showToast('Download started', 'success');
    } catch (error) {
      console.error('Download error:', error);
      this.showToast('Download failed', 'error');
    }
  }

  async cancelReport() {
    try {
      const response = await fetch(`/api/reports/${this.reportId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        this.showToast('Report cancelled', 'success');
        if (this.statusCheckInterval) {
          clearInterval(this.statusCheckInterval);
          this.statusCheckInterval = null;
        }
      } else {
        throw new Error('Failed to cancel report');
      }
    } catch (error) {
      console.error('Cancel error:', error);
      this.showToast('Failed to cancel report', 'error');
    }
  }

  // Utility Methods
  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  showLoading(show) {
    const overlay = document.getElementById('loading-overlay');
    overlay.style.display = show ? 'flex' : 'none';
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = this.getToastIcon(type);
    toast.innerHTML = `
      <div class="toast-icon">${icon}</div>
      <div class="toast-message">${message}</div>
    `;

    container.appendChild(toast);

    // Auto remove after 5 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 5000);
  }

  getToastIcon(type) {
    const icons = {
      success: '✓',
      error: '✕',
      warning: '⚠',
      info: 'ℹ'
    };
    return icons[type] || icons.info;
  }

  // Schema Methods
  async extractClientData() {
    try {
      this.showLoading(true);
      
      console.log('Extracting client data for upload ID:', this.uploadId);
      
      if (!this.uploadId) {
        throw new Error('No upload ID available. Please upload a file first.');
      }
      
      const response = await fetch(`/api/upload/${this.uploadId}/extract-client`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to extract client data');
      }

      this.clientInfo = data.clientInfo;
      this.displayClientInfo(data);
      this.displaySchemaSuggestions(data);

    } catch (error) {
      console.error('Extract client data error:', error);
      this.showToast(error.message || 'Failed to extract client data', 'error');
      // Go back to previous step
      this.prevStep();
    } finally {
      this.showLoading(false);
    }
  }

  displayClientInfo(data) {
    const clientInfo = document.getElementById('client-info');
    document.getElementById('client-name').textContent = data.clientInfo.original;
    document.getElementById('source-column').textContent = data.clientInfo.column;
    
    clientInfo.style.display = 'block';
  }

  displaySchemaSuggestions(data) {
    const suggestionsContainer = document.getElementById('schema-suggestions');
    const exactMatch = document.getElementById('exact-match');
    const partialMatches = document.getElementById('partial-matches');
    const noMatches = document.getElementById('no-matches');
    const createSchema = document.getElementById('create-schema');
    const nextBtn = document.getElementById('next-step-2');
    const createBtn = document.getElementById('create-schema-btn');

    // Hide all sections first
    exactMatch.style.display = 'none';
    partialMatches.style.display = 'none';
    noMatches.style.display = 'none';
    createSchema.style.display = 'none';
    nextBtn.style.display = 'none';
    createBtn.style.display = 'none';

    if (data.hasExactMatch) {
      // Show exact match
      const exactSchema = data.suggestions.exact[0];
      document.getElementById('exact-schema-name').textContent = exactSchema.name;
      exactMatch.style.display = 'block';
      nextBtn.style.display = 'inline-flex';
      this.selectedSchema = exactSchema;
    } else if (data.suggestions.partial && data.suggestions.partial.length > 0) {
      // Show partial matches
      this.displayPartialMatches(data.suggestions.partial);
      partialMatches.style.display = 'block';
    } else if (data.suggestions.all && data.suggestions.all.length > 0) {
      // Show available placeholders when no exact or partial matches
      this.displayPartialMatches(data.suggestions.all);
      partialMatches.style.display = 'block';
    } else {
      // Show create new schema
      noMatches.style.display = 'block';
      createSchema.style.display = 'block';
      createBtn.style.display = 'inline-flex';
      this.updateSchemaNamePreview({ target: { value: data.clientInfo.normalized } });
    }

    suggestionsContainer.style.display = 'block';
  }

  displayPartialMatches(partialMatches) {
    const matchList = document.getElementById('partial-match-list');
    matchList.innerHTML = '';

    partialMatches.forEach(match => {
      const matchItem = document.createElement('div');
      matchItem.className = 'match-item';
      matchItem.innerHTML = `
        <div class="match-item-info">
          <div class="match-item-name">${match.name}</div>
          <div class="match-item-comment">${match.comment || this.getTranslation('messages.noDescription', 'No description')}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-schema-name="${match.name}">
          ${this.getTranslation('placeholder.useExactMatch', 'Use This Placeholder')}
        </button>
      `;
      matchList.appendChild(matchItem);
    });
  }

  selectSchema(schemaName) {
    console.log('selectSchema called with:', schemaName);
    this.selectedSchema = { name: schemaName };
    this.showToast(`${this.getTranslation('placeholder.placeholderSelected', 'Emplacement existant sélectionné')}: ${schemaName}`, 'success');
    const nextButton = document.getElementById('next-step-2');
    if (nextButton) {
      nextButton.style.display = 'inline-flex';
      console.log('Next button shown');
    } else {
      console.error('Next button not found');
    }
  }

  async uploadCsvToDatabricks() {
    try {
      if (!this.selectedSchema || !this.uploadId) {
        this.showToast('messages.noPlaceholderSelected', 'error');
        return;
      }

      this.showToast('messages.uploadingCsv', 'info');

      const response = await fetch('/api/schema/upload-csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          uploadId: this.uploadId,
          schemaName: this.selectedSchema.name,
          clientName: this.clientInfo?.original || 'unknown'
        })
      });

      const result = await response.json();

      if (response.ok) {
        this.showToast('CSV uploaded successfully to Databricks!', 'success');
        console.log('Upload result:', result);
      } else {
        throw new Error(result.message || 'Upload failed');
      }

    } catch (error) {
      console.error('Upload error:', error);
      this.showToast(`Upload failed: ${error.message}`, 'error');
    }
  }

  useExactMatch() {
    console.log('useExactMatch called');
    // Set the selected schema to the exact match from the data
    if (this.clientInfo && this.clientInfo.normalized) {
      this.selectedSchema = { name: this.clientInfo.normalized };
      this.showToast(`${this.getTranslation('placeholder.placeholderSelected', 'Emplacement existant sélectionné')}: ${this.clientInfo.normalized}`, 'success');
    } else {
      // Fallback to casteljaloux if no client info available
      this.selectedSchema = { name: 'casteljaloux' };
      this.showToast(`${this.getTranslation('placeholder.placeholderSelected', 'Emplacement existant sélectionné')}: casteljaloux`, 'success');
    }
    
    const nextButton = document.getElementById('next-step-2');
    if (nextButton) {
      nextButton.style.display = 'inline-flex';
      console.log('Next button shown');
    } else {
      console.error('Next button not found');
    }
  }

  updateSchemaNamePreview(event) {
    const input = event.target;
    const preview = document.getElementById('schema-name-preview');
    
    // Normalize the name
    const normalized = input.value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .substring(0, 50);
    
    preview.textContent = normalized || 'schema_name';
    
    // Update the input value to match the normalized version
    if (input.value !== normalized) {
      input.value = normalized;
    }
  }

  async createSchema() {
    try {
      this.showLoading(true);
      
      const schemaName = document.getElementById('new-schema-name').value;
      const comment = document.getElementById('schema-comment').value;

      if (!schemaName) {
        throw new Error('Schema name is required');
      }

      const response = await fetch('/api/schema/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          schemaName,
          comment
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create schema');
      }

      this.selectedSchema = data.schema;
      this.showToast(`Schema "${data.schema.name}" created successfully`, 'success');
      
      // Show next button
      document.getElementById('create-schema-btn').style.display = 'none';
      document.getElementById('next-step-2').style.display = 'inline-flex';

    } catch (error) {
      console.error('Create schema error:', error);
      this.showToast(error.message || 'Failed to create schema', 'error');
    } finally {
      this.showLoading(false);
    }
  }

  // Language Methods
  async initializeLanguage() {
    // Get saved language from localStorage or default to 'en'
    const savedLanguage = localStorage.getItem('databridge-language') || 'en';
    this.currentLanguage = savedLanguage;
    
    // Set the language selector value
    document.getElementById('language-selector').value = this.currentLanguage;
    
    // Load translations
    await this.loadTranslations(this.currentLanguage);
    
    // Apply translations
    this.applyTranslations();
  }

  async loadTranslations(language) {
    try {
      const response = await fetch(`/locales/${language}.json`);
      if (!response.ok) {
        throw new Error(`Failed to load ${language} translations`);
      }
      this.translations = await response.json();
    } catch (error) {
      console.error('Error loading translations:', error);
      // Fallback to English if current language fails
      if (language !== 'en') {
        await this.loadTranslations('en');
        this.currentLanguage = 'en';
        document.getElementById('language-selector').value = 'en';
      }
    }
  }

  async changeLanguage(language) {
    if (language === this.currentLanguage) return;
    
    this.currentLanguage = language;
    localStorage.setItem('databridge-language', language);
    
    await this.loadTranslations(language);
    this.applyTranslations();
    
    // Show success message
    this.showToast(this.getTranslation('messages.languageChanged', 'Language changed successfully'), 'success');
  }

  applyTranslations() {
    // Update all elements with data-i18n attributes
    document.querySelectorAll('[data-i18n]').forEach(element => {
      const key = element.getAttribute('data-i18n');
      const translation = this.getTranslation(key);
      if (translation) {
        element.textContent = translation;
      }
    });

    // Update all elements with data-i18n-placeholder attributes
    document.querySelectorAll('[data-i18n-placeholder]').forEach(element => {
      const key = element.getAttribute('data-i18n-placeholder');
      const translation = this.getTranslation(key);
      if (translation) {
        element.placeholder = translation;
      }
    });

    // Update HTML lang attribute
    document.documentElement.lang = this.currentLanguage;
  }

  getTranslation(key, fallback = '') {
    const keys = key.split('.');
    let value = this.translations;
    
    for (const k of keys) {
      if (value && typeof value === 'object' && k in value) {
        value = value[k];
      } else {
        return fallback || key;
      }
    }
    
    return typeof value === 'string' ? value : fallback || key;
  }

  // Override showToast to use translations
  showToast(message, type = 'info') {
    // If message is a translation key, translate it
    const translatedMessage = this.getTranslation(message, message);
    
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = this.getToastIcon(type);
    toast.innerHTML = `
      <div class="toast-icon">${icon}</div>
      <div class="toast-message">${translatedMessage}</div>
    `;

    container.appendChild(toast);

    // Auto remove after 5 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 5000);
  }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  console.log('Initializing DataBridge app...');
  window.app = new DataBridgeApp();
  console.log('DataBridge app initialized:', window.app);
});
