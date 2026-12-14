import React, { useState, useEffect } from 'react';
import {
  Box, Typography, Paper, FormControl, InputLabel, Select, MenuItem,
  Button, CircularProgress, Alert, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, IconButton, Tooltip
} from '@mui/material';
import { Sync as SyncIcon, CheckCircle as CheckCircleIcon, Warning as WarningIcon, Save as SaveIcon, Cancel as CancelIcon } from '@mui/icons-material';
import api from '../services/api';

const StoreReconciliation = ({ filename, stocklistCode, division, extractedColumns, dbColumns }) => {
  const [extractedCol, setExtractedCol] = useState('');
  const [dbCol, setDbCol] = useState('');
  const [extractedProductCol, setExtractedProductCol] = useState('');
  const [dbProductCol, setDbProductCol] = useState('');
  const [isComparing, setIsComparing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [comparisonResults, setComparisonResults] = useState([]);
  const [comparisonSummary, setComparisonSummary] = useState(null);
  const [compareError, setCompareError] = useState('');
  const [success, setSuccess] = useState(null);
  console.log("StoreReconciliation props:", { filename, stocklistCode, division, extractedColumns, dbColumns });

  useEffect(() => {
    // Only fetch mapping and auto-compare if stocklistCode is valid and we haven't already performed a comparison
    // Added comparisonResults.length === 0 to ensure auto-compare only happens if no results are present
    if (stocklistCode && stocklistCode !== 'N/A' && comparisonResults.length === 0 && !isComparing) {
      fetchMapping();
    }
  }, [stocklistCode, comparisonResults.length, isComparing]); // Depend on length to avoid deep compare of array

  const fetchMapping = async () => {
    setLoading(true); // Indicate loading while fetching mapping and potentially auto-comparing
    try {
      const res = await api.get(`/store-column-mapping/${stocklistCode}`);
      if (res.data.success && res.data.mapping) {
        setExtractedCol(res.data.mapping.extracted_column);
        setDbCol(res.data.mapping.db_column);
        // Note: Backend might not store the product column mappings yet, so we default to 'Item Name' and 'Product_name' if empty
        setExtractedProductCol('Item Name');
        setDbProductCol('Product_name');
      } else {
        setExtractedProductCol('Item Name');
        setDbProductCol('Product_name');
      }
    } catch (err) {
      console.error('Error fetching mapping:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCompare = async (extCol = extractedCol, databaseCol = dbCol) => {
    if (!extCol || !databaseCol || !extractedProductCol || !dbProductCol) return;
    if (isComparing) return; // Prevent multiple calls if already comparing

    setIsComparing(true);
    setLoading(true); // Keep loading true for the duration of the comparison API call
    setCompareError(null);
    setComparisonResults([]); // Clear previous results
    setComparisonSummary(null);
    setSuccess(null);

    const payload = {
      filename,
      stocklist_code: stocklistCode,
      division: division,
      extracted_column: extCol,
      db_column: databaseCol,
      extracted_product_column: extractedProductCol,
      database_product_column: dbProductCol,
      table_index: 0,
    };

    console.log("COMPARE REQUEST:", payload);

    try {
      const res = await api.post(`/store-column-mapping/compare`, payload);
      
      console.log("========== COMPARE RESPONSE ==========");
      console.log("Full response:", res);
      console.log("Response data:", res.data);
      console.log("Comparisons:", res.data?.comparisons);
      console.log("Comparison count:", res.data?.comparisons?.length);

      if (res.data.success) {
        setComparisonResults(Array.isArray(res.data.comparisons) ? res.data.comparisons : []);
        setComparisonSummary(res.data.summary || null);
      } else {
        setCompareError(res.data.detail || 'Comparison failed: Unknown error from backend.');
      }
    } catch (err) {
      console.error('API Error during comparison:', err);
      setCompareError(err.response?.data?.detail || 'Error comparing columns. Please check the network connection.');
    } finally {
      setIsComparing(false);
      setLoading(false);
    }
  };

  const handleApply = async () => {
    if (!comparisonResults || !comparisonResults.some(c => c.status === 'MISMATCHED')) return;
    setLoading(true);
    setCompareError(null);
    setSuccess(null);
    try {
      // Filter only for actual proposed edits based on status
      const editsToSend = comparisonResults.filter(c => c.status === 'MISMATCHED' && c.database_record_id !== null).map(c => ({
        db_record_id: c.database_record_id,
        original_db_value: c.database_value,
        new_extracted_value: c.extracted_value
      }));

      console.log("Edits to send:", editsToSend);

      if (editsToSend.length === 0) {
        setSuccess("No actual edits to apply.");
        setLoading(false);
        return;
      }

      const res = await api.post(`/store-column-mapping/apply`, {
        stocklist_code: stocklistCode,
        extracted_column: extractedCol,
        db_column: dbCol,
        edits: editsToSend,
      });
      if (res.data.success) {
        setSuccess(res.data.message);
        // Re-compare to show updated stats
        handleCompare();
      }
    } catch (err) {
      setCompareError(err.response?.data?.detail || 'Error applying edits');
    } finally {
      setLoading(false);
    }
  };

  if (!stocklistCode || stocklistCode === 'N/A') return null;

  return (
    <Paper elevation={2} sx={{ p: 3, mb: 4, borderRadius: 2 }}>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h6" fontWeight="bold" color="primary" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <SyncIcon /> Data Reconciliation & Mapping
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Select columns to compare extracted data against database records. If they do not match, the database records will be updated with the extracted values.
        </Typography>
      </Box>

      <Typography variant="subtitle1" fontWeight="bold" sx={{ mt: 2, mb: 1 }}>Row Identifier Mapping</Typography>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', mb: 3, flexWrap: 'wrap' }}>
        <FormControl size="small" sx={{ minWidth: 250 }}>
          <InputLabel>Extracted Row Key (e.g. Item Name)</InputLabel>
          <Select value={extractedProductCol} label="Extracted Row Key (e.g. Item Name)" onChange={(e) => setExtractedProductCol(e.target.value)}>
            {extractedColumns.map(col => <MenuItem key={col} value={col}>{col}</MenuItem>)}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 250 }}>
          <InputLabel>Database Row Key (e.g. Product_name)</InputLabel>
          <Select value={dbProductCol} label="Database Row Key (e.g. Product_name)" onChange={(e) => setDbProductCol(e.target.value)}>
            {dbColumns.map(col => <MenuItem key={col} value={col}>{col.replace(/_/g, ' ').toUpperCase()}</MenuItem>)}
          </Select>
        </FormControl>
      </Box>

      <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>Data Column Mapping</Typography>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', mb: 3, flexWrap: 'wrap' }}>
        <FormControl size="small" sx={{ minWidth: 250 }}>
          <InputLabel>Extracted Data Column (e.g. Qty)</InputLabel>
          <Select value={extractedCol} label="Extracted Data Column (e.g. Qty)" onChange={(e) => setExtractedCol(e.target.value)}>
            {extractedColumns.map(col => <MenuItem key={col} value={col}>{col}</MenuItem>)}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 250 }}>
          <InputLabel>Database Data Column</InputLabel>
          <Select value={dbCol} label="Database Data Column" onChange={(e) => setDbCol(e.target.value)}>
            {dbColumns.map(col => <MenuItem key={col} value={col}>{col.replace(/_/g, ' ').toUpperCase()}</MenuItem>)}
          </Select>
        </FormControl>

        <Button 
          variant="contained" 
          onClick={() => handleCompare(extractedCol, dbCol)}
          disabled={!extractedCol || !dbCol || !extractedProductCol || !dbProductCol || isComparing}
          startIcon={isComparing ? <CircularProgress size={20} color="inherit" /> : <SyncIcon />}
        >
          {isComparing ? 'Comparing...' : 'Compare'}
        </Button>
      </Box>

      {compareError && <Alert severity="error" sx={{ mb: 2 }}>{compareError}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

      {comparisonSummary && (
        <Box>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <Chip color="success" icon={<CheckCircleIcon />} label={`Matched: ${comparisonSummary.matched}`} />
            <Chip color="warning" icon={<WarningIcon />} label={`Mismatched: ${comparisonSummary.mismatched}`} />
            {comparisonSummary.product_not_found > 0 && <Chip color="error" icon={<CancelIcon />} label={`Product Not Found in DB: ${comparisonSummary.product_not_found}`} />}
            {comparisonSummary.not_found_in_extracted > 0 && <Chip color="default" label={`Not Found in Extracted: ${comparisonSummary.not_found_in_extracted}`} />}
            {comparisonSummary.empty_value > 0 && <Chip color="info" label={`Empty Value: ${comparisonSummary.empty_value}`} />}
            <Chip color="primary" label={`Matching: ${comparisonSummary.matching_percentage.toFixed(1)}%`} />
          </Box>
        </Box>
      )}

      {comparisonResults.length > 0 && (
        <div className="comparison-results">
          <Typography variant="subtitle1" fontWeight="bold" sx={{ mt: 2, mb: 1 }}>
            Detailed Product Comparison
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 400, mb: 2 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold' }}>Product Name</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>
                    Extracted {extractedCol}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>
                    Database {dbCol}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {comparisonResults.map((row, index) => (
                  <TableRow key={row.database_record_id || index}>
                    <TableCell>
                      {row.extracted_product_name ||
                       row.database_product_name ||
                       "-"}
                    </TableCell>
                    <TableCell sx={row.status === 'MISMATCHED' ? { color: 'error.main', fontWeight: 'bold' } : {}}>{row.extracted_value ?? '—'}</TableCell>
                    <TableCell sx={row.status === 'MISMATCHED' ? { color: 'error.main', fontWeight: 'bold' } : {}}>{row.database_value ?? '—'}</TableCell>
                    <TableCell>
                      <Chip size="small" 
                            color={
                              row.status === 'MATCHED' ? 'success' :
                              row.status === 'MISMATCHED' ? 'warning' :
                              row.status === 'PRODUCT NOT FOUND IN DATABASE' ? 'error' :
                              row.status === 'NOT FOUND IN EXTRACTED' ? 'default' :
                              row.status === 'EMPTY VALUE' ? 'default' : 'default'
                            }
                            icon={
                              row.status === 'MATCHED' ? <CheckCircleIcon /> :
                              row.status === 'MISMATCHED' ? <WarningIcon /> :
                              row.status === 'PRODUCT NOT FOUND IN DATABASE' ? <CancelIcon /> : null
                            }
                            label={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {comparisonResults.some(c => c.status === 'MISMATCHED') && (
            <Button 
              variant="contained" 
              color="secondary"
              onClick={handleApply}
              disabled={loading}
              startIcon={<SaveIcon />}
            >
              Confirm & Apply Edits to Database
            </Button>
          )}
          
          {!comparisonResults.some(c => c.status === 'MISMATCHED') && (
            <Alert severity="success" sx={{ mt: 2 }}>All reconciliation issues resolved! No edits required.</Alert>
          )}
        </div>
      )}

      {!comparisonSummary && !compareError && !loading && comparisonResults.length === 0 && (extractedCol && dbCol) && (
        <Alert severity="info" sx={{ mt: 2 }}>Click 'Compare' to see detailed reconciliation results.</Alert>
      )}

      {!comparisonSummary && !compareError && !loading && comparisonResults.length === 0 && (extractedCol && dbCol) && isComparing === false && ( 
        <Alert severity="info" sx={{ mt: 2 }}>No comparison rows were returned by the backend.</Alert>
      )}

      {compareError && (
        <Alert severity="error" sx={{ mt: 2 }}>Comparison failed: {compareError}</Alert>
      )}
    </Paper>
  );
};

export default StoreReconciliation;
