import React from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Typography,
  Box,
  Chip,
  Tooltip,
} from '@mui/material'
import { TableChart as TableIcon, VpnKey as KeyIcon } from '@mui/icons-material'
import '../mapping-colors.css'

/**
 * MappedTableDisplay
 * ─────────────────────────────────────────────────────────────────────────────
 * Enhanced version of TableDisplay that renders mapping color indicators
 * on both column headers and data cells.
 *
 * Props
 * ─────
 * table          {Object}  Same shape as TableDisplay: { table_name, columns, rows, row_count, col_count }
 *                          OR normalized shape: { id, sheet_name, columns:[{id,name}], rows:[{cells:{col_1:..}}] }
 * tableIndex     {number}  Used as fallback title
 * isCompact      {boolean}
 *
 * mappingColors  {Object}  Map of COLUMN NAME → CSS class suffix number
 *                          e.g. { 'Product': 1, 'Rate': 2 }
 *                          (the component builds "mapping-color-N" from the number)
 *
 * rowKeyColumn   {string}  Column name that is the row-matching key
 *                          e.g. 'Product'  or  'product_name'
 *
 * isNormalized   {boolean} If true, expects normalized table shape.
 *                          If false (default), expects original TableDisplay shape.
 *
 * NOTE: The original TableDisplay is unchanged. This component is drop-in
 * additive — it renders the same table but with colour hints.
 */
const MAX_ROWS = 50

const MappedTableDisplay = ({
  table,
  tableIndex = 0,
  isCompact = false,
  mappingColors = {},     // { colName → colorNumber 1-12 }
  rowKeyColumn = '',      // column name that is the row-key identifier
  isNormalized = false,   // whether to use normalized-document shape
}) => {
  if (!table) return null

  // ── Normalise the incoming data to a flat { columns, rows } shape ──────────
  let displayColumns = []   // array of { key, label }
  let displayRows = []      // array of arrays of string values

  if (isNormalized) {
    // Normalized shape: columns[{id, name}], rows[{cells: {col_id: value}}]
    displayColumns = (table.columns || []).map(c => ({ key: c.id, label: c.name, originalName: c.original_name }))
    displayRows = (table.rows || []).slice(0, MAX_ROWS).map(row =>
      displayColumns.map(c => {
        const v = row.cells?.[c.key]
        return v === null || v === undefined ? '-' : String(v)
      })
    )
  } else {
    // Original shape: columns['ColName'], rows[['val', ...]]
    displayColumns = (table.columns || []).map(c => ({ key: c, label: c, originalName: c }))
    displayRows = (table.rows || []).slice(0, MAX_ROWS).map(r => r.map(v => (v === null || v === undefined || v === '') ? '-' : String(v)))
  }

  const hasMoreRows = (isNormalized ? table.rows?.length : table.rows?.length) > MAX_ROWS

  // ── Column lookup helpers ──────────────────────────────────────────────────
  // mappingColors keys may be display names or original names; we try both
  const getMappingClass = (colLabel, colOriginal) => {
    const num = mappingColors[colLabel] ?? mappingColors[colOriginal] ?? null
    if (!num) return null
    return `mapping-color-${num}`
  }

  const getMappingCellClass = (colLabel, colOriginal) => {
    const num = mappingColors[colLabel] ?? mappingColors[colOriginal] ?? null
    if (!num) return null
    return `mapping-color-${num}-cell`
  }

  const isRowKey = (colLabel, colOriginal) => {
    return (
      colLabel === rowKeyColumn ||
      colOriginal === rowKeyColumn ||
      (rowKeyColumn && colLabel?.toLowerCase() === rowKeyColumn?.toLowerCase())
    )
  }

  const tableName = isNormalized
    ? (table.sheet_name || table.title || `Table ${tableIndex + 1}`)
    : (table.table_name || `Table ${tableIndex + 1}`)

  const rowCount = isNormalized ? (table.row_count ?? table.rows?.length ?? 0) : (table.row_count ?? table.rows?.length ?? 0)
  const colCount = isNormalized ? (table.col_count ?? displayColumns.length) : (table.col_count ?? displayColumns.length)

  return (
    <Paper variant="outlined" sx={{ mb: 2, overflow: 'hidden' }}>
      <Box sx={{ p: 2, bgcolor: 'grey.50', borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TableIcon color="primary" />
          <Typography variant="subtitle1" fontWeight="medium">{tableName}</Typography>
          <Chip
            size="small"
            label={`${rowCount} rows × ${colCount} cols`}
            variant="outlined"
            sx={{ ml: 'auto' }}
          />
        </Box>
      </Box>

      <TableContainer sx={{ maxHeight: isCompact ? 600 : 400 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {displayColumns.map((col, idx) => {
                const headerClass = getMappingClass(col.label, col.originalName)
                const rowKey = isRowKey(col.label, col.originalName)

                return (
                  <Tooltip
                    key={idx}
                    title={
                      rowKey
                        ? '🔑 Row matching key'
                        : headerClass
                        ? `Mapped (color ${mappingColors[col.label] ?? mappingColors[col.originalName]})`
                        : ''
                    }
                    arrow
                    disableHoverListener={!rowKey && !headerClass}
                  >
                    <TableCell
                      className={rowKey ? 'mapping-row-key' : (headerClass || '')}
                      sx={{
                        fontWeight: 'bold',
                        bgcolor: !rowKey && !headerClass ? 'primary.light' : undefined,
                        color: !rowKey && !headerClass ? 'white' : 'inherit',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        {rowKey && (
                          <KeyIcon sx={{ fontSize: 14, color: '#f57f17' }} />
                        )}
                        {col.label}
                        {col.originalName && col.originalName !== col.label && (
                          <Typography variant="caption" sx={{ opacity: 0.6, ml: 0.5 }}>
                            ({col.originalName})
                          </Typography>
                        )}
                      </Box>
                    </TableCell>
                  </Tooltip>
                )
              })}
            </TableRow>
          </TableHead>

          <TableBody>
            {displayRows.map((row, rowIdx) => (
              <TableRow
                key={rowIdx}
                sx={{ '&:nth-of-type(odd)': { bgcolor: 'action.hover' } }}
              >
                {row.map((cell, cellIdx) => {
                  const col = displayColumns[cellIdx]
                  const cellClass = getMappingCellClass(col?.label, col?.originalName)
                  const rowKey = isRowKey(col?.label, col?.originalName)

                  return (
                    <TableCell
                      key={cellIdx}
                      className={rowKey ? 'mapping-row-key-cell' : (cellClass || '')}
                    >
                      {cell}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {hasMoreRows && (
        <Box sx={{ p: 1, bgcolor: 'grey.50', textAlign: 'center' }}>
          <Typography variant="caption" color="text.secondary">
            … and {(isNormalized ? table.rows?.length : table.rows?.length) - MAX_ROWS} more rows
          </Typography>
        </Box>
      )}
    </Paper>
  )
}

export default MappedTableDisplay
