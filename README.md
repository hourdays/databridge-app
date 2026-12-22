# DataBridge - Alpha v1.0.0

**Bridge Your Data Gap** - A self-service PDF report generation platform for Databricks.

DataBridge is a modern web application that allows non-technical business users to generate professional PDF reports from CSV data using Databricks notebooks. Simply upload your CSV file, configure your report, and download a professionally formatted PDF in minutes.

## 🚀 Features

### Core Functionality
- **CSV Upload**: Drag-and-drop interface with file validation (10MB limit)
- **Report Configuration**: Simple form to configure report parameters
- **Live Preview**: Real-time preview of report title and formatting
- **Databricks Integration**: Seamless integration with Databricks Jobs API
- **PDF Generation**: Automated PDF generation using Databricks notebooks
- **Direct Download**: Secure PDF download with proper filenames

### User Experience
- **Multi-language Support**: English and French interface
- **Responsive Design**: Works on desktop and mobile devices
- **Real-time Progress**: Live progress tracking with visual feedback
- **Professional UI**: Clean, modern interface suitable for business users

### Technical Features
- **Unity Catalog Integration**: Secure file storage and retrieval
- **RESTful API**: Clean API architecture with proper error handling
- **Security**: CORS protection, rate limiting, and input validation
- **Logging**: Comprehensive logging for debugging and monitoring

## 🛠️ Technology Stack

- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **Backend**: Node.js with Express.js
- **Databricks**: Jobs API, Unity Catalog Files API
- **Security**: Helmet, CORS, Rate Limiting
- **Validation**: Joi schema validation

## 📋 Prerequisites

- Node.js 18+ 
- Databricks workspace with Unity Catalog access
- Databricks Personal Access Token
- Databricks job configured for PDF generation

## ⚙️ Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd data-bridge
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp env.example .env
   # Edit .env with your Databricks configuration
   ```

4. **Start the application**
   ```bash
   npm start
   ```

5. **Access the application**
   Open your browser to `http://localhost:8080`

## 🔧 Configuration

### Environment Variables

Create a `.env` file with the following variables:

```env
# Server Configuration
PORT=8080
HOST=0.0.0.0
NODE_ENV=development

# Databricks Configuration
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=your-personal-access-token
DATABRICKS_WORKSPACE_ID=your-workspace-id
DATABRICKS_WAREHOUSE_ID=your-warehouse-id
DATABRICKS_JOB_ID=your-pdf-generation-job-id

# File Storage
REPORTS_PATH=/tmp/reports
```

### Databricks Setup

1. **Create a Personal Access Token** in your Databricks workspace
2. **Configure Unity Catalog** with appropriate permissions
3. **Set up the PDF generation job** with the notebook that returns JSON output:
   ```json
   {
     "pdf_path": "/Volumes/your-catalog/your-schema/downloads/reports/filename.pdf",
     "pdf_name": "filename.pdf"
   }
   ```

## 📖 Usage

### Step 1: Upload CSV
- Drag and drop your CSV file or click to browse
- File is validated and uploaded to Databricks Unity Catalog

### Step 2: Configure Report
- Enter report title and customer name
- Select time period (Quarterly/Half-year)
- Choose report sections to include
- Preview the final report title

### Step 3: Generate Report
- Click "Generate Report" to trigger Databricks job
- Monitor real-time progress with visual feedback
- Wait for completion (typically 1-3 minutes)

### Step 4: Download PDF
- Download button appears when generation is complete
- PDF downloads with the correct Databricks-generated filename
- File is served directly from the application

## 🌐 Internationalization

DataBridge supports multiple languages:

- **English**: Default interface language
- **French**: Complete French translation with proper capitalization rules

Language selection persists across sessions using localStorage.

## 🔒 Security

- **CORS Protection**: Configured for secure cross-origin requests
- **Rate Limiting**: Prevents abuse with configurable limits
- **Input Validation**: Joi schema validation for all inputs
- **File Validation**: CSV file type and size validation
- **Environment Variables**: Sensitive data stored securely

## 📊 API Endpoints

### Upload
- `POST /api/upload/csv` - Upload CSV file
- `GET /api/upload/status/:id` - Check upload status

### Reports
- `POST /api/reports/generate` - Generate PDF report
- `GET /api/reports/status/:id` - Check report status
- `GET /api/reports/download/:id` - Download generated PDF

### System
- `GET /api/health` - Health check
- `GET /api/schema/:id` - Get CSV schema information

## 🐛 Troubleshooting

### Common Issues

1. **PDF Download Fails**
   - Check Databricks job completion
   - Verify Unity Catalog permissions
   - Check server logs for detailed error messages

2. **Job Not Triggering**
   - Verify DATABRICKS_JOB_ID is correct
   - Check Databricks token permissions
   - Ensure job exists and is accessible

3. **File Upload Issues**
   - Verify CSV file format
   - Check file size (10MB limit)
   - Ensure Unity Catalog volume permissions

### Logs

Check application logs for detailed error information:
```bash
npm start
# Logs will show in the console
```

## 🤝 Contributing

This is an alpha version. For contributions:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📝 License

[Add your license information here]

## 🚀 Databricks App Deployment

DataBridge can be deployed as a Databricks app for production use.

### Quick Deployment

1. **Set up environment variables**
   ```bash
   cp env.example .env
   # Edit .env with your Databricks configuration
   ```

2. **Deploy to Databricks**
   ```bash
   npm run deploy
   ```

3. **Access your app**
   - Go to your Databricks workspace
   - Navigate to Apps section
   - Launch your DataBridge app

### Available Scripts

- `npm run deploy` - Full deployment to Databricks
- `npm run deploy:upload` - Upload files to Databricks workspace
- `npm run deploy:create` - Create app using manifest

For detailed deployment instructions, see [DEPLOYMENT.md](DEPLOYMENT.md).

## 🚧 Roadmap

### Planned Features
- [x] Databricks app deployment
- [ ] Additional report templates
- [ ] Email notifications
- [ ] User authentication
- [ ] Report history
- [ ] Batch processing
- [ ] Custom branding
- [ ] API documentation
- [ ] Docker deployment

## 📞 Support

For support and questions:
- Check the troubleshooting section
- Review application logs
- [Add contact information]

---

**DataBridge Alpha v1.0.0** - Built with ❤️ for bridging the data gap