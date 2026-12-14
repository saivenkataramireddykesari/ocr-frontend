import React, { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Box, Typography, Button, Paper, Chip, Divider, Alert,
  CircularProgress, Tooltip, IconButton, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Badge,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  Select, MenuItem, FormControl, InputLabel, Grid
} from '@mui/material'
import {
  ArrowBack as ArrowBackIcon,
  Refresh as RefreshIcon,
  Compare as CompareIcon,
  Save as SaveIcon,
  RestartAlt as ResetIcon,
  Key as KeyIcon,
  CheckCircle as CheckIcon,
  Warning as WarningIcon,
  Cancel as CancelIcon,
  Storage as StorageIcon,
  Edit as EditIcon,
  Lock as LockIcon,
  LockOpen as LockOpenIcon,
  FolderSpecial as TemplateIcon,
  Delete as DeleteIcon,
  PlaylistAddCheck as ApplyIcon,
  AddBox as AddTemplateIcon,
} from '@mui/icons-material'
import { useNavigate, useLocation } from 'react-router-dom'
import * as api from '../services/api'
import '../mapping-colors.css'

// ── Colour palette (12 slots) ─────────────────────────────────────────────
const PALETTE = [
  { bg: '#e3f2fd', border: '#1976d2', cellBg: '#f0f8ff' },
  { bg: '#e8f5e9', border: '#388e3c', cellBg: '#f1faf1' },
  { bg: '#fff8e1', border: '#f9a825', cellBg: '#fffcf0' },
  { bg: '#fce4ec', border: '#c2185b', cellBg: '#fff5f8' },
  { bg: '#ede7f6', border: '#6a1b9a', cellBg: '#f8f3ff' },-
  { bg: '#e0f7fa', border: '#00838f', cellBg: '#f0fdff' },
  { bg: '#fff3e0', border: '#e65100', cellBg: '#fffaf0' },
  { bg: '#e8eaf6', border: '#283593', cellBg: '#f4f5ff' },
  { bg: '#e0f2f1', border: '#00695c', cellBg: '#f0faf8' },
  { bg: '#f3e5f5', border: '#7b1fa2', cellBg: '#fcf4ff' },
  { bg: '#fbe9e7', border: '#bf360c', cellBg: '#fff5f3' },
  { bg: '#f9fbe7', border: '#827717', cellBg: '#fdfff0' },
]

const ROW_KEY_STYLE = { bg: '#fff8e1', border: '#f57f17', cellBg: '#fffdf5' }

// ── Helpers ───────────────────────────────────────────────────────────────
function getHeaderSx(colName, colMappings, rowKeySource, rowKeyDb, side) {
  const key = side === 'source' ? rowKeySource : rowKeyDb
  if (colName === key) {
    return {
      bgcolor: ROW_KEY_STYLE.bg,
      borderBottom: `3px solid ${ROW_KEY_STYLE.border}`,
      cursor: 'pointer',
      fontWeight: 'bold',
      whiteSpace: 'nowrap',
    }
  }
  const idx = colMappings.findIndex(m =>
    side === 'source' ? m.sourceCol === colName : m.dbCol === colName
  )
  if (idx >= 0) {
    const p = PALETTE[idx % PALETTE.length]
    return {
      bgcolor: p.bg,
      borderBottom: `3px solid ${p.border}`,
      cursor: 'pointer',
      fontWeight: 'bold',
      whiteSpace: 'nowrap',
    }
  }
  return {
    bgcolor: 'primary.light',
    color: 'white',
    cursor: 'pointer',
    fontWeight: 'bold',
    whiteSpace: 'nowrap',
    '&:hover': { bgcolor: 'primary.main' },
  }
}

function getCellSx(colName, colMappings, rowKeySource, rowKeyDb, side) {
  const key = side === 'source' ? rowKeySource : rowKeyDb
  if (colName === key) return { bgcolor: ROW_KEY_STYLE.cellBg, fontWeight: 600 }
  const idx = colMappings.findIndex(m =>
    side === 'source' ? m.sourceCol === colName : m.dbCol === colName
  )
  if (idx >= 0) return { bgcolor: PALETTE[idx % PALETTE.length].cellBg }
  return {}
}

// ── Fuzzy Similarity Metric (Levenshtein + Token Set Ratio) ───────────────
function calculateFuzzyScore(str1, str2) {
  if (!str1 || !str2) return 0
  const s1 = String(str1).trim().toLowerCase()
  const s2 = String(str2).trim().toLowerCase()
  if (s1 === s2) return 100

  // 1. Token set similarity
  const tokens1 = s1.split(/[^a-z0-9]+/).filter(Boolean)
  const tokens2 = s2.split(/[^a-z0-9]+/).filter(Boolean)

  let tokenScore = 0
  if (tokens1.length > 0 && tokens2.length > 0) {
    const set1 = new Set(tokens1)
    const set2 = new Set(tokens2)
    let overlap = 0
    for (const t of set1) {
      if (set2.has(t)) overlap++
    }
    tokenScore = (2.0 * overlap / (set1.size + set2.size)) * 100
  }

  // 2. Levenshtein ratio
  const m = s1.length
  const n = s2.length
  if (m === 0 || n === 0) return Math.round(tokenScore)

  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  )
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  const levDist = dp[m][n]
  const levScore = ((Math.max(m, n) - levDist) / Math.max(m, n)) * 100

  return Math.round(Math.max(tokenScore, levScore))
}

// ── Auto-match current source rows to database rows using row keys ─────────────
function autoMatchRows(fileRows, fileColumns, dbRecords, rkSource, rkDb, threshold = 75) {
  if (!fileRows || fileRows.length === 0 || !dbRecords || dbRecords.length === 0 || !rkSource || !rkDb) {
    return []
  }

  const srcColIdx = Array.isArray(fileColumns) ? fileColumns.indexOf(rkSource) : -1

  const dbEntries = []
  dbRecords.forEach((row, di) => {
    const val = row[rkDb]
    if (val !== null && val !== undefined) {
      const clean = String(val).trim().toLowerCase()
      if (clean) {
        dbEntries.push({ clean, di, original: String(val) })
      }
    }
  })

  const matched = []
  const usedDb = new Set()

  fileRows.forEach((srcRow, si) => {
    let srcVal = null
    if (Array.isArray(srcRow)) {
      if (srcColIdx >= 0 && srcColIdx < srcRow.length) {
        srcVal = srcRow[srcColIdx]
      }
    } else if (srcRow && typeof srcRow === 'object') {
      srcVal = srcRow[rkSource]
    }

    if (srcVal === null || srcVal === undefined) return
    const cleanSrc = String(srcVal).trim().toLowerCase()
    if (!cleanSrc || cleanSrc === '-' || cleanSrc === 'null') return

    // 1. Exact Match
    const exactEntry = dbEntries.find(e => !usedDb.has(e.di) && e.clean === cleanSrc)
    if (exactEntry) {
      usedDb.add(exactEntry.di)
      matched.push({
        sourceIdx: si,
        dbIdx: exactEntry.di,
        pairIdx: matched.length,
        matchScore: 100,
        matchType: 'exact'
      })
      return
    }

    // 2. Alpha-numeric Match
    const alphaSrc = cleanSrc.replace(/[^a-z0-9]/g, '')
    if (alphaSrc.length > 2) {
      const alphaEntry = dbEntries.find(e => {
        if (usedDb.has(e.di)) return false
        const alphaDb = e.clean.replace(/[^a-z0-9]/g, '')
        return alphaDb && (alphaSrc === alphaDb || alphaSrc.includes(alphaDb) || alphaDb.includes(alphaSrc))
      })
      if (alphaEntry) {
        usedDb.add(alphaEntry.di)
        matched.push({
          sourceIdx: si,
          dbIdx: alphaEntry.di,
          pairIdx: matched.length,
          matchScore: 90,
          matchType: 'alphanumeric'
        })
        return
      }
    }

    // 3. Fuzzy Match Fallback (RapidFuzz equivalent)
    let bestScore = 0
    let bestDbIdx = -1

    dbEntries.forEach(e => {
      if (usedDb.has(e.di)) return
      const score = calculateFuzzyScore(cleanSrc, e.clean)
      if (score > bestScore) {
        bestScore = score
        bestDbIdx = e.di
      }
    })

    if (bestDbIdx >= 0 && bestScore >= threshold) {
      usedDb.add(bestDbIdx)
      matched.push({
        sourceIdx: si,
        dbIdx: bestDbIdx,
        pairIdx: matched.length,
        matchScore: bestScore,
        matchType: 'fuzzy'
      })
    }
  })

  return matched
}

// ── Row-level background for mapped row indices
function getRowMappingBg(rowIndex, mappedRowIndices, pendingRowIndex, side) {
  if (pendingRowIndex === rowIndex && side === 'source') return '#fff3e0'
  const pair = mappedRowIndices.find(p => side === 'source' ? p.sourceIdx === rowIndex : p.dbIdx === rowIndex)
  if (pair) return PALETTE[pair.pairIdx % PALETTE.length].cellBg
  return undefined
}

// ── Clickable Table ───────────────────────────────────────────────────────
const ClickableTable = ({
  title, color = 'primary', columns, rows, isLoading, emptyMsg, emptySeverity = 'info',
  onColClick, onColDblClick, colMappings, rowKeyCol, side,
  onRowClick, mappedRowIndices = [], pendingRowIndex = null, rowMappingMode = false,
}) => {
  const displayRows = rows.slice(0, 80)

  return (
    <Paper elevation={1} sx={{ p: 2, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight="bold" color={color} gutterBottom>
        {title}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        {rowMappingMode
          ? '👆 Click a row to select it for row mapping'
          : side === 'source'
            ? 'Single-click to map column | Double-click to set Source Row Key'
            : 'Single-click / double-click to set DB Row Key | Click with source column selected to map pair'}
      </Typography>

      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
      ) : columns.length === 0 ? (
        <Alert severity={emptySeverity}>{emptyMsg}</Alert>
      ) : (
        <TableContainer sx={{ maxHeight: 420, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                {/* Row-number header */}
                <TableCell sx={{ bgcolor: 'grey.200', fontWeight: 'bold', width: 36, p: '4px 6px' }}>#</TableCell>
                {columns.map(col => (
                  <TableCell
                    key={col}
                    onClick={() => onColClick && onColClick(col)}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      onColDblClick && onColDblClick(col)
                    }}
                    sx={getHeaderSx(col, colMappings, side === 'source' ? rowKeyCol : '', side === 'db' ? rowKeyCol : '', side)}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      {col === rowKeyCol && <KeyIcon sx={{ fontSize: 13, color: '#f57f17' }} />}
                      {col}
                    </Box>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {displayRows.map((row, ri) => {
                const rowBg = getRowMappingBg(ri, mappedRowIndices, pendingRowIndex, side)
                const isPending = pendingRowIndex === ri && side === 'source'
                const isMapped = mappedRowIndices.some(p => side === 'source' ? p.sourceIdx === ri : p.dbIdx === ri)
                return (
                  <TableRow
                    key={ri}
                    sx={{
                      bgcolor: rowBg,
                      outline: isPending ? '2px solid #f9a825' : isMapped ? '1px solid #aaa' : 'none',
                      cursor: 'pointer',
                      '&:hover': { filter: 'brightness(0.95)' },
                    }}
                  >
                    {/* Clickable row number cell */}
                    <TableCell
                      onClick={() => onRowClick && onRowClick(ri)}
                      sx={{
                        fontWeight: 'bold', fontSize: 11, color: 'text.secondary',
                        width: 36, p: '4px 6px',
                        bgcolor: isPending ? '#f9a825' : isMapped ? '#e0e0e0' : 'grey.100',
                        cursor: 'pointer',
                        '&:hover': { bgcolor: 'primary.light', color: 'white' },
                      }}
                    >
                      {ri + 1}
                    </TableCell>
                    {columns.map((col, ci) => {
                      const val = Array.isArray(row) ? row[ci] : row[col]
                      return (
                        <TableCell
                          key={col}
                          onClick={() => {
                            if (rowMappingMode) {
                              onRowClick && onRowClick(ri)
                            } else {
                              onColClick && onColClick(col)
                            }
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation()
                            onColDblClick && onColDblClick(col)
                          }}
                          sx={getCellSx(col, colMappings, side === 'source' ? rowKeyCol : '', side === 'db' ? rowKeyCol : '', side)}
                        >
                          {val === null || val === undefined || val === '' ? '-' : String(val)}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {rows.length > 80 && (
        <Typography variant="caption" color="text.secondary">…and {rows.length - 80} more rows</Typography>
      )}
    </Paper>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────
const FileDetail = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { result } = location.state || {}

  // Scan state
  const [scannedData, setScannedData] = useState(null)
  const [scanLoading, setScanLoading] = useState(false)
  const [scanError, setScanError] = useState(null)

  // DB records state
  const [dbData, setDbData] = useState(null)
  const [dbLoading, setDbLoading] = useState(false)
  const [dbError, setDbError] = useState(null)

  // Column mapping state
  const [rowKeySource, setRowKeySource] = useState('')
  const [rowKeyDb, setRowKeyDb] = useState('')
  const [colMappings, setColMappings] = useState([])  // [{sourceCol, dbCol}]
  const [pendingSource, setPendingSource] = useState(null)
  const [savedMapping, setSavedMapping] = useState(null)
  const [mappingDirty, setMappingDirty] = useState(false)
  const [mappingLocked, setMappingLocked] = useState(false)  // true = saved/loaded mapping is locked (view mode)
  const [mappingStatus, setMappingStatus] = useState('')

  // Row mapping state
  const [rowMappingMode, setRowMappingMode] = useState(false)  // toggle row-mapping mode
  const [pendingRowIndex, setPendingRowIndex] = useState(null)  // source row idx awaiting db row
  const [rowMappings, setRowMappings] = useState([])  // [{sourceIdx, dbIdx, pairIdx}]
  const [showMappedTable, setShowMappedTable] = useState(false)

  // Compare state
  const [compareLoading, setCompareLoading] = useState(false)
  const [compareError, setCompareError] = useState(null)
  const [compareResults, setCompareResults] = useState(null)

  // Save-to-DB state
  const [saveDbLoading, setSaveDbLoading] = useState(false)
  const [saveDbStatus, setSaveDbStatus] = useState('')

  // Reusable Mapping Templates state
  const [allTemplates, setAllTemplates] = useState([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [saveTemplateDialogOpen, setSaveTemplateDialogOpen] = useState(false)
  const [templateNameInput, setTemplateNameInput] = useState('')
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [fingerprintMatch, setFingerprintMatch] = useState(true)
  const [fingerprintVerified, setFingerprintVerified] = useState(false)
  const [savedFingerprint, setSavedFingerprint] = useState(null)
  const [keyCorrections, setKeyCorrections] = useState([])  // [{ source_value, db_value }]
  const [selectedCorrections, setSelectedCorrections] = useState({})  // { [sourceVal]: targetDbVal }

  // Derived
  const fileName = scannedData?.file_name || result?.file_name || ''
  const documentId = scannedData?.document_id || result?.document_id || ''
  const stockistCode = dbData?.parsed_data?.stockist_code || scannedData?.stocklist_code || dbData?.stocklist_code || ''
  const division = scannedData?.division || dbData?.parsed_data?.division_name || dbData?.division || ''
  const fileExt = fileName && fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : ''

  const mappingKeyDisplay = useMemo(() => {
    const divClean = division ? division.toUpperCase() : 'UNKNOWN'
    const stkClean = stockistCode ? stockistCode.toUpperCase() : 'UNKNOWN'
    const docClean = 'sales'
    const extClean = fileExt ? fileExt.toLowerCase() : 'unknown'
    return `${divClean}|${stkClean}|${docClean}|${extClean}`
  }, [division, stockistCode, fileExt])

  const fileColumns = useMemo(() => scannedData?.tables?.[0]?.columns || [], [scannedData])
  const fileRows = useMemo(() => scannedData?.tables?.[0]?.rows || [], [scannedData])
  const dbRecords = dbData?.records || []
  const dbColumns = useMemo(() =>
    dbRecords.length > 0
      ? Object.keys(dbRecords[0]).filter(k => k !== 'extracted_text')
      : [],
    [dbRecords])

  // Compute unmatched source rows that failed auto-matching
  const unmatchedSourceRows = useMemo(() => {
    if (!fileRows || fileRows.length === 0 || !rowKeySource) return []
    const srcColIdx = fileColumns.indexOf(rowKeySource)
    if (srcColIdx < 0) return []

    const list = []
    const seenVals = new Set()
    fileRows.forEach((row, ri) => {
      const isMatched = rowMappings.some(p => p.sourceIdx === ri)
      if (!isMatched) {
        const val = Array.isArray(row) ? row[srcColIdx] : row[rowKeySource]
        const cleanVal = val !== null && val !== undefined ? String(val).trim() : ''
        if (cleanVal && !seenVals.has(cleanVal)) {
          seenVals.add(cleanVal)
          list.push({ sourceIdx: ri, sourceValue: cleanVal })
        }
      }
    })
    return list
  }, [fileRows, fileColumns, rowKeySource, rowMappings])

  // Compute database row options for key corrections dropdown
  const dbProductOptions = useMemo(() => {
    if (!dbRecords || dbRecords.length === 0 || !rowKeyDb) return []
    const set = new Set()
    dbRecords.forEach(r => {
      const val = r[rowKeyDb]
      if (val !== null && val !== undefined) {
        const clean = String(val).trim()
        if (clean) set.add(clean)
      }
    })
    return Array.from(set).sort()
  }, [dbRecords, rowKeyDb])

  // ── Effects ───────────────────────────────────────────────────────────
  useEffect(() => {
    setDbData(null)
    setDbError(null)
    setRowMappings([])
    setShowMappedTable(false)
    setSavedMapping(null)
    setSelectedTemplateId('')
    setKeyCorrections([])
    setSelectedCorrections({})
    setMappingStatus('')
    setMappingLocked(false)
    setMappingDirty(false)
    if (result?.file_name) handleScan()
  }, [result?.file_name, result?.document_id]) // eslint-disable-line

  useEffect(() => {
    fetchTemplates()
  }, []) // eslint-disable-line

    useEffect(() => {
    if (rowKeySource && rowKeyDb && fileRows.length > 0 && dbRecords.length > 0) {
      const autoRows = autoMatchRows(fileRows, fileColumns, dbRecords, rowKeySource, rowKeyDb)
      if (autoRows.length > 0) {
        setRowMappings(autoRows)
        setShowMappedTable(true)
      }
    }
  }, [rowKeySource, rowKeyDb, fileRows, dbRecords, fileColumns])

  // Auto-default row keys to "Product Name" / "Product_name" when columns
  // arrive and the user (or a saved mapping) hasn't picked them yet.
  useEffect(() => {
    if (!rowKeySource && fileColumns.length > 0) {
      const match = fileColumns.find(c => {
        const lower = c.toLowerCase().trim()
        return lower === 'product name' || lower === 'product_name' || lower === 'item name' || lower === 'item_name' || lower === 'particulars' || lower === 'description' || lower === 'product'
      })
      if (match) { setRowKeySource(match); setMappingDirty(true) }
    }
  }, [fileColumns, rowKeySource])

  useEffect(() => {
    if (!rowKeyDb && dbColumns.length > 0) {
      const match = dbColumns.find(c => {
        const lower = c.toLowerCase().trim()
        return lower === 'product_name' || lower === 'product name' || lower === 'item_name' || lower === 'item name' || lower === 'product'
      })
      if (match) { setRowKeyDb(match); setMappingDirty(true) }
    }
  }, [dbColumns, rowKeyDb])

  // ── Template Management Functions ────────────────────────────────────
  const fetchTemplates = useCallback(async () => {
    try {
      const res = await api.getDocumentMappings()
      if (res.success) {
        setAllTemplates(res.mappings || [])
      }
    } catch (e) {
      console.error('Error fetching templates:', e)
    }
  }, [])

  const applyTemplate = (templateObj) => {
    if (!templateObj) return
    setSavedMapping(templateObj)
    setSelectedTemplateId(templateObj.id)
    const rkSrc = templateObj.row_key_source || ''
    const rkDbCol = templateObj.row_key_database || ''
    setRowKeySource(rkSrc)
    setRowKeyDb(rkDbCol)
    const loadedCols = (templateObj.columns || []).map(c => ({
      sourceCol: c.source_column_name,
      dbCol: c.database_column,
    }))
    setColMappings(loadedCols)
    const loadedCorrections = templateObj.mapping_config?.key_corrections || templateObj.key_corrections || []
    setKeyCorrections(loadedCorrections)

    // Auto-match current source rows to database rows using row keys instead of reusing old row indexes
    const autoRows = autoMatchRows(fileRows, fileColumns, dbRecords, rkSrc, rkDbCol)
    setRowMappings(autoRows)
    if (autoRows.length > 0) setShowMappedTable(true)
    setMappingDirty(false)
    setMappingLocked(true)
    setFingerprintMatch(true)
    setMappingStatus(`✓ Reusable Template "${templateObj.mapping_name}" (v${templateObj.version}) applied!`)

    const activeMonth = dbData?.parsed_data?.month ?? null
    const activeYear = dbData?.parsed_data?.year ?? null
    if (loadedCols.length > 0 && rkSrc && rkDbCol && activeMonth && activeYear && dbRecords.length > 0) {
      executeCompare(loadedCols, rkSrc, rkDbCol, null, { month: activeMonth, year: activeYear })
    }
  }

  const handleApplyCorrection = async (sourceValue, targetDbValue) => {
    if (!sourceValue || !targetDbValue) return

    const updatedCorrections = [
      ...keyCorrections.filter(c => c.source_value?.toLowerCase() !== sourceValue.toLowerCase()),
      { source_value: sourceValue, db_value: targetDbValue }
    ]
    setKeyCorrections(updatedCorrections)

    const srcColIdx = fileColumns.indexOf(rowKeySource)
    const targetDbRowIdx = dbRecords.findIndex(r => String(r[rowKeyDb] || '').trim().toLowerCase() === targetDbValue.toLowerCase())

    let newMatchedCount = 0
    if (targetDbRowIdx >= 0) {
      const newMatchedRows = []
      fileRows.forEach((row, si) => {
        const val = Array.isArray(row) ? row[srcColIdx] : row[rowKeySource]
        const cleanVal = val !== null && val !== undefined ? String(val).trim().toLowerCase() : ''
        if (cleanVal === sourceValue.toLowerCase()) {
          newMatchedRows.push({
            sourceIdx: si,
            dbIdx: targetDbRowIdx,
            pairIdx: rowMappings.length + newMatchedRows.length,
            matchScore: 100,
            matchType: 'key_correction'
          })
        }
      })

      newMatchedCount = newMatchedRows.length
      setRowMappings(prev => [
        ...prev.filter(p => !newMatchedRows.some(nm => nm.sourceIdx === p.sourceIdx)),
        ...newMatchedRows
      ])
      setShowMappedTable(true)
    }

    if (savedMapping || selectedTemplateId) {
      try {
        const tplId = savedMapping?.id || selectedTemplateId
        const payload = {
          key_corrections: updatedCorrections,
          explicit_row_mappings: rowMappings.map((r, i) => ({
            source_index: r.sourceIdx,
            db_index: r.dbIdx,
            pair_index: r.pairIdx ?? i
          }))
        }
        const res = await api.updateDocumentMapping(tplId, payload)
        if (res.success) {
          setSavedMapping(res.mapping)
          setMappingStatus(`✓ Key correction "${sourceValue}" → "${targetDbValue}" saved to template (v${res.mapping.version})!`)
        }
      } catch (e) {
        setMappingStatus(`✓ Correction applied (${newMatchedCount} row(s)). Click "Save as Template" to persist.`)
      }
    } else {
      setMappingStatus(`✓ Correction "${sourceValue}" → "${targetDbValue}" applied (${newMatchedCount} row(s)). Click "Save as Template" to persist.`)
    }

    setSelectedCorrections(prev => {
      const copy = { ...prev }
      delete copy[sourceValue]
      return copy
    })
  }

  const handleSelectTemplate = (templateId) => {
    setSelectedTemplateId(templateId)
    const templateObj = allTemplates.find(t => t.id === templateId)
    if (templateObj) {
      applyTemplate(templateObj)
    }
  }

  const handleDeleteTemplate = async (templateId) => {
    if (!templateId) return
    const templateObj = allTemplates.find(t => t.id === templateId)
    const name = templateObj ? templateObj.mapping_name : 'this template'
    if (!window.confirm(`Are you sure you want to deactivate reusable template "${name}"?`)) return
    try {
      const res = await api.deactivateDocumentMapping(templateId)
      if (res.success) {
        setMappingStatus(`✓ Template "${name}" deactivated.`)
        if (savedMapping?.id === templateId) {
          setSavedMapping(null)
          setMappingLocked(false)
        }
        setSelectedTemplateId('')
        fetchTemplates()
      }
    } catch (e) {
      setMappingStatus(`⚠ Failed to deactivate template: ${e.message}`)
    }
  }

  const handleOpenSaveTemplateDialog = () => {
    const defaultName = stockistCode 
      ? `${stockistCode} Template` 
      : (scannedData?.store_name ? `${scannedData.store_name} Template` : `${fileName} Mapping Template`)
    setTemplateNameInput(savedMapping?.mapping_name || defaultName)
    setSaveTemplateDialogOpen(true)
  }

  const handleSaveTemplateConfirm = async () => {
    if (!templateNameInput.trim()) {
      setMappingStatus('⚠ Please provide a template name')
      return
    }
    const errors = []
    if (!rowKeySource) errors.push('Select a source row key')
    if (!rowKeyDb) errors.push('Select a database row key')
    if (colMappings.length === 0) errors.push('Map at least one column pair')
    if (errors.length) { setMappingStatus('⚠ ' + errors.join(' | ')); return }

    setSavingTemplate(true)
    try {
      const payload = {
        mapping_name: templateNameInput.trim(),
        mapping_key: mappingKeyDisplay,
        division: division,
        stockist_code: stockistCode,
        document_type: 'sales',
        file_extension: fileExt,
        file_name: fileName,
        document_pattern: stockistCode || fileName,
        row_matching: {
          source_key: rowKeySource,
          database_key: rowKeyDb,
        },
        key_corrections: keyCorrections,
        columns: colMappings.map((m, i) => ({
          source_column_id: m.sourceCol,
          source_column_name: m.sourceCol,
          database_column: m.dbCol,
          pair_index: i
        })),
        explicit_row_mappings: rowMappings.map((r, i) => ({
          source_index: r.sourceIdx,
          db_index: r.dbIdx,
          pair_index: r.pairIdx ?? i
        }))
      }
      const res = await api.saveDocumentMapping(payload)
      if (res.success) {
        setSavedMapping(res.mapping)
        setSelectedTemplateId(res.mapping.id)
        setMappingDirty(false)
        setMappingLocked(true)
        setFingerprintMatch(true)
        setFingerprintVerified(Boolean(res.mapping.fingerprint))
        setSavedFingerprint(res.mapping.fingerprint)
        setSaveTemplateDialogOpen(false)
        setMappingStatus(`✓ Reusable Template "${res.mapping.mapping_name}" saved with header fingerprint (v${res.mapping.version})!`)
        fetchTemplates()
      } else {
        setMappingStatus('⚠ Save failed')
      }
    } catch (e) {
      const detail = e.response?.data?.detail
      if (detail?.validation_errors) {
        setMappingStatus('⚠ ' + detail.validation_errors.join(' | '))
      } else {
        setMappingStatus(`⚠ Save error: ${e.message}`)
      }
    } finally {
      setSavingTemplate(false)
    }
  }

  // ── Handlers ──────────────────────────────────────────────────────────
  const handleScan = async () => {
    if (!result?.file_name) return
    setScanLoading(true); setScanError(null); setScannedData(null)
    setColMappings([]); setRowKeySource(''); setRowKeyDb(''); setCompareResults(null)
    setRowMappings([]); setShowMappedTable(false); setSavedMapping(null); setSelectedTemplateId('')
    setKeyCorrections([]); setSelectedCorrections({}); setMappingStatus(''); setMappingLocked(false); setMappingDirty(false)
    try {
      const fileUrl = result.url || `/uploads/${result.file_name}`
      const res = await api.scanExternalFile(fileUrl, result.file_name, documentId)
      if (res.success) {
        const parsed = typeof res.result.extracted_text === 'string'
          ? JSON.parse(res.result.extracted_text)
          : res.result.extracted_text
        const resolvedDocId = res.result.document_id || documentId
        const newData = {
          file_name: res.result.file_name,
          document_id: resolvedDocId,
          division: res.result.division,
          stocklist_code: res.result.stocklist_code,
          store_name: res.result.store_name,
          tables: parsed?.tables || [],
        }
        setScannedData(newData)

        // Fetch DB records AFTER scanning so backend extracts the reporting period from the scanned file itself
        const fetchedDb = await fetchDb(res.result.file_name, res.result.division, { documentId: resolvedDocId })

        // Auto-load saved mapping after scanning and DB fetch
        await loadSavedMapping(res.result.file_name, newData, fetchedDb)
      } else {
        setScanError(res.error || 'Failed to scan file')
      }
    } catch (e) {
      setScanError(`Scan error: ${e.message}`)
    } finally {
      setScanLoading(false)
    }
  }

  const fetchDb = async (fname, div, { documentId: docIdOverride = null } = {}) => {
    if (!fname) return null
    setDbLoading(true); setDbError(null)
    try {
      const data = await api.queryDatabaseByFilename(fname, div, {
        documentId: docIdOverride || documentId || null,
      })
      setDbData(data)
      if (data && data.record_count === 0 && data.message) {
        setDbError(data.message)
      }
      return data
    } catch (e) {
      setDbError(e.response?.data?.message || e.response?.data?.detail || 'Failed to fetch database records.')
      return null
    } finally {
      setDbLoading(false)
    }
  }

  const loadSavedMapping = async (fname, scannedDataOverride = null, dbDataOverride = null) => {
    try {
      await fetchTemplates()
      const divToUse = scannedDataOverride?.division || division
      const stkToUse = scannedDataOverride?.stocklist_code || stockistCode
      const extToUse = fname && fname.includes('.') ? fname.split('.').pop().toLowerCase() : fileExt
      const dataToUse = scannedDataOverride || scannedData
      const colsToUse = dataToUse?.tables?.[0]?.columns || fileColumns
      const dbDataToUse = dbDataOverride || dbData
      const dbRecordsToUse = dbDataToUse?.records || dbRecords

      const params = {
        division: divToUse,
        stockist_code: stkToUse,
        document_type: 'sales',
        file_extension: extToUse,
      }
      if (colsToUse && colsToUse.length > 0) {
        params.columns = colsToUse.join(',')
      }

      const res = await api.getMappingByFile(fname, params)
      if (res.success && res.mapping) {
        const m = res.mapping
        const fpMatch = res.fingerprint_match !== false
        setFingerprintMatch(fpMatch)
        setFingerprintVerified(Boolean(res.saved_fingerprint))
        setSavedFingerprint(res.saved_fingerprint)

        setSavedMapping(m)
        setSelectedTemplateId(m.id)

        if (fpMatch) {
          const rkSrc = m.row_key_source || ''
          const rkDbCol = m.row_key_database || ''
          setRowKeySource(rkSrc)
          setRowKeyDb(rkDbCol)
          setColMappings((m.columns || []).map(c => ({
            sourceCol: c.source_column_name,
            dbCol: c.database_column,
          })))

          // Auto-match current source rows to database rows using saved row keys instead of reusing old row indexes
          const rowsToUse = dataToUse?.tables?.[0]?.rows || fileRows
          const colsToUseForRows = dataToUse?.tables?.[0]?.columns || fileColumns
          const autoRows = autoMatchRows(rowsToUse, colsToUseForRows, dbRecordsToUse, rkSrc, rkDbCol)
          setRowMappings(autoRows)
          if (autoRows.length > 0) {
            setShowMappedTable(true)
          }
          setMappingDirty(false)
          setMappingLocked(true)  // Lock after loading
          const fpMsg = res.saved_fingerprint ? ' (Header Fingerprint Verified ✓)' : ''
          setMappingStatus(`✓ Reusable Template loaded for key "${res.mapping_key || m.mapping_key || m.mapping_name}" (v${m.version})${fpMsg}`)

          // Auto trigger compare only if reporting period is resolved and DB records exist for that month
          const activeMonth = dbDataToUse?.parsed_data?.month ?? null
          const activeYear = dbDataToUse?.parsed_data?.year ?? null
          if (m.columns && m.columns.length > 0 && m.row_key_source && m.row_key_database && activeMonth && activeYear && dbRecordsToUse.length > 0) {
            await executeCompare(
              (m.columns || []).map(c => ({ sourceCol: c.source_column_name, dbCol: c.database_column })),
              m.row_key_source,
              m.row_key_database,
              scannedDataOverride,
              { month: activeMonth, year: activeYear }
            )
          }
        } else {
          setRowKeySource('')
          setRowKeyDb('')
          setColMappings([])
          setRowMappings([])
          setMappingLocked(false)
          setMappingStatus(`⚠️ Saved template found for key "${res.mapping_key || m.mapping_key}", but column headers differ from template fingerprint! Mappings were not auto-applied.`)
        }
      } else {
        setMappingStatus('')
        setMappingLocked(false)
        setFingerprintMatch(true)
        setFingerprintVerified(false)
        setSavedFingerprint(null)
      }
    } catch {
      // no mapping found — silent
    }
  }

  // ── Column click logic ────────────────────────────────────────────────
  // Click flow:
  //   1st click on source col  → set pendingSource
  //   then click on DB col     → create pair
  // Also handles row-key selection via double-click on source / click or double-click on DB
  const handleSourceColClick = (col) => {
    if (mappingLocked) return  // read-only — user must click Edit first
    if (pendingSource === col) {
      setPendingSource(null)
      setMappingStatus(`Deselected source column: "${col}"`)
      return
    }
    setPendingSource(col)
    setMappingStatus(`Selected source column: "${col}" — now click a database column to map it, or double-click to set as row key`)
  }

  const handleDbColClick = (col) => {
    if (mappingLocked) return  // read-only
    if (!pendingSource) {
      // If no source column is pending, selecting database column sets the Database Row Key
      setRowKeyDb(col)
      setMappingDirty(true)
      setMappingStatus(`Database row key set: "${col}" — click a source column to map column pairs`)
      return
    }
    // Check duplicate
    const exists = colMappings.find(m => m.sourceCol === pendingSource || m.dbCol === col)
    if (exists) {
      setColMappings(prev => {
        const updated = prev.filter(m => m.sourceCol !== pendingSource && m.dbCol !== col)
        return [...updated, { sourceCol: pendingSource, dbCol: col }]
      })
    } else {
      setColMappings(prev => [...prev, { sourceCol: pendingSource, dbCol: col }])
    }
    setPendingSource(null)
    setMappingDirty(true)
    setMappingStatus(`Mapped "${pendingSource}" → "${col}"`)
  }

  const handleSourceDblClick = (col) => {
    if (mappingLocked) return  // read-only
    setRowKeySource(col)
    setPendingSource(null)  // clear pending selection if triggered during double-click
    setMappingDirty(true)
    setMappingStatus(`Row key set: source="${col}"`)
  }

  const handleDbDblClick = (col) => {
    if (mappingLocked) return  // read-only
    setRowKeyDb(col)
    setMappingDirty(true)
    setMappingStatus(`Row key set: database="${col}"`)
  }

  const removeMapping = (idx) => {
    if (mappingLocked) return  // read-only
    setColMappings(prev => prev.filter((_, i) => i !== idx))
    setMappingDirty(true)
  }

  const handleReset = () => {
    if (savedMapping) {
      setRowKeySource(savedMapping.row_key_source || '')
      setRowKeyDb(savedMapping.row_key_database || '')
      setColMappings((savedMapping.columns || []).map(c => ({ sourceCol: c.source_column_name, dbCol: c.database_column })))
      setMappingLocked(true)   // restore lock after reset to saved state
    } else {
      setRowKeySource(''); setRowKeyDb(''); setColMappings([])
      setMappingLocked(false)
    }
    setPendingSource(null); setMappingDirty(false)
    setMappingStatus('Mapping reset to last saved state.')
  }

  const handleSaveMapping = async () => {
    const errors = []
    if (!rowKeySource) errors.push('Select a source row key (double-click a column in the uploaded table)')
    if (!rowKeyDb) errors.push('Select a database row key (click or double-click a column in the database table)')
    if (colMappings.length === 0) errors.push('Map at least one column pair')
    colMappings.forEach(m => { if (!m.sourceCol || !m.dbCol) errors.push(`Incomplete mapping pair`) })
    if (errors.length) { setMappingStatus('⚠ ' + errors.join(' | ')); return }

    try {
      const payload = {
        mapping_name: `${fileName} Mapping`,
        document_type: 'secondary_sales',
        file_name: fileName,
        row_matching: {
          source_key: rowKeySource || 'Unknown',
          database_key: rowKeyDb || 'Unknown',
        },
        columns: colMappings.map((m, i) => ({
          source_column_id: m.sourceCol,
          source_column_name: m.sourceCol,
          database_column: m.dbCol,
          pair_index: i
        })),
        explicit_row_mappings: rowMappings.map((r, i) => ({
          source_index: r.sourceIdx,
          db_index: r.dbIdx,
          pair_index: r.pairIdx ?? i
        }))
      }
      const res = await api.saveDocumentMapping(payload)
      if (res.success) {
        setSavedMapping(res.mapping)
        setMappingDirty(false)
        setMappingLocked(true)  // Return to locked/view mode after saving
        setMappingStatus(`✓ Mapping saved successfully (v${res.mapping.version})`)
      } else {
        setMappingStatus('⚠ Save failed')
      }
    } catch (e) {
      const detail = e.response?.data?.detail
      if (detail?.validation_errors) {
        setMappingStatus('⚠ ' + detail.validation_errors.join(' | '))
      } else {
        setMappingStatus(`⚠ Save error: ${e.message}`)
      }
    }
  }

  const executeCompare = async (columns, rkSource, rkDb, scannedDataOverride = null, periodOverride = null) => {
    if (columns.length === 0 || !rkSource || !rkDb) {
      const errors = []
      if (!rkSource) errors.push('Select a source row key (double-click a column in the uploaded table)')
      if (!rkDb) errors.push('Select a database row key (click or double-click a column in the database table)')
      if (columns.length === 0) errors.push('Map at least one column pair before comparing')
      setCompareError(errors.join(' | '))
      return
    }
    const effectiveMonth = periodOverride?.month ?? dbData?.parsed_data?.month ?? null
    const effectiveYear = periodOverride?.year ?? dbData?.parsed_data?.year ?? null
    if (!effectiveMonth || !effectiveYear) {
      setCompareError('Reporting month and year could not be identified from the scanned file.')
      return
    }
    const dataToUse = scannedDataOverride || scannedData
    const colPairs = columns.map(c => ({
      extracted_column: c.sourceCol || c.source_column_name,
      db_column: c.dbCol || c.database_column,
    }))
    setCompareLoading(true); setCompareError(null); setCompareResults(null)
    try {
      const res = await api.default.post('/store-column-mapping/compare', {
        filename: fileName,
        document_id: dataToUse?.document_id || documentId || undefined,
        stocklist_code: dataToUse?.stocklist_code || '',
        division: dataToUse?.division || '',
        month: effectiveMonth,
        year: effectiveYear,
        extracted_column: colPairs[0]?.extracted_column || '',
        db_column: colPairs[0]?.db_column || '',
        column_mappings: colPairs,
        extracted_product_column: rkSource,
        database_product_column: rkDb,
        table_index: 0,
        confidence_threshold: 75.0,
      })
      if (res.data.success) setCompareResults(res.data)
      else setCompareError(res.data.detail || 'Compare failed')
    } catch (e) {
      setCompareError(e.response?.data?.detail || 'Compare failed')
    } finally {
      setCompareLoading(false)
    }
  }

  const handleCompare = () => {
    const errors = []
    if (!rowKeySource) errors.push('Select a source row key (double-click a column in the uploaded table)')
    if (!rowKeyDb) errors.push('Select a database row key (click or double-click a column in the database table)')
    if (colMappings.length === 0) errors.push('Map at least one column pair before comparing')
    if (errors.length) {
      setCompareError(errors.join(' | '))
      return
    }
    executeCompare(colMappings, rowKeySource, rowKeyDb)
  }

  const handleSaveToDb = async () => {
    if (rowMappings.length === 0) { setSaveDbStatus('⚠ No row mappings to save'); return }
    setSaveDbLoading(true); setSaveDbStatus('')
    try {
      const records = rowMappings.map((pair) => {
        const srcRow = fileRows[pair.sourceIdx]
        const dbRow = dbRecords[pair.dbIdx]
        if (!srcRow || !dbRow) return null
        // Use the first column mapping's source col as the product/key name
        const keyCol = rowKeySource
        const keyDbCol = rowKeyDb
        const keyIdx = fileColumns.indexOf(keyCol)
        const productName = keyCol
          ? (Array.isArray(srcRow) ? srcRow[keyIdx] : srcRow[keyCol]) ?? '-'
          : `Row ${pair.sourceIdx + 1}`
        // Use the first column mapping pair for values (or just key)
        const firstMap = colMappings[0]
        const extractedValue = firstMap
          ? String((Array.isArray(srcRow) ? srcRow[fileColumns.indexOf(firstMap.sourceCol)] : srcRow[firstMap.sourceCol]) ?? '')
          : ''
        const databaseValue = firstMap ? String(dbRow[firstMap.dbCol] ?? '') : ''
        const match = extractedValue.trim().toLowerCase() === databaseValue.trim().toLowerCase()
        return {
          document_id: documentId || null,
          file_name: fileName,
          division: scannedData?.division || null,
          stocklist_code: scannedData?.stocklist_code || null,
          product_name: String(productName),
          extracted_value: extractedValue,
          database_value: databaseValue,
          status: match ? 'Matched' : 'Mismatched',
        }
      }).filter(Boolean)

      const res = await api.saveReconciledData(fileName, records, documentId)
      if (res.success) {
        const pct = res.match_percentage !== null && res.match_percentage !== undefined
          ? ` — ${res.match_percentage}% matched`
          : ''
        setSaveDbStatus(`✓ ${res.count} record(s) saved to database${pct}`)

        // Persist the new match_percentage into localStorage so the
        // Dashboard immediately reflects it when the user navigates back.
        try {
          const stored = localStorage.getItem('external_sales_files')
          if (stored) {
            const files = JSON.parse(stored)
            const updated = files.map((f) =>
              f.name === fileName
                ? { ...f, match_percentage: res.match_percentage ?? f.match_percentage }
                : f
            )
            localStorage.setItem('external_sales_files', JSON.stringify(updated))
          }
        } catch (_) { /* localStorage unavailable – harmless */ }
      } else {
        setSaveDbStatus('⚠ Save failed')
      }
    } catch (e) {
      setSaveDbStatus(`⚠ Error: ${e.message}`)
    } finally {
      setSaveDbLoading(false)
    }
  }

  // ── Guard ─────────────────────────────────────────────────────────────
  if (!result) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Alert severity="error">No file data. Select a file from the dashboard.</Alert>
        <Button sx={{ mt: 2 }} variant="contained" startIcon={<ArrowBackIcon />} onClick={() => navigate('/')}>Back</Button>
      </Box>
    )
  }

  const divCode = dbData?.parsed_data?.division_code || scannedData?.division_code || ''
  const divName = dbData?.parsed_data?.division_name || scannedData?.division || dbData?.division || ''
  const fileMonthNum = dbData?.parsed_data?.month ?? dbData?.month ?? null
  const fileMonthName = dbData?.parsed_data?.month_name || dbData?.month_name || ''
  const fileYear = dbData?.parsed_data?.year ?? dbData?.year ?? ''
  const fileMonthLabel = [fileMonthName, fileYear].filter(Boolean).join(' ')
  const periodMatchedText = dbData?.parsed_data?.period_matched_text || ''

  const fileStatus = scannedData?.status || result?.status || (savedMapping ? 'Completed' : (scannedData ? 'Auto Mapped' : 'New'))
  const statusColorMap = {
    'New': 'default',
    'Scanning': 'info',
    'Mapping Required': 'warning',
    'Auto Mapped': 'primary',
    'Comparing': 'info',
    'Completed': 'success',
    'Failed': 'error'
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1800, mx: 'auto' }}>

      {/* HEADER */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight="bold">{fileName}</Typography>
          <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip size="small" label={`Status: ${fileStatus}`} color={statusColorMap[fileStatus] || 'default'} sx={{ fontWeight: 'bold' }} />
            {divCode && <Chip size="small" label={`Division Code: ${divCode}`} color="primary" variant="outlined" />}
            {divName && <Chip size="small" label={`Division Name: ${divName}`} color="primary" />}
            {stockistCode && <Chip size="small" label={`Stockist Code: ${stockistCode}`} color="info" />}
            {fileMonthLabel && <Chip size="small" label={`Month: ${fileMonthLabel}`} color="secondary" variant="outlined" />}
            <Chip size="small" label={`DB Records: ${dbRecords.length}`} color={dbRecords.length > 0 ? "success" : "warning"} />
            {scannedData?.store_name && <Chip size="small" label={`Store: ${scannedData.store_name}`} />}
            {documentId && <Chip size="small" label={`Doc ID: ${documentId}`} color="secondary" variant="outlined" />}
          </Box>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="outlined" size="small" startIcon={<ArrowBackIcon />} onClick={() => navigate('/')}>Dashboard</Button>
          <Button variant="contained" size="small" onClick={handleScan} disabled={scanLoading}
            startIcon={scanLoading ? <CircularProgress size={14} /> : <RefreshIcon />}>
            {scanLoading ? 'Scanning…' : 'Re-Scan'}
          </Button>
        </Box>
      </Box>

      {scanError && <Alert severity="error" sx={{ mb: 2 }}>{scanError}</Alert>}

      {/* AUTOMATED MONTHLY WORKFLOW EXECUTION SUMMARY BANNER */}
      {savedMapping && fingerprintMatch && (
        <Paper elevation={3} sx={{ p: 2.5, mb: 2.5, borderRadius: 2, bgcolor: '#f0fdf4', border: '1.5px solid #86efac' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, flexWrap: 'wrap', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <CheckIcon color="success" sx={{ fontSize: 28 }} />
              <Box>
                <Typography variant="h6" fontWeight="bold" color="success.dark">
                  ⚡ Automatic Workflow Execution Summary
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  File automatically processed &amp; reconciled using saved template <b>"{savedMapping.mapping_name}" (v{savedMapping.version})</b>. No manual mapping required.
                </Typography>
              </Box>
            </Box>
            {compareResults?.summary && (
              <Chip
                size="medium"
                color="success"
                sx={{ fontWeight: 'bold', fontSize: 14 }}
                label={`Match Score: ${compareResults.summary.matching_percentage.toFixed(1)}%`}
              />
            )}
          </Box>
          <Divider sx={{ my: 1.5 }} />
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Template Version Used</Typography>
              <Typography variant="body1" fontWeight="bold" color="primary.main">
                v{savedMapping.version} ({savedMapping.mapping_name})
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Columns Auto-Mapped</Typography>
              <Typography variant="body1" fontWeight="bold">
                {colMappings.length} pair(s) {colMappings.length > 0 ? `(${colMappings.map(c => `${c.sourceCol}→${c.dbCol}`).join(', ')})` : ''}
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Rows Matched in DB</Typography>
              <Typography variant="body1" fontWeight="bold" color="success.main">
                {compareResults?.summary ? compareResults.summary.matched : rowMappings.length} row(s) matched
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Rows Not Found / Unmatched</Typography>
              <Typography variant="body1" fontWeight="bold" color={unmatchedSourceRows.length > 0 ? "warning.main" : "text.secondary"}>
                {compareResults?.summary ? compareResults.summary.product_not_found + compareResults.summary.not_found_in_extracted : unmatchedSourceRows.length} row(s)
              </Typography>
            </Grid>
          </Grid>
        </Paper>
      )}

      {/* REUSABLE TEMPLATE MANAGER */}
      {(fileColumns.length > 0 || dbColumns.length > 0) && (
        <Paper elevation={2} sx={{ p: 2, mb: 2, borderRadius: 2, borderLeft: '5px solid #1976d2', bgcolor: '#f8fafd' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <TemplateIcon color="primary" sx={{ fontSize: 28 }} />
              <Box>
                <Typography variant="subtitle1" fontWeight="bold" color="primary.dark">
                  Reusable Mapping Templates
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Save column &amp; row-key mappings to the database to automatically reuse for future monthly files from this store/stockist.
                </Typography>
              </Box>
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <FormControl size="small" sx={{ minWidth: 260 }}>
                <InputLabel id="template-select-label">Select Saved Template</InputLabel>
                <Select
                  labelId="template-select-label"
                  value={selectedTemplateId}
                  label="Select Saved Template"
                  onChange={(e) => handleSelectTemplate(e.target.value)}
                >
                  <MenuItem value="">
                    <em>-- Select a saved template --</em>
                  </MenuItem>
                  {allTemplates.map((tpl) => (
                    <MenuItem key={tpl.id} value={tpl.id}>
                      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                        <Typography variant="body2" fontWeight="bold">
                          {tpl.mapping_name} {tpl.id === savedMapping?.id ? ' (Active)' : ''}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Pattern: {tpl.document_pattern || 'All'} | v{tpl.version} | {tpl.columns?.length || 0} cols
                        </Typography>
                      </Box>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              {selectedTemplateId && (
                <Tooltip title="Deactivate selected template">
                  <IconButton size="small" color="error" onClick={() => handleDeleteTemplate(selectedTemplateId)}>
                    <DeleteIcon />
                  </IconButton>
                </Tooltip>
              )}

              <Button
                size="small"
                variant="contained"
                color="primary"
                startIcon={<AddTemplateIcon />}
                onClick={handleOpenSaveTemplateDialog}
                disabled={colMappings.length === 0 || !rowKeySource || !rowKeyDb}
              >
                Save as Template
              </Button>

              {savedMapping && mappingLocked && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<LockOpenIcon />}
                  onClick={() => {
                    setMappingLocked(false)
                    setMappingStatus('Mapping unlocked for editing.')
                  }}
                >
                  Edit Mapping
                </Button>
              )}
            </Box>
          </Box>

          {savedMapping && (
            <Box sx={{ mt: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Chip
                  size="small"
                  color={fingerprintMatch ? "success" : "warning"}
                  icon={fingerprintMatch ? <CheckIcon /> : <WarningIcon />}
                  label={`${fingerprintMatch ? '✓ Active Template' : '⚠️ Template Found'}: "${savedMapping.mapping_name}" (v${savedMapping.version})`}
                />
                <Chip
                  size="small"
                  variant="outlined"
                  color="primary"
                  label={`🔑 Key: ${savedMapping.mapping_key || mappingKeyDisplay}`}
                />
                {fingerprintVerified && fingerprintMatch && (
                  <Chip
                    size="small"
                    color="info"
                    variant="outlined"
                    icon={<CheckIcon />}
                    label="Header Fingerprint Verified ✓"
                  />
                )}
                {!fingerprintMatch && (
                  <Chip
                    size="small"
                    color="warning"
                    label="Header Fingerprint Mismatch ⚠️"
                  />
                )}
                <Typography variant="caption" color="text.secondary">
                  Future files matching <b>{savedMapping.mapping_key || mappingKeyDisplay}</b> (Division: {division || 'All'}, Stockist: {stockistCode || 'All'}, Ext: .{fileExt}) will automatically reuse this mapping.
                </Typography>
              </Box>

              {!fingerprintMatch && (
                <Alert
                  severity="warning"
                  sx={{ mt: 1, display: 'flex', alignItems: 'center' }}
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      variant="outlined"
                      onClick={() => applyTemplate(savedMapping)}
                    >
                      Apply Template Anyway
                    </Button>
                  }
                >
                  <Typography variant="body2" fontWeight="bold">
                    Column Header Mismatch Detected!
                  </Typography>
                  The extracted columns in this file differ from the saved template fingerprint. Column mappings were not auto-applied to prevent errors. You can edit mappings manually or apply the saved template anyway.
                </Alert>
              )}
            </Box>
          )}
        </Paper>
      )}

      {/* SAVE TEMPLATE DIALOG */}
      <Dialog open={saveTemplateDialogOpen} onClose={() => setSaveTemplateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 1 }}>
          <TemplateIcon color="primary" /> Save Reusable Mapping Template
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" paragraph>
            Saving this template stores your column mappings and row-matching keys in the database bound to key <b>{mappingKeyDisplay}</b> so all future files with the same structure automatically reuse this exact mapping.
          </Typography>
          <TextField
            fullWidth
            label="Template Name"
            variant="outlined"
            value={templateNameInput}
            onChange={(e) => setTemplateNameInput(e.target.value)}
            sx={{ mb: 2, mt: 1 }}
            helperText={`Reusable Key: ${mappingKeyDisplay}`}
          />
          <Paper variant="outlined" sx={{ p: 2, bgcolor: 'grey.50' }}>
            <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
              Template Configuration Summary:
            </Typography>
            <Typography variant="body2">• <b>Source Row Key:</b> {rowKeySource || 'None'}</Typography>
            <Typography variant="body2">• <b>Database Row Key:</b> {rowKeyDb || 'None'}</Typography>
            <Typography variant="body2">• <b>Column Mappings:</b> {colMappings.length} pair(s)</Typography>
            <Typography variant="body2">• <b>Row-to-Row Mappings:</b> {rowMappings.length} pair(s)</Typography>
          </Paper>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setSaveTemplateDialogOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button
            onClick={handleSaveTemplateConfirm}
            variant="contained"
            color="primary"
            startIcon={savingTemplate ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
            disabled={savingTemplate}
          >
            Save Template to Database
          </Button>
        </DialogActions>
      </Dialog>

      {/* MAPPING LEGEND + CONTROLS */}
      {(fileColumns.length > 0 || dbColumns.length > 0) && (
        <Paper elevation={1} sx={{ p: 2, mb: 2, borderRadius: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" fontWeight="bold">Column Mapping</Typography>

            {/* Row-key badges */}
            {rowKeySource && (
              <Chip size="small" icon={<KeyIcon />} label={`Source key: ${rowKeySource}`}
                sx={{ bgcolor: ROW_KEY_STYLE.bg, borderBottom: `2px solid ${ROW_KEY_STYLE.border}` }}
                onDelete={() => { setRowKeySource(''); setMappingDirty(true) }} />
            )}
            {rowKeyDb && (
              <Chip size="small" icon={<KeyIcon />} label={`DB key: ${rowKeyDb}`}
                sx={{ bgcolor: ROW_KEY_STYLE.bg, borderBottom: `2px solid ${ROW_KEY_STYLE.border}` }}
                onDelete={() => { setRowKeyDb(''); setMappingDirty(true) }} />
            )}

            {/* Active mapping pairs */}
            {colMappings.map((m, i) => {
              const p = PALETTE[i % PALETTE.length]
              return (
                <Chip key={i} size="small"
                  label={`${m.sourceCol} → ${m.dbCol}`}
                  sx={{ bgcolor: p.bg, borderBottom: `2px solid ${p.border}` }}
                  onDelete={() => removeMapping(i)} />
              )
            })}

            <Box sx={{ ml: 'auto', display: 'flex', gap: 1 }}>
              {mappingDirty && <Chip size="small" color="warning" label="Unsaved changes" />}
              <Button size="small" variant="outlined" startIcon={<ResetIcon />} onClick={handleReset}>Reset</Button>
              <Button size="small" variant="contained" startIcon={<SaveIcon />} onClick={handleOpenSaveTemplateDialog}>Save as Template</Button>
              <Button size="small" variant="contained" color="secondary"
                startIcon={compareLoading ? <CircularProgress size={14} /> : <CompareIcon />}
                disabled={compareLoading || colMappings.length === 0}
                onClick={handleCompare}>
                Compare
              </Button>
            </Box>
          </Box>

          {/* Instructions */}
          <Box sx={{ mt: 1.5, p: 1.5, bgcolor: 'grey.50', borderRadius: 1 }}>
            <Typography variant="caption" color="text.secondary">
              <b>How to map:</b>&nbsp;
              <b>Single-click</b> a source column → then <b>single-click</b> a database column to pair them.&nbsp;
              <b>Double-click</b> a column to set it as the <b>row matching key 🔑</b> (identifies each record).&nbsp;
              Click a paired chip's ✕ to remove it.
            </Typography>
          </Box>

          {/* Pending source indicator */}
          {pendingSource && (
            <Alert severity="info" sx={{ mt: 1 }} onClose={() => setPendingSource(null)}>
              Source column <b>"{pendingSource}"</b> selected — now click a <b>database column</b> to complete the mapping
            </Alert>
          )}

          {/* Status */}
          {mappingStatus && (
            <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: mappingStatus.startsWith('⚠') ? 'error.main' : 'success.main' }}>
              {mappingStatus}
            </Typography>
          )}
        </Paper>
      )}

      {/* ROW MAPPING TOOLBAR */}
      {(fileColumns.length > 0 && dbColumns.length > 0) && (
        <Paper elevation={1} sx={{ p: 2, mb: 2, borderRadius: 2, bgcolor: rowMappingMode ? '#fff8e1' : 'background.paper' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" fontWeight="bold">Row Mapping</Typography>
            <Button
              size="small"
              variant={rowMappingMode ? 'contained' : 'outlined'}
              color="warning"
              onClick={() => { setRowMappingMode(m => !m); setPendingRowIndex(null) }}
            >
              {rowMappingMode ? '✓ Row Mapping ON' : 'Enable Row Mapping'}
            </Button>
            {rowMappings.map((pair, i) => (
              <Chip key={i} size="small"
                label={`Row ${pair.sourceIdx + 1} → DB Row ${pair.dbIdx + 1}${pair.matchScore != null ? ` (${Math.round(pair.matchScore)}% score)` : ''}`}
                sx={{ bgcolor: PALETTE[pair.pairIdx % PALETTE.length].bg, borderBottom: `2px solid ${PALETTE[pair.pairIdx % PALETTE.length].border}` }}
                onDelete={() => setRowMappings(prev => prev.filter((_, pi) => pi !== i))}
              />
            ))}
            {rowMappings.length > 0 && (
              <>
                <Button size="small" variant="outlined" color="error"
                  onClick={() => { setRowMappings([]); setShowMappedTable(false) }}>Clear Rows</Button>
                <Button size="small" variant="contained" color="success"
                  onClick={() => setShowMappedTable(true)}>Show Mapped Table</Button>
              </>
            )}
            {pendingRowIndex !== null && (
              <Alert severity="info" sx={{ py: 0 }}
                onClose={() => setPendingRowIndex(null)}>
                Source row <b>{pendingRowIndex + 1}</b> selected — click a DB row to pair
              </Alert>
            )}
          </Box>
          {rowMappingMode && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Click the row number ("#" column) in the source table, then click a row number in the DB table to pair them.
            </Typography>
          )}
        </Paper>
      )}

      {/* UNMATCHED SOURCE ROWS CORRECTION SECTION */}
      {unmatchedSourceRows.length > 0 && (
        <Paper elevation={2} sx={{ p: 2, mb: 2, borderRadius: 2, borderLeft: '5px solid #ed6c02', bgcolor: '#fffde7' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <WarningIcon color="warning" />
              <Typography variant="h6" fontWeight="bold" color="warning.dark">
                Unmatched Source Rows ({unmatchedSourceRows.length})
              </Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">
              Select the matching database row for unmatched products. Corrections are saved to the template for future files.
            </Typography>
          </Box>

          <TableContainer sx={{ maxHeight: 300, border: '1px solid', borderColor: 'warning.light', borderRadius: 1, bgcolor: 'background.paper' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold' }}>Row #</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Unmatched Source Value ({rowKeySource || 'Source Key'})</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Select Database Match ({rowKeyDb || 'DB Key'})</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 'bold' }}>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {unmatchedSourceRows.map((item) => (
                  <TableRow key={item.sourceValue} hover>
                    <TableCell sx={{ fontWeight: 'bold', width: 70 }}>#{item.sourceIdx + 1}</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', color: 'error.main' }}>{item.sourceValue}</TableCell>
                    <TableCell>
                      <FormControl size="small" fullWidth sx={{ minWidth: 220 }}>
                        <InputLabel id={`select-db-label-${item.sourceIdx}`}>Map to DB Product</InputLabel>
                        <Select
                          labelId={`select-db-label-${item.sourceIdx}`}
                          value={selectedCorrections[item.sourceValue] || ''}
                          label="Map to DB Product"
                          onChange={(e) => setSelectedCorrections(prev => ({ ...prev, [item.sourceValue]: e.target.value }))}
                        >
                          <MenuItem value=""><em>-- Select matching DB product --</em></MenuItem>
                          {dbProductOptions.map(dbOpt => (
                            <MenuItem key={dbOpt} value={dbOpt}>{dbOpt}</MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell align="center" sx={{ width: 160 }}>
                      <Button
                        size="small"
                        variant="contained"
                        color="warning"
                        disabled={!selectedCorrections[item.sourceValue]}
                        startIcon={<CheckIcon />}
                        onClick={() => handleApplyCorrection(item.sourceValue, selectedCorrections[item.sourceValue])}
                      >
                        Apply Correction
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* TWO TABLES */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>

        {/* Uploaded file table */}
        <Box>
          <ClickableTable
            title="📄 Uploaded File Data"
            color="primary"
            columns={fileColumns}
            rows={fileRows}
            isLoading={scanLoading}
            emptyMsg="No tables extracted from this file."
            onColClick={handleSourceColClick}
            onColDblClick={handleSourceDblClick}
            colMappings={colMappings}
            rowKeyCol={rowKeySource}
            side="source"
            rowMappingMode={rowMappingMode}
            pendingRowIndex={pendingRowIndex}
            mappedRowIndices={rowMappings}
            onRowClick={(ri) => {
              if (!rowMappingMode) return
              setPendingRowIndex(ri)
            }}
          />
          {fileColumns.length > 0 && (
            <Box sx={{ display: 'flex', gap: 1, mt: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Source Row Key:</Typography>
              {fileColumns.map(col => {
                const isSelected = rowKeySource === col
                return (
                  <Chip
                    key={col}
                    size="small"
                    color={isSelected ? 'warning' : 'default'}
                    variant={isSelected ? 'filled' : 'outlined'}
                    icon={isSelected ? <KeyIcon sx={{ fontSize: 13 }} /> : undefined}
                    label={col}
                    onClick={() => handleSourceDblClick(col)}
                    onDoubleClick={() => handleSourceDblClick(col)}
                    sx={{ cursor: 'pointer', fontSize: 11, fontWeight: isSelected ? 'bold' : 'normal' }}
                  />
                )
              })}
            </Box>
          )}
        </Box>

        {/* Database table */}
        <Box>
          {divName && stockistCode && (
            <Alert
              severity={(!dbLoading && dbRecords.length === 0) ? 'warning' : 'info'}
              sx={{ mb: 1.5 }}
            >
              <b>Database Filter:</b> Division: <b>{divName}</b> &nbsp;|&nbsp; Stockist Code: <b>{stockistCode}</b>
              {fileMonthLabel ? (
                <> &nbsp;|&nbsp; Reporting Period: <b>{fileMonthLabel}</b>{fileMonthNum ? ` (Month=${fileMonthNum}, Year=${fileYear})` : ''}</>
              ) : (
                <> &nbsp;|&nbsp; Reporting Period: <b>Not Detected</b></>
              )}
              &nbsp;|&nbsp; Records Found: <b>{dbRecords.length}</b>
              {periodMatchedText && (
                <Typography variant="caption" display="block" sx={{ mt: 0.3, opacity: 0.85 }}>
                  Detected from file: "{periodMatchedText}"
                </Typography>
              )}
            </Alert>
          )}
          <ClickableTable
            title={`🗄 Database Records (${dbRecords.length})`}
            color="secondary"
            columns={dbColumns}
            rows={dbRecords}
            isLoading={dbLoading}
            emptyMsg={
              dbError ||
              dbData?.message ||
              (fileMonthLabel
                ? `No database records found for ${fileMonthLabel} (Division: ${divName}, Stockist Code: ${stockistCode}).`
                : 'Reporting month and year could not be identified from the scanned file.')
            }
            emptySeverity={(!dbLoading && dbRecords.length === 0) ? 'warning' : 'info'}
            onColClick={handleDbColClick}
            onColDblClick={handleDbDblClick}
            colMappings={colMappings}
            rowKeyCol={rowKeyDb}
            side="db"
            rowMappingMode={rowMappingMode}
            pendingRowIndex={null}
            mappedRowIndices={rowMappings}
            onRowClick={(ri) => {
              if (!rowMappingMode || pendingRowIndex === null) return
              const alreadySrc = rowMappings.find(p => p.sourceIdx === pendingRowIndex)
              const alreadyDb = rowMappings.find(p => p.dbIdx === ri)
              if (alreadySrc || alreadyDb) {
                setRowMappings(prev => [
                  ...prev.filter(p => p.sourceIdx !== pendingRowIndex && p.dbIdx !== ri),
                  { sourceIdx: pendingRowIndex, dbIdx: ri, pairIdx: prev.length }
                ])
              } else {
                setRowMappings(prev => [...prev, { sourceIdx: pendingRowIndex, dbIdx: ri, pairIdx: prev.length }])
              }
              setPendingRowIndex(null)
            }}
          />
          {dbColumns.length > 0 && (
            <Box sx={{ display: 'flex', gap: 1, mt: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Database Row Key:</Typography>
              {dbColumns.map(col => {
                const isSelected = rowKeyDb === col
                return (
                  <Chip
                    key={col}
                    size="small"
                    color={isSelected ? 'warning' : 'default'}
                    variant={isSelected ? 'filled' : 'outlined'}
                    icon={isSelected ? <KeyIcon sx={{ fontSize: 13 }} /> : undefined}
                    label={col}
                    onClick={() => handleDbDblClick(col)}
                    onDoubleClick={() => handleDbDblClick(col)}
                    sx={{ cursor: 'pointer', fontSize: 11, fontWeight: isSelected ? 'bold' : 'normal' }}
                  />
                )
              })}
            </Box>
          )}
          {dbColumns.length > 0 && (
            <Box sx={{ mt: 1 }}>
              <Tooltip title="Refresh DB records">
                <IconButton
                  size="small"
                  onClick={() => fetchDb(fileName, scannedData?.division, {
                    documentId,
                  })}
                >
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          )}
        </Box>
      </Box>

      {/* MAPPED RESULT TABLE */}
      {showMappedTable && rowMappings.length > 0 && (
        <Paper elevation={2} sx={{ p: 2, mt: 3, borderRadius: 2, border: '2px solid', borderColor: 'success.main' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <Typography variant="h6" fontWeight="bold" color="success.dark">📊 Mapped Data Table</Typography>
            <Chip size="small" label={`${rowMappings.length} row pairs`} color="success" />
            {colMappings.length > 0 && <Chip size="small" label={`${colMappings.length} col pairs`} color="primary" />}
            <Box sx={{ ml: 'auto', display: 'flex', gap: 1, alignItems: 'center' }}>
              {saveDbStatus && (
                <Typography variant="caption" sx={{ color: saveDbStatus.startsWith('⚠') ? 'error.main' : 'success.main' }}>
                  {saveDbStatus}
                </Typography>
              )}
              <Button
                size="small"
                variant="contained"
                color="success"
                startIcon={saveDbLoading ? <CircularProgress size={14} /> : <StorageIcon />}
                disabled={saveDbLoading || rowMappings.length === 0}
                onClick={handleSaveToDb}
              >
                Save to DB
              </Button>
              <Button size="small" variant="outlined" onClick={() => setShowMappedTable(false)}>Close</Button>
            </Box>
          </Box>

          <TableContainer sx={{ maxHeight: 500, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ bgcolor: 'grey.200', fontWeight: 'bold', minWidth: 80 }}>Row Pair</TableCell>
                  {colMappings.length > 0 ? (
                    colMappings.map((cm, ci) => {
                      const p = PALETTE[ci % PALETTE.length]
                      return [
                        <TableCell key={`src-${ci}`} sx={{ bgcolor: p.bg, borderBottom: `3px solid ${p.border}`, fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          📄 {cm.sourceCol}
                        </TableCell>,
                        <TableCell key={`db-${ci}`} sx={{ bgcolor: p.bg, borderBottom: `3px solid ${p.border}`, fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          🗄 {cm.dbCol}
                        </TableCell>,
                        <TableCell key={`match-${ci}`} sx={{ bgcolor: 'grey.100', fontWeight: 'bold', width: 90 }}>Match?</TableCell>,
                      ]
                    })
                  ) : [
                    ...fileColumns.map(col => (
                      <TableCell key={`src-${col}`} sx={{ bgcolor: '#e3f2fd', fontWeight: 'bold' }}>📄 {col}</TableCell>
                    )),
                    ...dbColumns.map(col => (
                      <TableCell key={`db-${col}`} sx={{ bgcolor: '#e8f5e9', fontWeight: 'bold' }}>🗄 {col}</TableCell>
                    )),
                  ]}
                </TableRow>
              </TableHead>
              <TableBody>
                {rowMappings.map((pair, pi) => {
                  const srcRow = fileRows[pair.sourceIdx]
                  const dbRow = dbRecords[pair.dbIdx]
                  const p = PALETTE[pi % PALETTE.length]
                  if (!srcRow || !dbRow) return null
                  return (
                    <TableRow key={pi} sx={{ bgcolor: p.cellBg }}>
                      <TableCell sx={{ fontWeight: 'bold', color: 'text.secondary', fontSize: 12 }}>
                        #{pi + 1}<br />
                        <span style={{ fontSize: 10 }}>Src {pair.sourceIdx + 1} ↔ DB {pair.dbIdx + 1}</span>
                        {pair.matchScore != null && (
                          <Chip size="small" color={pair.matchScore >= 95 ? "success" : "warning"} variant="outlined" label={`${Math.round(pair.matchScore)}%`} sx={{ height: 16, fontSize: 9, ml: 0.5 }} />
                        )}
                      </TableCell>
                      {colMappings.length > 0 ? (
                        colMappings.map((cm, ci) => {
                          const srcIdx = fileColumns.indexOf(cm.sourceCol)
                          const srcVal = Array.isArray(srcRow) ? srcRow[srcIdx] : srcRow[cm.sourceCol]
                          const dbVal = dbRow[cm.dbCol]
                          const srcStr = srcVal === null || srcVal === undefined ? '-' : String(srcVal)
                          const dbStr = dbVal === null || dbVal === undefined ? '-' : String(dbVal)
                          const match = srcStr.trim().toLowerCase() === dbStr.trim().toLowerCase()
                          return [
                            <TableCell key={`sv-${ci}`} sx={{ fontWeight: match ? 400 : 700 }}>{srcStr}</TableCell>,
                            <TableCell key={`dv-${ci}`} sx={{ fontWeight: match ? 400 : 700 }}>{dbStr}</TableCell>,
                            <TableCell key={`mk-${ci}`}>
                              <Chip size="small"
                                icon={match ? <CheckIcon /> : <WarningIcon />}
                                label={match ? 'Match' : 'Diff'}
                                color={match ? 'success' : 'warning'}
                              />
                            </TableCell>,
                          ]
                        })
                      ) : [
                        ...fileColumns.map((col, ci) => {
                          const val = Array.isArray(srcRow) ? srcRow[ci] : srcRow[col]
                          return <TableCell key={`sv-${col}`}>{val === null || val === undefined ? '-' : String(val)}</TableCell>
                        }),
                        ...dbColumns.map(col => {
                          const val = dbRow[col]
                          return <TableCell key={`dv-${col}`}>{val === null || val === undefined ? '-' : String(val)}</TableCell>
                        }),
                      ]}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* COMPARE RESULTS */}
      {compareError && <Alert severity="error" sx={{ mt: 2 }}>{compareError}</Alert>}

      {compareResults && (
        <Paper elevation={1} sx={{ p: 2, mt: 3, borderRadius: 2 }}>
          <Typography variant="h6" fontWeight="bold" gutterBottom>Comparison Results</Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
            <Chip color="success" icon={<CheckIcon />} label={`Matched: ${compareResults.summary.matched}`} />
            <Chip color="warning" icon={<WarningIcon />} label={`Mismatched: ${compareResults.summary.mismatched}`} />
            {compareResults.summary.product_not_found > 0 && (
              <Chip color="error" icon={<CancelIcon />} label={`Not in DB: ${compareResults.summary.product_not_found}`} />
            )}
            <Chip color="primary" label={`Match: ${compareResults.summary.matching_percentage.toFixed(1)}%`} />
          </Box>
          <TableContainer sx={{ maxHeight: 400 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold' }}>Product</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Column Pair</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Extracted Value</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>DB Value</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Match Score</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {compareResults.comparisons.map((row, i) => (
                  <TableRow key={i}>
                    <TableCell>{row.extracted_product_name || row.database_product_name || '-'}</TableCell>
                    <TableCell>{row.extracted_column && row.database_column ? `${row.extracted_column} → ${row.database_column}` : '-'}</TableCell>
                    <TableCell sx={row.status === 'MISMATCHED' ? { color: 'error.main', fontWeight: 'bold' } : {}}>{row.extracted_value ?? '—'}</TableCell>
                    <TableCell sx={row.status === 'MISMATCHED' ? { color: 'error.main', fontWeight: 'bold' } : {}}>{row.database_value ?? '—'}</TableCell>
                    <TableCell>{row.product_match_score != null ? `${Math.round(row.product_match_score)}%` : '-'}</TableCell>
                    <TableCell>
                      <Chip size="small"
                        color={row.status === 'MATCHED' ? 'success' : row.status === 'MISMATCHED' ? 'warning' : 'default'}
                        label={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}
    </Box>
  )
}

export default FileDetail
