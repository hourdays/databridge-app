import axios from 'axios';
import { logger } from '../utils/logger.js';

class SchemaService {
  constructor() {
    this.baseURL = process.env.DATABRICKS_HOST;
    this.token = process.env.DATABRICKS_TOKEN;
    this.catalog = 'hugues_demo';
    this.volumeName = 'uploads';
    this.csvSubdirectory = 'CSVs';

    // Log configuration for debugging
    logger.info('SchemaService configuration', {
      hasBaseURL: !!this.baseURL,
      hasToken: !!this.token,
      tokenLength: this.token ? this.token.length : 0,
      isPlaceholderToken: this.token === 'your-databricks-token'
    });

    // Only configure axios if we have valid credentials
    if (this.baseURL && this.token && this.token !== 'your-databricks-token') {
      this.api = axios.create({
        baseURL: `${this.baseURL}/api/2.0`,
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });
    } else {
      this.api = null;
      logger.warn('Databricks API not configured - using mock responses');
    }
  }

  /**
   * Extract client name from CSV data and normalize it
   */
  extractClientName(csvData) {
    try {
      // Look for client column (case insensitive)
      const clientColumn = this.findClientColumn(csvData);
      
      if (!clientColumn) {
        return null;
      }

      // Get unique client names from the data
      const clientNames = [...new Set(csvData.map(row => row[clientColumn]).filter(name => name && name.trim()))];
      
      if (clientNames.length === 0) {
        return null;
      }

      // If multiple clients, use the most common one
      const clientCounts = {};
      clientNames.forEach(name => {
        const normalized = this.normalizeSchemaName(name);
        clientCounts[normalized] = (clientCounts[normalized] || 0) + 1;
      });

      const mostCommonClient = Object.keys(clientCounts).reduce((a, b) => 
        clientCounts[a] > clientCounts[b] ? a : b
      );

      return {
        original: clientNames[0],
        normalized: mostCommonClient,
        allClients: clientNames,
        column: clientColumn
      };

    } catch (error) {
      logger.error('Error extracting client name:', error);
      return null;
    }
  }

  /**
   * Find the client column in CSV data (case insensitive)
   */
  findClientColumn(csvData) {
    if (!csvData || csvData.length === 0) return null;

    const headers = Object.keys(csvData[0]);
    
    // Priority order: exact matches first, then partial matches
    const exactMatches = [
      'client', 'customer', 'company', 'organization', 'account',
      'cliente', 'client°', 'cliente°', 'customer°', 'company°'
    ];
    
    const partialMatches = [
      'client_name', 'customer_name', 'company_name', 'account_name',
      'client_code', 'customer_code', 'company_code'
    ];
    
    // First, look for exact matches (highest priority)
    for (const header of headers) {
      const lowerHeader = header.toLowerCase().trim();
      if (exactMatches.includes(lowerHeader)) {
        return header;
      }
    }
    
    // Then look for partial matches, but avoid "code" columns
    for (const header of headers) {
      const lowerHeader = header.toLowerCase().trim();
      if (partialMatches.some(keyword => lowerHeader.includes(keyword)) && 
          !lowerHeader.includes('code')) {
        return header;
      }
    }
    
    // Finally, look for any column containing client keywords, but avoid "code" columns
    const clientKeywords = ['client', 'customer', 'company', 'organization', 'account'];
    for (const header of headers) {
      const lowerHeader = header.toLowerCase().trim();
      if (clientKeywords.some(keyword => lowerHeader.includes(keyword)) && 
          !lowerHeader.includes('code')) {
        return header;
      }
    }
    
    return null;
  }

  /**
   * Normalize schema name to lowercase, trim, and remove special characters
   */
  normalizeSchemaName(name) {
    if (!name) return '';
    
    return name
      .toString()
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_]/g, '_')  // Replace non-alphanumeric with underscore
      .replace(/_+/g, '_')           // Replace multiple underscores with single
      .replace(/^_|_$/g, '')         // Remove leading/trailing underscores
      .substring(0, 50);             // Limit length
  }

  /**
   * Search for existing schemas in the catalog
   */
  async searchSchemas(query) {
    try {
      // Check if Databricks is configured
      if (!this.api || !this.baseURL || !this.token || this.token === 'your-databricks-token') {
        logger.warn('Databricks not configured, returning mock schema suggestions');
        return this.getMockSchemaSuggestions(query);
      }

      const response = await this.api.get('/unity-catalog/schemas', {
        params: {
          catalog_name: this.catalog
        }
      });

      const schemas = response.data.schemas || [];
      const normalizedQuery = this.normalizeSchemaName(query);
      
      // Find exact and partial matches
      const exactMatches = schemas.filter(schema => 
        this.normalizeSchemaName(schema.name) === normalizedQuery
      );
      
      const partialMatches = schemas.filter(schema => 
        this.normalizeSchemaName(schema.name).includes(normalizedQuery) ||
        normalizedQuery.includes(this.normalizeSchemaName(schema.name))
      ).filter(schema => !exactMatches.includes(schema));

      return {
        exactMatches,
        partialMatches,
        allSchemas: schemas.map(schema => ({
          name: schema.name,
          normalized: this.normalizeSchemaName(schema.name),
          full_name: schema.full_name,
          comment: schema.comment
        }))
      };

    } catch (error) {
      logger.error('Error searching schemas:', error);
      // Fallback to mock suggestions if Databricks is not available
      logger.warn('Falling back to mock schema suggestions due to Databricks error');
      return this.getMockSchemaSuggestions(query);
    }
  }

  /**
   * Get mock schema suggestions when Databricks is not configured
   */
  getMockSchemaSuggestions(query) {
    const normalizedQuery = this.normalizeSchemaName(query);
    
    // Mock schema suggestions
    const mockSchemas = [
      { name: normalizedQuery, normalized: normalizedQuery, full_name: `${this.catalog}.${normalizedQuery}`, comment: `Schema for ${query} data` },
      { name: `${normalizedQuery}_historical`, normalized: `${normalizedQuery}_historical`, full_name: `${this.catalog}.${normalizedQuery}_historical`, comment: `Historical data for ${query}` },
      { name: `${normalizedQuery}_reports`, normalized: `${normalizedQuery}_reports`, full_name: `${this.catalog}.${normalizedQuery}_reports`, comment: `Reports for ${query}` }
    ];

    const exactMatches = mockSchemas.filter(schema => 
      schema.normalized === normalizedQuery
    );
    
    const partialMatches = mockSchemas.filter(schema => 
      schema.normalized.includes(normalizedQuery) ||
      normalizedQuery.includes(schema.normalized)
    ).filter(schema => !exactMatches.includes(schema));

    return {
      exactMatches,
      partialMatches,
      allSchemas: mockSchemas
    };
  }

  /**
   * Create a new schema in the catalog
   */
  async createSchema(schemaName, comment = '') {
    try {
      const normalizedName = this.normalizeSchemaName(schemaName);
      
      if (!normalizedName) {
        throw new Error('Invalid schema name');
      }

      const schemaConfig = {
        name: normalizedName,
        catalog_name: this.catalog,
        comment: comment || `Schema for ${schemaName} data`
      };

      const response = await this.api.post('/unity-catalog/schemas', schemaConfig);
      
      logger.info('Schema created successfully', {
        schemaName: normalizedName,
        catalog: this.catalog
      });

      return {
        name: normalizedName,
        full_name: response.data.full_name,
        comment: response.data.comment
      };

    } catch (error) {
      logger.error('Error creating schema:', error);
      throw new Error(`Failed to create schema: ${error.message}`);
    }
  }

  /**
   * Check if volume exists, create if it doesn't
   */
  async ensureVolumeExists() {
    try {
      // Check if volume exists
      const response = await this.api.get('/unity-catalog/volumes', {
        params: {
          catalog_name: this.catalog,
          schema_name: 'information_schema'
        }
      });

      const volumes = response.data.volumes || [];
      const targetVolume = `${this.catalog}.information_schema.${this.volumeName}`;
      
      const volumeExists = volumes.some(volume => 
        volume.full_name === targetVolume
      );

      if (!volumeExists) {
        // Create volume
        await this.createVolume();
      }

      return true;

    } catch (error) {
      logger.error('Error checking volume:', error);
      // Try to create volume anyway
      return await this.createVolume();
    }
  }

  /**
   * Create volume in Databricks
   */
  async createVolume() {
    try {
      const volumeConfig = {
        name: this.volumeName,
        catalog_name: this.catalog,
        schema_name: 'information_schema',
        comment: 'DataBridge uploads volume'
      };

      await this.api.post('/unity-catalog/volumes', volumeConfig);
      
      logger.info('Volume created successfully', {
        volumeName: this.volumeName,
        catalog: this.catalog
      });

      return true;

    } catch (error) {
      logger.error('Error creating volume:', error);
      throw new Error(`Failed to create volume: ${error.message}`);
    }
  }

  /**
   * Upload CSV to Databricks Unity Catalog volume with timestamped subdirectory
   */
  async uploadCsvToVolume(csvFilePath, clientName, originalFileName) {
    try {
      const normalizedClient = this.normalizeSchemaName(clientName);
      
      // Create timestamped subdirectory (YYYY-MM-DD_HH-MM-SS)
      const now = new Date();
      const timestamp = now.toISOString()
        .replace('T', '_')
        .replace(/:/g, '-')
        .split('.')[0]; // Remove milliseconds
      
      // Use the existing volume structure: hugues_demo.casteljaloux.uploads/CSVs/
      // For now, use the existing 'casteljaloux' schema instead of creating new ones
      const schemaName = 'casteljaloux'; // Use existing schema
      const volumePath = `/Volumes/${this.catalog}/${schemaName}/${this.volumeName}/${this.csvSubdirectory}/${timestamp}`;
      const fileName = originalFileName;
      const fullPath = `${volumePath}/${fileName}`;

      logger.info('Uploading CSV to Unity Catalog volume with timestamped directory', {
        clientName: normalizedClient,
        timestamp,
        volumePath,
        fullPath
      });

      // Read file content
      const fs = await import('fs');
      const fileBuffer = fs.readFileSync(csvFilePath);

      // Use Unity Catalog Files API to upload to volume
      // Upload file using the correct Unity Catalog Files API endpoint
      const response = await this.api.put(`/fs/files${fullPath}`, fileBuffer, {
        headers: {
          'Content-Type': 'application/octet-stream'
        }
      });

      logger.info('CSV uploaded to Unity Catalog volume successfully', {
        clientName: normalizedClient,
        volumePath: fullPath,
        originalFileName,
        timestamp,
        responseStatus: response.status
      });

      return {
        volumePath: fullPath,
        fileName,
        clientName: normalizedClient,
        schemaName: normalizedClient,
        timestamp,
        success: true
      };

    } catch (error) {
      logger.error('Error uploading CSV to Unity Catalog volume:', error);
      throw new Error(`Failed to upload CSV: ${error.message}`);
    }
  }


  /**
   * Get schema suggestions based on client name
   */
  async getSchemaSuggestions(clientName) {
    try {
      const searchResults = await this.searchSchemas(clientName);
      
      return {
        clientName: {
          original: clientName,
          normalized: this.normalizeSchemaName(clientName)
        },
        suggestions: {
          exact: searchResults.exactMatches,
          partial: searchResults.partialMatches.slice(0, 5), // Limit to 5 suggestions
          all: searchResults.allSchemas.slice(0, 10) // Limit to 10 total
        },
        hasExactMatch: searchResults.exactMatches.length > 0
      };

    } catch (error) {
      logger.error('Error getting schema suggestions:', error);
      throw new Error(`Failed to get schema suggestions: ${error.message}`);
    }
  }
}

// Export the class instead of an instance
export { SchemaService };
