/**
 * API Service
 * Handles all HTTP communication with the backend
 */

import axios from 'axios'

// Create axios instance with default config
const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // 30 second timeout for regular requests
})

// Separate instance with longer timeout for scraping endpoint
const apiSlow = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 900000, // 900 second timeout for external scraping
})

/**
 * Process all files in the input folder
 * @returns {Promise<Object>} Processing status
 */
export const processFolder = async () => {
  const response = await api.post('/process-folder', null, {
    timeout: 300000, // 5 minutes timeout for processing requests
  })
  return response.data
}

/**
 * Get all processed results
 * @returns {Promise<Object>} All extraction results
 */
export const getAllResults = async () => {
  const response = await api.get('/results')
  return response.data
}

/**
 * Get a single file result
 * @param {string} filename - Name of the file
 * @returns {Promise<Object>} Single file result
 */
export const getResult = async (filename) => {
  const response = await api.get(`/result/${encodeURIComponent(filename)}`)
  return response.data
}

/**
 * Download a result JSON file
 * @param {string} filename - Name of the file
 * @returns {Promise<Blob>} JSON file blob
 */
export const downloadResult = async (filename) => {
  const response = await api.get(`/download/${encodeURIComponent(filename)}`, {
    responseType: 'blob',
  })
  return response.data
}

/**
 * Get current processing progress
 * @returns {Promise<Object>} Progress information
 */
export const getProgress = async () => {
  const response = await api.get('/progress')
  return response.data
}

/**
 * Get health check status
 * @returns {Promise<Object>} Health status
 */
export const getHealth = async () => {
  const response = await api.get('/health')
  return response.data
}

/**
 * Get supported file formats
 * @returns {Promise<Object>} Supported formats by category
 */
export const getSupportedFormats = async () => {
  const response = await api.get('/supported-formats')
  return response.data
}

export const getAllDatabaseRecords = async () => {
  const response = await api.get('/database/all-records');
  return response.data;
};

export const getSecondarySalesByFilename = async (filename, { documentId = null } = {}) => {
  const params = new URLSearchParams()
  params.append('filename', filename)
  if (documentId) params.append('document_id', documentId)
  const response = await api.get(`/secondary-sales/by-filename?${params.toString()}`)
  return response.data
}

/**
 * Query database by filename
 * Extracts division, stocklist code, and reporting period from scanned file and queries database
 * @param {string} filename - Name of the file to query
 * @param {string} division - Optional division name
 * @param {Object} options - Optional { documentId }
 * @returns {Promise<Object>} Database query results with parsed data and records
 */
export const queryDatabaseByFilename = async (filename, division, options = {}) => {
  try {
    const data = await getSecondarySalesByFilename(filename, options);
    if (data && data.success) {
      return data;
    }
  } catch (e) {
    console.warn("Secondary sales by-filename query fallback to query-by-filename-details:", e);
  }
  const params = new URLSearchParams();
  if (division) {
    params.append('division_name', division);
  }
  if (options?.documentId) {
    params.append('document_id', options.documentId);
  }
  const response = await api.get(`/database/query-by-filename-details/${encodeURIComponent(filename)}?${params.toString()}`)
  return response.data
}

/**
 * Get all divisions from database
 * @returns {Promise<Object>} List of divisions
 */
export const getDivisions = async () => {
  const response = await api.get('/database/divisions')
  return response.data
}

/**
 * Get stocklists for a division
 * @param {string} division - Division name
 * @returns {Promise<Object>} List of stocklist codes
 */
export const getStocklists = async (division) => {
  const response = await api.get(`/database/stocklists/${encodeURIComponent(division)}`)
  return response.data
}

/**
 * Fetch files from the external secondary sales folder
 * @param {Object} params - Query params (start_date, end_date, month, year)
 * @returns {Promise<Object>} List of files
 */
export const getExternalFiles = async (params = {}) => {
  const response = await apiSlow.get('/external-files', { params })
  return response.data
}

/**
 * Scan an external file directly from its URL
 * @param {string} url - URL of the file
 * @param {string} filename - Filename of the file
 * @returns {Promise<Object>} Extracted result
 */
export const scanExternalFile = async (url, filename, documentId = null) => {
  const payload = { url, filename }
  if (documentId) payload.document_id = documentId
  const response = await api.post('/scan-external', payload, {
    timeout: 300000, // 5 minutes timeout for document extraction
  })
  return response.data
}

/**
 * Scan multiple external files in a batch
 * @param {Array<{url: string, filename: string, document_id?: string}>} files
 * @returns {Promise<Object>} Batch scan results
 */
export const scanExternalBatch = async (files) => {
  const payload = { files }
  const response = await api.post('/scan-external-batch', payload, {
    timeout: 1200000, // 20 minutes timeout for batch scanning
  })
  return response.data
}

/**
 * Upload a file for processing and storing extracted data.
 * @param {File} file - The file to upload.
 * @returns {Promise<Object>} Response from the backend.
 */
export const uploadFile = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post('/uploadfile/', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

/**
 * Get all extracted data or filter by filename.
 * @param {string} [fileName] - Optional filename to filter by.
 * @returns {Promise<Array>} List of extracted data.
 */
export const getExtractedData = async (fileName = null) => {
  const config = fileName ? { params: { file_name: fileName } } : {};
  const response = await api.get('/extracted-data', config);
  return response.data;
};

/**
 * Clear all extracted data from the database.
 * @returns {Promise<Object>} Response from the backend.
 */
export const clearExtractedData = async () => {
  const response = await api.delete('/clear-extracted-data');
  return response.data;
};

/**
 * Save or update the closing column preference for a company.
 * @param {string} companyName - Company name
 * @param {string} closingColumn - Column name to use as closing stock
 * @param {string} [stocklistCode] - Optional stocklist code
 */
export const saveCompanyClosingColumn = async (companyName, closingColumn, stocklistCode = null) => {
  const response = await api.post('/company-closing-column', {
    company_name: companyName,
    closing_column: closingColumn,
    stocklist_code: stocklistCode,
  });
  return response.data;
};

/**
 * Get saved closing column preference for a specific company.
 * @param {string} companyName - Company name
 */
export const getCompanyClosingColumn = async (companyName) => {
  const response = await api.get(`/company-closing-column/${encodeURIComponent(companyName)}`);
  return response.data;
};

/**
 * Get all company closing column preferences.
 */
export const getAllCompanyClosingColumns = async () => {
  const response = await api.get('/company-closing-column/all');
  return response.data;
};

/**
 * Compare the closing column of a scanned file with database values.
 * @param {Object} payload - { filename, company_name, closing_column, product_column, table_index }
 */
export const compareClosingColumn = async (payload) => {
  const response = await api.post('/compare-closing-column', payload, {
    timeout: 60000,
  });
  return response.data;
};

// ─────────────────────────────────────────────────────────────────────────────
// Normalization + Document Mappings  (new — do not modify above)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalize raw extracted data for a scanned file.
 * Returns NormalizedDocument with stable col_N / row_N IDs.
 * @param {string} filename
 */
export const normalizeDocument = async (filename) => {
  const response = await api.post('/normalize-document', { filename });
  return response.data;
};

/**
 * List all active document mappings.
 * @param {Object} [params] - Optional filters: document_type, fingerprint, status
 */
export const getDocumentMappings = async (params = {}) => {
  const response = await api.get('/document-mappings', { params });
  return response.data;
};

/**
 * Find the best saved mapping for a given filename or structure.
 * Returns { success, mapping, mapping_key } — mapping is null if not found.
 * @param {string} filename
 * @param {Object} [params] - Optional division, stockist_code, document_type, file_extension
 */
export const getMappingByFile = async (filename, params = {}) => {
  const response = await api.get(`/document-mappings/by-file/${encodeURIComponent(filename)}`, { params });
  return response.data;
};

/**
 * Get a single document mapping by ID.
 * @param {number} mappingId
 */
export const getDocumentMapping = async (mappingId) => {
  const response = await api.get(`/document-mappings/${mappingId}`);
  return response.data;
};

/**
 * Save a new (or update existing) document mapping.
 * @param {Object} payload - DocumentMappingCreateRequest shape
 */
export const saveDocumentMapping = async (payload) => {
  const response = await api.post('/document-mappings', payload);
  return response.data;
};

/**
 * Update an existing document mapping.
 * @param {number} mappingId
 * @param {Object} payload - Partial DocumentMappingUpdateRequest shape
 */
export const updateDocumentMapping = async (mappingId, payload) => {
  const response = await api.put(`/document-mappings/${mappingId}`, payload);
  return response.data;
};

/**
 * Soft-delete (deactivate) a document mapping.
 * @param {number} mappingId
 */
export const deactivateDocumentMapping = async (mappingId) => {
  const response = await api.delete(`/document-mappings/${mappingId}`);
  return response.data;
};

/**
 * Save reconciled/mapped data rows to the database.
 * Replaces any existing records for the same file.
 * @param {string} fileName - The source file name
 * @param {Array} records - Array of reconciled row objects
 */
export const saveReconciledData = async (fileName, records, documentId = null) => {
  const payload = { records }
  if (documentId) payload.document_id = documentId
  const response = await api.post('/reconciled-data', payload);
  return response.data;
};

/**
 * Get previously saved reconciled data for a file or document_id.
 * @param {string} filename - Filename or document_id
 */
export const getReconciledData = async (filename) => {
  const response = await api.get(`/reconciled-data/${encodeURIComponent(filename)}`);
  return response.data;
};

/**
 * Fetch match percentages for a batch of filenames or document_ids.
 * Returns { success, percentages: { [identifier]: number|null } }
 * @param {string[]} fileNames
 * @param {string[]} [documentIds]
 */
export const getMatchPercentages = async (fileNames = [], documentIds = []) => {
  const payload = {};
  if (fileNames && fileNames.length > 0) payload.file_names = fileNames;
  if (documentIds && documentIds.length > 0) payload.document_ids = documentIds;
  const response = await api.post('/match-percentages', payload);
  return response.data;
};

/**
 * Fetch processing history showing each uploaded file, document_id, division, stockist code, mapping version,
 * processed date, matched count, mismatched count, and match percentage.
 */
export const getProcessingHistory = async () => {
  const response = await api.get('/processing-history');
  return response.data;
};

export default api


