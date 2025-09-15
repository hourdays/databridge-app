#!/bin/bash

# DataBridge Environment Setup Script
echo "Setting up DataBridge environment configuration..."

# Create .env file with your Databricks SQL Warehouse details
cat > .env << 'EOF'
# DataBridge Environment Configuration

# Server Configuration
NODE_ENV=development
PORT=8080
HOST=0.0.0.0

# Databricks Configuration (SQL Warehouse)
DATABRICKS_HOST=https://416411475796958.8.gcp.databricks.com
DATABRICKS_TOKEN=your-databricks-token
DATABRICKS_WORKSPACE_ID=416411475796958
DATABRICKS_WAREHOUSE_ID=d6d89fb9fd47b835

# File Upload Configuration
MAX_FILE_SIZE=10485760
ALLOWED_FILE_TYPES=csv
UPLOAD_PATH=/tmp/uploads
REPORTS_PATH=/tmp/reports

# Security Configuration
JWT_SECRET=your-jwt-secret-key-change-this-in-production
SESSION_SECRET=your-session-secret-key-change-this-in-production
CORS_ORIGIN=http://localhost:3000

# Redis Configuration (for sessions and caching)
REDIS_URL=redis://localhost:6379
REDIS_PASSWORD=

# Email Configuration (for notifications)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Logging Configuration
LOG_LEVEL=info
LOG_FILE=logs/databridge.log

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Health Check
HEALTH_CHECK_INTERVAL=30000
EOF

echo "✅ .env file created successfully!"
echo ""
echo "📝 Next steps:"
echo "1. Get your Databricks Personal Access Token:"
echo "   - Go to User Settings → Developer → Access Tokens"
echo "   - Generate a new token"
echo "   - Replace 'your-databricks-token' in .env with your actual token"
echo ""
echo "2. Start the application:"
echo "   npm run dev"
echo ""
echo "3. Open your browser:"
echo "   http://localhost:8080"
echo ""
echo "🔧 Your Databricks SQL Warehouse is already configured:"
echo "   - Host: https://416411475796958.8.gcp.databricks.com"
echo "   - Warehouse ID: d6d89fb9fd47b835"
echo "   - Workspace ID: 416411475796958"
