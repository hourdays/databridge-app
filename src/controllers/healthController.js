import { logger } from '../utils/logger.js';
import { databricksService } from '../services/databricksService.js';

class HealthController {
  async healthCheck(req, res) {
    try {
      const health = {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development'
      };

      res.json(health);

    } catch (error) {
      logger.error('Health check error:', error);
      res.status(500).json({
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  async detailedHealthCheck(req, res) {
    try {
      const checks = {
        server: {
          status: 'healthy',
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          cpu: process.cpuUsage()
        },
        databricks: {
          status: 'unknown',
          lastCheck: null,
          error: null
        },
        storage: {
          status: 'unknown',
          available: null,
          error: null
        }
      };

      // Check Databricks connectivity
      try {
        await databricksService.healthCheck();
        checks.databricks.status = 'healthy';
        checks.databricks.lastCheck = new Date().toISOString();
      } catch (error) {
        checks.databricks.status = 'unhealthy';
        checks.databricks.error = error.message;
        checks.databricks.lastCheck = new Date().toISOString();
      }

      // Check storage
      try {
        const fs = await import('fs');
        const path = await import('path');
        const uploadPath = process.env.UPLOAD_PATH || '/tmp/uploads';
        
        if (fs.existsSync(uploadPath)) {
          const stats = fs.statSync(uploadPath);
          checks.storage.status = 'healthy';
          checks.storage.available = true;
        } else {
          checks.storage.status = 'unhealthy';
          checks.storage.available = false;
          checks.storage.error = 'Upload directory does not exist';
        }
      } catch (error) {
        checks.storage.status = 'unhealthy';
        checks.storage.error = error.message;
      }

      // Determine overall status
      const overallStatus = Object.values(checks).every(check => check.status === 'healthy') 
        ? 'healthy' 
        : 'degraded';

      res.json({
        status: overallStatus,
        timestamp: new Date().toISOString(),
        checks
      });

    } catch (error) {
      logger.error('Detailed health check error:', error);
      res.status(500).json({
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  async readinessCheck(req, res) {
    try {
      // Check if the application is ready to serve requests
      const isReady = this.isApplicationReady();
      
      if (isReady) {
        res.json({
          status: 'ready',
          timestamp: new Date().toISOString()
        });
      } else {
        res.status(503).json({
          status: 'not ready',
          timestamp: new Date().toISOString(),
          message: 'Application is not ready to serve requests'
        });
      }

    } catch (error) {
      logger.error('Readiness check error:', error);
      res.status(503).json({
        status: 'not ready',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  async livenessCheck(req, res) {
    try {
      // Simple liveness check - if we can respond, we're alive
      res.json({
        status: 'alive',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
      });

    } catch (error) {
      logger.error('Liveness check error:', error);
      res.status(500).json({
        status: 'dead',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  isApplicationReady() {
    // Add any startup checks here
    // For now, just check if basic environment variables are set
    const requiredEnvVars = ['DATABRICKS_HOST', 'DATABRICKS_TOKEN'];
    
    return requiredEnvVars.every(envVar => process.env[envVar]);
  }
}

export const healthController = new HealthController();
