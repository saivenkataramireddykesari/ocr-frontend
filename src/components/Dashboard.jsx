import React, { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Box,
  Button,
  Typography,
  Alert,
  AlertTitle,
  CircularProgress,
  Grid,
  Paper,
  Fade,
  Zoom,
  Tabs,
  Tab,
  TableContainer,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TablePagination,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  IconButton,
  Tooltip,
  Chip,
  InputAdornment,
  LinearProgress,
  Checkbox,
  Stack,
  Divider,
} from '@mui/material'
import {
  PlayArrow as PlayArrowIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckCircleIcon,
  Search as SearchIcon,
  CloudQueue as CloudQueueIcon,
  FolderOpen as FolderIcon,
  CalendarToday as CalendarIcon,
  PlayCircleFilled as PlayCircleIcon,
  Visibility as ViewIcon,
  PictureAsPdf as PdfIcon,
  Image as ImageIcon,
  TableChart as TableIcon,
  InsertDriveFile as FileIcon,
  OpenInNew as OpenInNewIcon,
  History as HistoryIcon,
  AutoFixHigh as AutoFixIcon,
  PlaylistAddCheck as PlaylistCheckIcon,
} from '@mui/icons-material'
import { useNavigate } from 'react-router-dom'
import Header from './Header'
import FileCard from './FileCard'
import ProgressIndicator from './ProgressIndicator'
import { useExtraction } from '../hooks/useExtraction'
import { getHealth, getExternalFiles, scanExternalFile, scanExternalBatch, getResult, uploadFile, getExtractedData, clearExtractedData, getMatchPercentages, getProcessingHistory } from '../services/api'

/**
 * Dashboard Component
 * Main application dashboard for managing document extraction
 * Integrates both external secondary sales portal scraping and local processing
 */
const Dashboard = () => {
  const navigate = useNavigate()
  const [apiConfigured, setApiConfigured] = useState(false)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState(0)

  // New state for file upload and database management
  const [selectedFile, setSelectedFile] = useState(null)
  const [extractedData, setExtractedData] = useState([])
  const [dbFilter, setDbFilter] = useState('')
  const [loadingDbData, setLoadingDbData] = useState(false)
  const [processingFile, setProcessingFile] = useState(false)
  const [dbPage, setDbPage] = useState(0)
  const [dbRowsPerPage, setDbRowsPerPage] = useState(10)

  // Processing History state
  const [processingHistory, setProcessingHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [historyPage, setHistoryPage] = useState(0)
  const [historyRowsPerPage, setHistoryRowsPerPage] = useState(10)
  const [historySearchQuery, setHistorySearchQuery] = useState('')

  const fetchProcessingHistory = useCallback(async () => {
    setLoadingHistory(true)
    try {
      const res = await getProcessingHistory()
      if (res.success) {
        setProcessingHistory(res.history || [])
      }
    } catch (err) {
      console.error('Error fetching processing history:', err)
    } finally {
      setLoadingHistory(false)
    }
  }, [])

  // Local extraction hook
  const {
    results,
    isProcessing,
    processingComplete,
    showResults,
    progress,
    error: localError,
    success: localSuccess,
    clientElapsedTime,
    startProcessing,
    fetchResults,
    clearError: clearLocalError,
    clearSuccess: clearLocalSuccess,
  } = useExtraction()

  // Functions for database management
  const fetchExtractedData = useCallback(async (filter = dbFilter) => {
    setLoadingDbData(true);
    try {
      const data = await getExtractedData(filter);
      setExtractedData(data);
      setDbPage(0); // Reset pagination on new data fetch
    } catch (err) {
      console.error('Error fetching extracted data:', err);
      setError('Failed to fetch extracted data.');
    } finally {
      setLoadingDbData(false);
    }
  }, [dbFilter]);

  const handleFileChange = (event) => {
    setSelectedFile(event.target.files[0]);
  };

  const handleUploadFile = async () => {
    if (!selectedFile) {
      setError('Please select a file to upload.');
      return;
    }
    if (!apiConfigured) {
      setError('API not configured. Cannot process files.');
      return;
    }

    setProcessingFile(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await uploadFile(selectedFile);
      if (response.message) {
        setSuccess(response.message);
        setSelectedFile(null); // Clear selected file after successful upload
        fetchExtractedData(); // Refresh data in table
      } else {
        setError('File upload failed: ' + response.detail);
      }
    } catch (err) {
      console.error('Error uploading file:', err);
      setError(err.response?.data?.detail || 'Failed to upload file. Check backend logs.');
    } finally {
      setProcessingFile(false);
    }
  };

  const handleClearAllData = async () => {
    if (window.confirm('Are you sure you want to delete all extracted data? This action cannot be undone.')) {
      try {
        const response = await clearExtractedData();
        setSuccess(response.message);
        fetchExtractedData(); // Refresh data after clearing
      } catch (err) {
        console.error('Error clearing data:', err);
        setError(err.response?.data?.detail || 'Failed to clear data.');
      }
    }
  };

  // External files portal state (with localStorage persistence)
  const [externalFiles, setExternalFiles] = useState(() => {
    try {
      const saved = localStorage.getItem('external_sales_files')
      return saved ? JSON.parse(saved) : []
    } catch (_) {
      return []
    }
  })
  const [loadingExternal, setLoadingExternal] = useState(false)
  const [scanningFile, setScanningFile] = useState('')

  // Batch Scanning State & Handlers
  const [selectedFileNames, setSelectedFileNames] = useState(new Set())
  const [batchProcessing, setBatchProcessing] = useState(false)
  const [batchProgress, setBatchProgress] = useState({
    current: 0,
    total: 0,
    currentFileName: '',
    autoMapped: 0,
    mappingRequired: 0,
    failed: 0,
  })

  const handleToggleSelectFile = (filename) => {
    setSelectedFileNames((prev) => {
      const next = new Set(prev)
      if (next.has(filename)) {
        next.delete(filename)
      } else {
        next.add(filename)
      }
      return next
    })
  }

  const handleSelectAllCurrentPage = () => {
    const currentPageFiles = externalFiles.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
    const allSelected = currentPageFiles.length > 0 && currentPageFiles.every((f) => selectedFileNames.has(f.name))
    setSelectedFileNames((prev) => {
      const next = new Set(prev)
      currentPageFiles.forEach((f) => {
        if (allSelected) {
          next.delete(f.name)
        } else {
          next.add(f.name)
        }
      })
      return next
    })
  }

  const handleSelectAllNewFiles = () => {
    const unscanned = externalFiles.filter((f) => !f.is_processed)
    setSelectedFileNames(new Set(unscanned.map((f) => f.name)))
  }

  const handleSelectTopNNewFiles = (count) => {
    const unscanned = externalFiles.filter((f) => !f.is_processed).slice(0, count)
    setSelectedFileNames(new Set(unscanned.map((f) => f.name)))
  }

  const handleClearSelection = () => {
    setSelectedFileNames(new Set())
  }

  const handleStartBatchScan = async (targetFilesOverride = null) => {
    if (!apiConfigured) {
      setError('Gemini API is not configured. Please set the API key in the backend .env file.')
      return
    }

    let filesToScan = []
    if (targetFilesOverride && Array.isArray(targetFilesOverride)) {
      filesToScan = targetFilesOverride
    } else {
      filesToScan = externalFiles.filter((f) => selectedFileNames.has(f.name))
    }

    if (filesToScan.length === 0) {
      setError('Please select at least one file to scan.')
      return
    }

    setBatchProcessing(true)
    setError(null)
    setSuccess(null)
    setBatchProgress({
      current: 0,
      total: filesToScan.length,
      currentFileName: '',
      autoMapped: 0,
      mappingRequired: 0,
      failed: 0,
    })

    let autoMappedCount = 0
    let mappingRequiredCount = 0
    let failedCount = 0

    for (let i = 0; i < filesToScan.length; i++) {
      const file = filesToScan[i]
      setScanningFile(file.name)
      setBatchProgress((prev) => ({
        ...prev,
        current: i + 1,
        currentFileName: file.name,
      }))

      try {
        const response = await scanExternalFile(file.url, file.name, file.document_id)
        if (response.success) {
          const matchPct = response.match_percentage ?? null
          if (response.auto_applied) {
            autoMappedCount++
          } else {
            mappingRequiredCount++
          }

          setExternalFiles((prev) =>
            prev.map((f) =>
              (file.document_id && f.document_id === file.document_id) || f.name === file.name
                ? {
                    ...f,
                    is_processed: true,
                    status: response.status || (response.auto_applied ? 'Completed' : 'Mapping Required'),
                    match_percentage: matchPct,
                    document_id: response.result?.document_id || f.document_id,
                  }
                : f
            )
          )
        } else {
          failedCount++
          console.error(`Error scanning ${file.name}:`, response.error)
        }
      } catch (err) {
        failedCount++
        console.error(`Error scanning ${file.name}:`, err)
      }

      setBatchProgress((prev) => ({
        ...prev,
        autoMapped: autoMappedCount,
        mappingRequired: mappingRequiredCount,
        failed: failedCount,
      }))
    }

    setScanningFile('')
    setBatchProcessing(false)
    setSelectedFileNames(new Set())

    const successMsg = `Batch scan completed! ${autoMappedCount} file(s) auto-mapped & compared using previous templates, ${mappingRequiredCount} file(s) require mapping setup${failedCount > 0 ? `, ${failedCount} file(s) failed.` : '.'}`
    setSuccess(successMsg)

    try {
      fetchResults()
    } catch (_) {}
  }

  // External filtering and pagination
  const [filters, setFilters] = useState(() => {
    try {
      const saved = localStorage.getItem('external_sales_filters')
      return saved ? JSON.parse(saved) : {
        year: '',
        month: '',
        startDate: '',
        endDate: '',
        searchQuery: '',
      }
    } catch (_) {
      return {
        year: '',
        month: '',
        startDate: '',
        endDate: '',
        searchQuery: '',
      }
    }
  })
  const [hasSearched, setHasSearched] = useState(() => {
    try {
      const saved = localStorage.getItem('external_sales_has_searched')
      return saved ? JSON.parse(saved) : false
    } catch (_) {
      return false
    }
  }) // Track if user has clicked Search

  // Persist external files, filters, and hasSearched in localStorage
  useEffect(() => {
    try {
      localStorage.setItem('external_sales_files', JSON.stringify(externalFiles))
    } catch (e) {
      console.error('Error saving external_sales_files to localStorage', e)
    }
  }, [externalFiles])

  useEffect(() => {
    try {
      localStorage.setItem('external_sales_filters', JSON.stringify(filters))
    } catch (e) {
      console.error('Error saving external_sales_filters to localStorage', e)
    }
  }, [filters])

  useEffect(() => {
    try {
      localStorage.setItem('external_sales_has_searched', JSON.stringify(hasSearched))
    } catch (e) {
      console.error('Error saving external_sales_has_searched to localStorage', e)
    }
  }, [hasSearched])

  const handleClearExternalData = () => {
    setFilters({
      year: '',
      month: '',
      startDate: '',
      endDate: '',
      searchQuery: '',
    })
    setExternalFiles([])
    setHasSearched(false)
    setPage(0)
    try {
      localStorage.removeItem('external_sales_files')
      localStorage.removeItem('external_sales_filters')
      localStorage.removeItem('external_sales_has_searched')
    } catch (_) {}
  }
  
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Custom alert states
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // Check API health on mount
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const health = await getHealth()
        setApiConfigured(health.gemini_api_configured)
      } catch (err) {
        console.error('Health check failed:', err)
        setApiConfigured(false)
      } finally {
        setLoading(false)
      }
    }
    checkHealth()
  }, [])

  // Refresh match percentages for scanned files on mount / tab switch.
  // This handles the case where the user reconciled data on the FileDetail
  // page and then navigated back — the percentages will be pulled fresh
  // from the database so they are never stale.
  useEffect(() => {
    const refreshMatchPercentages = async () => {
      const scannedNames = externalFiles
        .filter((f) => f.is_processed)
        .map((f) => f.name)
      if (scannedNames.length === 0) return

      try {
        const res = await getMatchPercentages(scannedNames)
        if (res.success && res.percentages) {
          setExternalFiles((prev) =>
            prev.map((f) => {
              if (f.is_processed && res.percentages[f.name] !== undefined) {
                return { ...f, match_percentage: res.percentages[f.name] }
              }
              return f
            })
          )
        }
      } catch (err) {
        console.error('Failed to refresh match percentages:', err)
      }
    }

    if (activeTab === 0 && externalFiles.length > 0) {
      refreshMatchPercentages()
    }
    if (activeTab === 3) {
      fetchProcessingHistory()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  // Fetch external files (can be triggered by dates OR stocklist code / file search)
  const fetchExternalFiles = useCallback(async () => {
    const hasYearMonth = filters.year && filters.year !== 'all' && filters.month && filters.month !== 'all'
    const hasDateRange = filters.startDate && filters.endDate
    const hasSearchQuery = filters.searchQuery && filters.searchQuery.trim().length > 0

    if (!hasYearMonth && !hasDateRange && !hasSearchQuery) {
      setError('Please enter a Stocklist Code or File Name in the search bar, or select a Year & Month / Date Range.')
      return
    }
    setHasSearched(true)
    setLoadingExternal(true)
    setError(null)
    try {
      const params = {}
      if (filters.year && filters.year !== 'all') params.year = filters.year
      if (filters.month && filters.month !== 'all') params.month = filters.month
      if (filters.startDate) params.start_date = filters.startDate
      if (filters.endDate) params.end_date = filters.endDate
      if (filters.searchQuery && filters.searchQuery.trim()) params.search_text = filters.searchQuery.trim()

      const response = await getExternalFiles(params)
      if (response.success) {
        setExternalFiles(response.files)
        setPage(0)
      } else {
        setError('Failed to fetch external files list')
      }
    } catch (err) {
      console.error('Error fetching external files:', err)
      const status = err.response?.status
      if (status === 504) {
        setError('Remote server is responding slowly. Please wait a moment and click Search again.')
      } else if (status === 502) {
        setError(`Remote server error: ${err.response?.data?.detail || 'Could not reach imacx.in'}`)
      } else if (status === 400) {
        setError(err.response?.data?.detail?.error || 'Please enter a Stocklist Code or File Name, or select a Date Range.')
      } else if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        setError('Request timed out. The remote server may be slow. Try searching again in a moment.')
      } else {
        setError('Error communicating with the backend. Check that the backend server is running.')
      }
    } finally {
      setLoadingExternal(false)
    }
  }, [filters.year, filters.month, filters.startDate, filters.endDate, filters.searchQuery])

  // Fetch extracted data on mount and when filter changes
  useEffect(() => {
    fetchExtractedData(dbFilter);
  }, [fetchExtractedData, dbFilter]);

  // Propagate hook errors/successes
  useEffect(() => {
    if (localError) setError(localError)
  }, [localError])

  useEffect(() => {
    if (localSuccess) setSuccess(localSuccess)
  }, [localSuccess])



  // Handle Scan single external file
  const handleScanExternalFile = async (url, filename, documentId = null) => {
    if (!apiConfigured) {
      setError('Gemini API is not configured. Please set the API key in the backend .env file.')
      return
    }
    setScanningFile(filename)
    setError(null)
    setSuccess(null)
    try {
      const response = await scanExternalFile(url, filename, documentId)
      if (response.success) {
        const matchPct = response.match_percentage ?? null
        const pctLabel = matchPct !== null ? ` (${matchPct}% matched)` : ''
        setSuccess(`"${filename}" scanned & saved successfully!${pctLabel}`)

        // Immediately update local state — mark file as scanned with match_percentage
        setExternalFiles((prev) =>
          prev.map((f) =>
            (documentId && f.document_id === documentId) || f.name === filename
              ? { ...f, is_processed: true, match_percentage: matchPct, document_id: response.result?.document_id || f.document_id }
              : f
          )
        )

        fetchResults()
        // Navigate directly to result view
        navigate('/file-detail', { state: { result: response.result } })
      } else {
        setError(response.error || 'Failed to scan file')
      }
    } catch (err) {
      console.error('Error scanning file:', err)
      setError(err.response?.data?.detail || 'Failed to process file. Check backend logs.')
    } finally {
      setScanningFile('')
    }
  }


  // Handle View already processed file
  const handleViewFile = async (filename, documentId = null) => {
    setScanningFile(filename)
    setError(null)
    try {
      const identifier = documentId || filename
      const data = await getResult(identifier)
      if (data.success) {
        const resData = data.data || {}
        if (documentId && !resData.document_id) {
          resData.document_id = documentId
        }
        navigate('/file-detail', { state: { result: resData } })
      } else {
        setError(data.error || 'Failed to load file details')
      }
    } catch (err) {
      console.error('Error fetching file details:', err)
      setError('Failed to load file details')
    } finally {
      setScanningFile('')
    }
  }

  const filteredExternalFiles = externalFiles;

  // Get file type icon
  const getFileIcon = (filename) => {
    const ext = filename?.split('.').pop()?.toLowerCase()
    switch (ext) {
      case 'pdf':
        return <PdfIcon sx={{ color: '#d32f2f' }} />
      case 'jpg':
      case 'jpeg':
      case 'png':
      case 'bmp':
      case 'webp':
      case 'tif':
      case 'tiff':
        return <ImageIcon sx={{ color: '#1976d2' }} />
      case 'xlsx':
      case 'xls':
      case 'csv':
        return <TableIcon sx={{ color: '#2e7d32' }} />
      default:
        return <FileIcon sx={{ color: '#757575' }} />
    }
  }

  // Handle pagination change
  const handleChangePage = (event, newPage) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress size={60} />
      </Box>
    )
  }

  return (
    <Box>
      <Header apiConfigured={apiConfigured} />

      {/* Global Alerts */}
      {error && (
        <Fade in={true}>
          <Alert severity="error" sx={{ mb: 3 }} onClose={() => { setError(null); clearLocalError(); }}>
            <AlertTitle>Error</AlertTitle>
            {error}
          </Alert>
        </Fade>
      )}

      {success && (
        <Fade in={true}>
          <Alert severity="success" sx={{ mb: 3 }} onClose={() => { setSuccess(null); clearLocalSuccess(); }}>
            <AlertTitle>Success</AlertTitle>
            {success}
          </Alert>
        </Fade>
      )}

      {!apiConfigured && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          <AlertTitle>API Not Configured</AlertTitle>
          Please set your GEMINI_API_KEY in the backend .env file to enable document extraction.
        </Alert>
      )}

      {/* Navigation Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(e, val) => setActiveTab(val)}
          aria-label="dashboard navigation tabs"
          textColor="primary"
          indicatorColor="primary"
        >
          <Tab
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CloudQueueIcon />
                External Sales Portal
              </Box>
            }
            sx={{ fontWeight: 'medium', px: 3 }}
          />
          <Tab
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <FolderIcon />
                Local Input Folder
              </Box>
            }
            sx={{ fontWeight: 'medium', px: 3 }}
          />
          <Tab
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TableIcon />
                Database Management
              </Box>
            }
            sx={{ fontWeight: 'medium', px: 3 }}
          />
          <Tab
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <HistoryIcon />
                Processing History
              </Box>
            }
            sx={{ fontWeight: 'medium', px: 3 }}
          />
        </Tabs>
      </Box>

      {/* TAB 0: External Files Scraper */}
      {activeTab === 0 && (
        <Fade in={true}>
          <Box>
            {/* Filter Section */}
            <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6" color="primary" fontWeight="medium">
                  Search & Filter External Files
                </Typography>
                {(hasSearched || externalFiles.length > 0) && (
                  <Button
                    variant="outlined"
                    color="error"
                    size="small"
                    onClick={handleClearExternalData}
                    startIcon={<RefreshIcon />}
                  >
                    Clear Results & Filters
                  </Button>
                )}
              </Box>
              <Grid container spacing={2} alignItems="center">
                {/* Year Dropdown */}
                <Grid item xs={12} sm={6} md={2}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="year-select-label">Year</InputLabel>
                    <Select
                      labelId="year-select-label"
                      value={filters.year}
                      label="Year"
                      onChange={(e) => handleFilterChange('year', e.target.value)}
                    >
                      <MenuItem value="all">All Years</MenuItem>
                      <MenuItem value="2027">2027</MenuItem>
                      <MenuItem value="2026">2026</MenuItem>
                      <MenuItem value="2025">2025</MenuItem>
                      <MenuItem value="2024">2024</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                {/* Month Dropdown */}
                <Grid item xs={12} sm={6} md={2}>
                  <FormControl fullWidth size="small">
                    <InputLabel id="month-select-label">Month</InputLabel>
                    <Select
                      labelId="month-select-label"
                      value={filters.month}
                      label="Month"
                      onChange={(e) => handleFilterChange('month', e.target.value)}
                    >
                      <MenuItem value="all">All Months</MenuItem>
                      <MenuItem value="01">January</MenuItem>
                      <MenuItem value="02">February</MenuItem>
                      <MenuItem value="03">March</MenuItem>
                      <MenuItem value="04">April</MenuItem>
                      <MenuItem value="05">May</MenuItem>
                      <MenuItem value="06">June</MenuItem>
                      <MenuItem value="07">July</MenuItem>
                      <MenuItem value="08">August</MenuItem>
                      <MenuItem value="09">September</MenuItem>
                      <MenuItem value="10">October</MenuItem>
                      <MenuItem value="11">November</MenuItem>
                      <MenuItem value="12">December</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                {/* Start Date */}
                <Grid item xs={12} sm={6} md={2}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Start Date"
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => handleFilterChange('startDate', e.target.value)}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>

                {/* End Date */}
                <Grid item xs={12} sm={6} md={2}>
                  <TextField
                    fullWidth
                    size="small"
                    label="End Date"
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => handleFilterChange('endDate', e.target.value)}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>

                {/* Filename & Stocklist Code text search */}
                <Grid item xs={12} sm={6} md={2}>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Stocklist code or file name..."
                    value={filters.searchQuery}
                    onChange={(e) => handleFilterChange('searchQuery', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        fetchExternalFiles()
                      }
                    }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Grid>

                {/* Search & Clear Buttons */}
                <Grid item xs={12} sm={12} md={2} sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={fetchExternalFiles}
                    disabled={loadingExternal}
                    startIcon={loadingExternal ? <CircularProgress size={20} color="inherit" /> : <SearchIcon />}
                    sx={{ flexGrow: 1, height: 40 }}
                  >
                    {loadingExternal ? 'Searching...' : 'Search'}
                  </Button>
                  <Button
                    variant="outlined"
                    color="secondary"
                    onClick={handleClearExternalData}
                    disabled={loadingExternal}
                    sx={{ height: 40 }}
                  >
                    Clear
                  </Button>
                </Grid>
              </Grid>
            </Paper>

            {/* Scraped Files List */}
            <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
              {loadingExternal ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', p: 8, gap: 2 }}>
                  <CircularProgress size={50} />
                  <Typography variant="body1" color="text.secondary">
                    Fetching files from external secondary sales directory...
                  </Typography>
                </Box>
              ) : !hasSearched ? (
                <Box sx={{ p: 6, textAlign: 'center' }}>
                  <SearchIcon sx={{ fontSize: 60, color: 'text.disabled', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary" gutterBottom>
                    Select Filters and Click Search
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Choose a Year &amp; Month (or date range) above, then click <strong>Search</strong> to load files.
                  </Typography>
                </Box>
              ) : filteredExternalFiles.length === 0 ? (
                <Box sx={{ p: 6, textAlign: 'center' }}>
                  <Typography variant="h6" color="text.secondary" gutterBottom>
                    No files found for the selected date range.
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Try adjusting the month, year, or date filters and click Search again.
                  </Typography>
                  <Button
                    variant="outlined"
                    startIcon={<RefreshIcon />}
                    onClick={handleClearExternalData}
                    sx={{ mt: 2 }}
                  >
                    Clear All Filters
                  </Button>
                </Box>
              ) : (
                <>
                  {/* Batch Action Toolbar */}
                  <Box
                    sx={{
                      p: 2,
                      bgcolor: 'grey.50',
                      borderBottom: 1,
                      borderColor: 'divider',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 2,
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                      <Button
                        variant="contained"
                        color="primary"
                        size="medium"
                        startIcon={batchProcessing ? <CircularProgress size={18} color="inherit" /> : <AutoFixIcon />}
                        disabled={batchProcessing || selectedFileNames.size === 0 || !apiConfigured}
                        onClick={() => handleStartBatchScan()}
                      >
                        {batchProcessing
                          ? `Scanning Batch (${batchProgress.current}/${batchProgress.total})...`
                          : `Auto-Scan & Compare Selected (${selectedFileNames.size})`}
                      </Button>

                      <Button
                        variant="outlined"
                        color="primary"
                        size="medium"
                        startIcon={<PlaylistCheckIcon />}
                        disabled={batchProcessing || !apiConfigured || filteredExternalFiles.filter((f) => !f.is_processed).length === 0}
                        onClick={() => {
                          const unscanned = filteredExternalFiles.filter((f) => !f.is_processed)
                          handleStartBatchScan(unscanned)
                        }}
                      >
                        Auto-Scan All New Files ({filteredExternalFiles.filter((f) => !f.is_processed).length})
                      </Button>

                      <FormControl size="small" sx={{ minWidth: 160 }}>
                        <InputLabel id="batch-select-label">Quick Selection</InputLabel>
                        <Select
                          labelId="batch-select-label"
                          value=""
                          label="Quick Selection"
                          disabled={batchProcessing}
                          onChange={(e) => {
                            const val = e.target.value
                            if (val === 'all_new') handleSelectAllNewFiles()
                            else if (val === 'top5_new') handleSelectTopNNewFiles(5)
                            else if (val === 'top10_new') handleSelectTopNNewFiles(10)
                            else if (val === 'top25_new') handleSelectTopNNewFiles(25)
                            else if (val === 'clear') handleClearSelection()
                          }}
                        >
                          <MenuItem value="top5_new">Top 5 Unscanned</MenuItem>
                          <MenuItem value="top10_new">Top 10 Unscanned</MenuItem>
                          <MenuItem value="top25_new">Top 25 Unscanned</MenuItem>
                          <MenuItem value="all_new">All Unscanned Files</MenuItem>
                          <MenuItem value="clear">Clear Selection</MenuItem>
                        </Select>
                      </FormControl>
                    </Box>

                    <Typography variant="body2" color="text.secondary" fontWeight="medium">
                      {selectedFileNames.size > 0
                        ? `${selectedFileNames.size} of ${filteredExternalFiles.length} file(s) selected`
                        : `${filteredExternalFiles.length} file(s) listed (${filteredExternalFiles.filter((f) => f.is_processed).length} scanned)`}
                    </Typography>
                  </Box>

                  {/* Batch Scanning Live Progress Bar */}
                  {batchProcessing && (
                    <Box sx={{ p: 2, bgcolor: 'primary.50', borderBottom: 1, borderColor: 'primary.200' }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="subtitle2" color="primary.main" fontWeight="bold">
                          ⚡ Batch Processing in Progress: {batchProgress.current} / {batchProgress.total} Files
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {batchProgress.autoMapped} Auto-Mapped | {batchProgress.mappingRequired} Mapping Required | {batchProgress.failed} Failed
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={batchProgress.total > 0 ? (batchProgress.current / batchProgress.total) * 100 : 0}
                        sx={{ height: 8, borderRadius: 4, mb: 1 }}
                      />
                      <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                        Currently processing: <strong>{batchProgress.currentFileName}</strong> (Checking for saved matching templates...)
                      </Typography>
                    </Box>
                  )}

                  <TableContainer sx={{ maxHeight: 600 }}>
                    <Table stickyHeader size="medium">
                      <TableHead>
                        <TableRow>
                          <TableCell padding="checkbox">
                            {(() => {
                              const currentPageFiles = filteredExternalFiles.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                              const isAllSelected = currentPageFiles.length > 0 && currentPageFiles.every((f) => selectedFileNames.has(f.name))
                              const isSomeSelected = currentPageFiles.some((f) => selectedFileNames.has(f.name)) && !isAllSelected
                              return (
                                <Checkbox
                                  size="small"
                                  indeterminate={isSomeSelected}
                                  checked={isAllSelected}
                                  onChange={handleSelectAllCurrentPage}
                                  disabled={batchProcessing}
                                />
                              )
                            })()}
                          </TableCell>
                          <TableCell width="60">Type</TableCell>
                          <TableCell>File Name</TableCell>
                          <TableCell width="150" align="center">Upload Date</TableCell>
                          <TableCell width="200" align="center">Status / Match %</TableCell>
                          <TableCell width="180" align="center">Action</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filteredExternalFiles
                          .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                          .map((file) => {
                            const isCurrentScanning = scanningFile === file.name
                            const isSelected = selectedFileNames.has(file.name)
                            return (
                              <TableRow
                                key={file.name}
                                hover
                                selected={isSelected}
                                sx={{
                                  bgcolor: isSelected ? '#fff176' : 'inherit',
                                  '&:hover': {
                                    bgcolor: isSelected ? '#ffee58' : 'action.hover',
                                  },
                                  '&.Mui-selected': {
                                    bgcolor: '#fff176',
                                    '&:hover': {
                                      bgcolor: '#ffee58',
                                    },
                                  },
                                  transition: 'background-color 0.2s',
                                }}
                              >
                                <TableCell padding="checkbox">
                                  <Checkbox
                                    size="small"
                                    checked={isSelected}
                                    onChange={() => handleToggleSelectFile(file.name)}
                                    disabled={batchProcessing}
                                  />
                                </TableCell>
                                <TableCell align="center">
                                  {getFileIcon(file.name)}
                                </TableCell>
                                <TableCell>
                                  <Tooltip title={`Open raw file: ${file.name}`} placement="top-start">
                                    <Box
                                      component="a"
                                      href={file.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      sx={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 0.5,
                                        color: 'primary.main',
                                        textDecoration: 'none',
                                        fontWeight: 500,
                                        wordBreak: 'break-all',
                                        '&:hover': {
                                          textDecoration: 'underline',
                                          color: 'primary.dark',
                                        },
                                      }}
                                    >
                                      <Typography
                                        variant="body1"
                                        fontWeight="medium"
                                        component="span"
                                        sx={{ wordBreak: 'break-all' }}
                                      >
                                        {file.name}
                                      </Typography>
                                      <OpenInNewIcon sx={{ fontSize: 14, flexShrink: 0, opacity: 0.7 }} />
                                    </Box>
                                  </Tooltip>
                                </TableCell>
                                <TableCell align="center">
                                  {file.date ? (
                                    <Chip
                                      icon={<CalendarIcon size="small" />}
                                      label={file.date}
                                      variant="outlined"
                                      size="small"
                                    />
                                  ) : (
                                    <Typography variant="body2" color="text.secondary">
                                      N/A
                                    </Typography>
                                  )}
                                </TableCell>
                                <TableCell align="center">
                                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, minWidth: 130 }}>
                                    {(() => {
                                      const status = file.status || (file.is_processed ? 'Completed' : 'New')
                                      const statusConfig = {
                                        'New': { label: 'New', color: 'default' },
                                        'Scanning': { label: 'Scanning...', color: 'info' },
                                        'Mapping Required': { label: 'Mapping Required', color: 'warning' },
                                        'Auto Mapped': { label: 'Auto Mapped', color: 'primary' },
                                        'Comparing': { label: 'Comparing', color: 'info' },
                                        'Completed': { label: 'Completed ✓', color: 'success', icon: <CheckCircleIcon color="success" /> },
                                        'Failed': { label: 'Failed', color: 'error' },
                                      }
                                      const config = statusConfig[status] || { label: status, color: 'default' }
                                      return (
                                        <Chip
                                          icon={config.icon}
                                          label={config.label}
                                          color={config.color}
                                          variant="outlined"
                                          size="small"
                                          sx={{ fontWeight: 'bold' }}
                                        />
                                      )
                                    })()}
                                    {file.is_processed && file.match_percentage !== null && file.match_percentage !== undefined ? (
                                      <Tooltip title={`${file.match_percentage}% of rows matched in DB`}>
                                        <Box sx={{ width: '100%', mt: 0.5 }}>
                                          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
                                            <Typography variant="caption" color="text.secondary" fontWeight="medium">
                                              Matched
                                            </Typography>
                                            <Typography
                                              variant="caption"
                                              fontWeight="bold"
                                              color={
                                                file.match_percentage >= 80
                                                  ? 'success.main'
                                                  : file.match_percentage >= 50
                                                  ? 'warning.main'
                                                  : 'error.main'
                                              }
                                            >
                                              {file.match_percentage}%
                                            </Typography>
                                          </Box>
                                          <LinearProgress
                                            variant="determinate"
                                            value={file.match_percentage}
                                            sx={{
                                              height: 6,
                                              borderRadius: 3,
                                              bgcolor: 'grey.200',
                                              '& .MuiLinearProgress-bar': {
                                                bgcolor:
                                                  file.match_percentage >= 80
                                                    ? 'success.main'
                                                    : file.match_percentage >= 50
                                                    ? 'warning.main'
                                                    : 'error.main',
                                                borderRadius: 3,
                                              },
                                            }}
                                          />
                                        </Box>
                                      </Tooltip>
                                    ) : null}
                                  </Box>
                                </TableCell>
                                <TableCell align="center">
                                  {isCurrentScanning ? (
                                    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1 }}>
                                      <CircularProgress size={20} />
                                      <Typography variant="caption" color="text.secondary">
                                        Processing...
                                      </Typography>
                                    </Box>
                                  ) : file.is_processed ? (
                                    <Button
                                      variant="contained"
                                      color="success"
                                      size="small"
                                      startIcon={<ViewIcon />}
                                      onClick={() => handleViewFile(file.name, file.document_id)}
                                    >
                                      View Data
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="contained"
                                      color="primary"
                                      size="small"
                                      startIcon={<PlayCircleIcon />}
                                      onClick={() => handleScanExternalFile(file.url, file.name, file.document_id)}
                                    >
                                      Scan File
                                    </Button>
                                  )}
                                </TableCell>
                              </TableRow>
                            )
                          })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  <TablePagination
                    rowsPerPageOptions={[10, 25, 50]}
                    component="div"
                    count={filteredExternalFiles.length}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={handleChangePage}
                    onRowsPerPageChange={handleChangeRowsPerPage}
                  />
                </>
              )}
            </Paper>
          </Box>
        </Fade>
      )}

      {/* TAB 1: Local Folder Processing */}
      {activeTab === 1 && (
        <Fade in={true}>
          <Box>
            {/* Control Panel */}
            <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                <Button
                  variant="contained"
                  size="large"
                  startIcon={isProcessing ? <CircularProgress size={20} color="inherit" /> : <PlayArrowIcon />}
                  onClick={startProcessing}
                  disabled={isProcessing || !apiConfigured}
                  sx={{ minWidth: 200 }}
                >
                  {isProcessing ? 'Processing...' : 'Process Folder'}
                </Button>

                <Button
                  variant="outlined"
                  size="large"
                  startIcon={<RefreshIcon />}
                  onClick={fetchResults}
                  disabled={isProcessing}
                >
                  Refresh Results
                </Button>

                <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
                  {results.length} result{results.length !== 1 ? 's' : ''} available
                </Typography>
              </Box>

              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                Place files in the <strong>backend/input</strong> folder and click "Process Folder" to extract data.
                Supported formats: Images (JPG, PNG, BMP, WebP, TIFF), PDF, DOCX, TXT, XLSX, CSV, PPTX.
              </Typography>
            </Paper>

            {/* Progress Indicator */}
            <ProgressIndicator
              isProcessing={isProcessing}
              processingComplete={processingComplete}
              progress={progress}
              clientElapsedTime={clientElapsedTime}
            />

            {/* Results Section */}
            {showResults && (
              <Fade in={true}>
                <Box sx={{ mt: 4 }}>
                  <Typography variant="h5" gutterBottom fontWeight="medium">
                    {processingComplete ? (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <CheckCircleIcon color="success" />
                        Extraction Results
                      </Box>
                    ) : (
                      'Extraction Results'
                    )}
                  </Typography>

                  {results.length === 0 ? (
                    <Paper
                      elevation={0}
                      sx={{
                        p: 6,
                        textAlign: 'center',
                        bgcolor: 'grey.50',
                        borderRadius: 2,
                      }}
                    >
                      <Typography variant="h6" color="text.secondary" gutterBottom>
                        No Results Yet
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Process files to see extraction results here
                      </Typography>
                    </Paper>
                  ) : (
                    <Grid container spacing={3}>
                      {results.map((result, index) => (
                        <Grid item xs={12} sm={6} md={4} lg={3} key={index}>
                          <Zoom in={true} style={{ transitionDelay: `${index * 50}ms` }}>
                            <div>
                              <FileCard result={result} />
                            </div>
                          </Zoom>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Box>
              </Fade>
            )}

            {/* Processing State Message */}
            {isProcessing && !showResults && (
              <Fade in={true}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 6,
                    textAlign: 'center',
                    bgcolor: 'grey.50',
                    borderRadius: 2,
                    mt: 4,
                  }}
                >
                  <CircularProgress size={40} sx={{ mb: 2 }} />
                  <Typography variant="h6" color="text.secondary" gutterBottom>
                    Processing in Progress
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Please wait while we extract data from your documents...
                    <br />
                    Results will appear here once processing is complete.
                  </Typography>
                </Paper>
              </Fade>
            )}
          </Box>
        </Fade>
      )}

      {/* TAB 2: Database Management */}
      {activeTab === 2 && (
        <Fade in={true}>
          <Box>
            <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 2 }}>
              <Typography variant="h6" gutterBottom color="primary" fontWeight="medium" sx={{ mb: 2 }}>
                Upload & Manage Extracted Data
              </Typography>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} md={4}>
                  <TextField
                    type="file"
                    fullWidth
                    onChange={handleFileChange}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ accept: ".pdf,.docx,.txt,.xlsx,.csv,.jpg,.jpeg,.png,.bmp,.webp,.tif,.tiff,.pptx" }}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <Button
                    variant="contained"
                    startIcon={processingFile ? <CircularProgress size={20} color="inherit" /> : <PlayArrowIcon />}
                    onClick={handleUploadFile}
                    disabled={!selectedFile || processingFile || !apiConfigured}
                    sx={{ height: 56 }}
                  >
                    {processingFile ? 'Uploading & Processing...' : 'Upload & Process'}
                  </Button>
                </Grid>
                <Grid item xs={12} md={4} sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                  <TextField
                    size="small"
                    placeholder="Filter by filename or stocklist code..."
                    value={dbFilter}
                    onChange={(e) => setDbFilter(e.target.value)}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                  <Button
                    variant="outlined"
                    startIcon={<RefreshIcon />}
                    onClick={() => fetchExtractedData()}
                    disabled={loadingDbData}
                  >
                    Refresh
                  </Button>
                  <Button
                    variant="outlined"
                    color="error"
                    onClick={handleClearAllData}
                    disabled={loadingDbData}
                  >
                    Clear All
                  </Button>
                </Grid>
              </Grid>
            </Paper>

            {/* Extracted Data Table */}
            <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
              {loadingDbData ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', p: 8, gap: 2 }}>
                  <CircularProgress size={50} />
                  <Typography variant="body1" color="text.secondary">
                    Loading extracted data...
                  </Typography>
                </Box>
              ) : extractedData.length === 0 ? (
                <Box sx={{ p: 6, textAlign: 'center' }}>
                  <Typography variant="h6" color="text.secondary" gutterBottom>
                    No Extracted Data Found
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Upload files to see processed data here.
                  </Typography>
                </Box>
              ) : (
                <>
                  <TableContainer sx={{ maxHeight: 600 }}>
                    <Table stickyHeader size="medium">
                      <TableHead>
                        <TableRow>
                          <TableCell width="50">ID</TableCell>
                          <TableCell>File Name</TableCell>
                          <TableCell>Extracted Text</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {extractedData
                          .slice(dbPage * dbRowsPerPage, dbPage * dbRowsPerPage + dbRowsPerPage)
                          .map((row) => (
                            <TableRow key={row.id} hover>
                              <TableCell>{row.id}</TableCell>
                              <TableCell>{row.file_name}</TableCell>
                              <TableCell sx={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                                {row.extracted_text.length > 200
                                  ? row.extracted_text.substring(0, 200) + '...'
                                  : row.extracted_text}
                              </TableCell>
                            </TableRow>
                          ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  <TablePagination
                    rowsPerPageOptions={[10, 25, 50]}
                    component="div"
                    count={extractedData.length}
                    rowsPerPage={dbRowsPerPage}
                    page={dbPage}
                    onPageChange={(e, newPage) => setDbPage(newPage)}
                    onRowsPerPageChange={(e) => {
                      setDbRowsPerPage(parseInt(e.target.value, 10));
                      setDbPage(0);
                    }}
                  />
                </>
              )}
            </Paper>
          </Box>
        </Fade>
      )}

      {/* TAB 3: Processing History */}
      {activeTab === 3 && (
        <Fade in={true}>
          <Box>
            <Paper elevation={2} sx={{ p: 3, mb: 3, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <HistoryIcon color="primary" sx={{ fontSize: 28 }} />
                  <Typography variant="h6" color="primary" fontWeight="medium">
                    Monthly File Processing History
                  </Typography>
                </Box>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<RefreshIcon />}
                  onClick={fetchProcessingHistory}
                  disabled={loadingHistory}
                >
                  Refresh History
                </Button>
              </Box>
              <TextField
                fullWidth
                size="small"
                placeholder="Search history by File Name, Document ID, Division, or Stockist Code..."
                value={historySearchQuery}
                onChange={(e) => { setHistorySearchQuery(e.target.value); setHistoryPage(0); }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon color="action" fontSize="small" />
                    </InputAdornment>
                  ),
                }}
              />
            </Paper>

            <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
              {loadingHistory ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', p: 8, gap: 2 }}>
                  <CircularProgress size={50} />
                  <Typography variant="body1" color="text.secondary">
                    Loading file processing history...
                  </Typography>
                </Box>
              ) : processingHistory.length === 0 ? (
                <Box sx={{ p: 6, textAlign: 'center' }}>
                  <HistoryIcon sx={{ fontSize: 60, color: 'text.disabled', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary" gutterBottom>
                    No Processing History Found
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Processed monthly files will automatically record reconciliation metrics here.
                  </Typography>
                </Box>
              ) : (
                <>
                  <TableContainer sx={{ maxHeight: 600 }}>
                    <Table stickyHeader size="medium">
                      <TableHead>
                        <TableRow>
                          <TableCell>Uploaded File</TableCell>
                          <TableCell width="140">Document ID</TableCell>
                          <TableCell width="120">Division</TableCell>
                          <TableCell width="130">Stockist Code</TableCell>
                          <TableCell width="110" align="center">Mapping Version</TableCell>
                          <TableCell width="160" align="center">Processed Date</TableCell>
                          <TableCell width="150" align="center">Match Breakdown</TableCell>
                          <TableCell width="140" align="center">Match %</TableCell>
                          <TableCell width="130" align="center">Status</TableCell>
                          <TableCell width="100" align="center">Action</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {processingHistory
                          .filter(item => {
                            if (!historySearchQuery.trim()) return true
                            const q = historySearchQuery.toLowerCase()
                            return (
                              (item.file_name && item.file_name.toLowerCase().includes(q)) ||
                              (item.document_id && item.document_id.toLowerCase().includes(q)) ||
                              (item.stockist_code && item.stockist_code.toLowerCase().includes(q)) ||
                              (item.division && item.division.toLowerCase().includes(q))
                            )
                          })
                          .slice(historyPage * historyRowsPerPage, historyPage * historyRowsPerPage + historyRowsPerPage)
                          .map((item) => {
                            const statusColor = {
                              'New': 'default',
                              'Scanning': 'info',
                              'Mapping Required': 'warning',
                              'Auto Mapped': 'primary',
                              'Comparing': 'info',
                              'Completed': 'success',
                              'Failed': 'error'
                            }[item.status] || 'default'
                            return (
                              <TableRow key={item.id} hover>
                                <TableCell sx={{ fontWeight: 'medium', wordBreak: 'break-all' }}>
                                  {item.file_name}
                                </TableCell>
                                <TableCell>
                                  <Chip size="small" label={item.document_id || 'N/A'} color="secondary" variant="outlined" />
                                </TableCell>
                                <TableCell>{item.division || 'N/A'}</TableCell>
                                <TableCell>
                                  <Chip size="small" label={item.stockist_code || 'N/A'} color="info" variant="outlined" />
                                </TableCell>
                                <TableCell align="center">
                                  <Chip size="small" label={`v${item.mapping_version}`} color="primary" />
                                </TableCell>
                                <TableCell align="center">
                                  <Typography variant="caption" display="block">{item.processed_date || 'N/A'}</Typography>
                                </TableCell>
                                <TableCell align="center">
                                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.2, alignItems: 'center' }}>
                                    <Typography variant="caption" color="success.main" fontWeight="bold">
                                      Matched: {item.matched_count}
                                    </Typography>
                                    <Typography variant="caption" color="warning.main">
                                      Diff: {item.mismatched_count} | Not Found: {item.rows_not_found}
                                    </Typography>
                                  </Box>
                                </TableCell>
                                <TableCell align="center">
                                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 90 }}>
                                    <Typography variant="caption" fontWeight="bold" color={item.match_percentage >= 80 ? 'success.main' : 'warning.main'}>
                                      {item.match_percentage}%
                                    </Typography>
                                    <LinearProgress
                                      variant="determinate"
                                      value={Math.min(100, Math.max(0, item.match_percentage))}
                                      sx={{ width: '100%', height: 5, borderRadius: 2, mt: 0.5 }}
                                    />
                                  </Box>
                                </TableCell>
                                <TableCell align="center">
                                  <Chip size="small" label={item.status} color={statusColor} variant="outlined" sx={{ fontWeight: 'bold' }} />
                                </TableCell>
                                <TableCell align="center">
                                  <Tooltip title="Inspect File Details">
                                    <IconButton
                                      size="small"
                                      color="primary"
                                      onClick={() => handleViewFile(item.file_name, item.document_id !== 'N/A' ? item.document_id : null)}
                                    >
                                      <ViewIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                </TableCell>
                              </TableRow>
                            )
                          })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  <TablePagination
                    rowsPerPageOptions={[10, 25, 50]}
                    component="div"
                    count={processingHistory.length}
                    rowsPerPage={historyRowsPerPage}
                    page={historyPage}
                    onPageChange={(e, newPage) => setHistoryPage(newPage)}
                    onRowsPerPageChange={(e) => {
                      setHistoryRowsPerPage(parseInt(e.target.value, 10))
                      setHistoryPage(0)
                    }}
                  />
                </>
              )}
            </Paper>
          </Box>
        </Fade>
      )}
    </Box>
  )
}

export default Dashboard
