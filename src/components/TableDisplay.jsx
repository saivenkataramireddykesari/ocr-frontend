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
} from '@mui/material'
import { TableChart as TableIcon } from '@mui/icons-material'

/**
 * TableDisplay Component
 * Renders an extracted table with proper formatting
 * 
 * @param {Object} props
 * @param {Object} props.table - Table data object
 * @param {string} props.table.table_name - Name of the table
 * @param {Array<string>} props.table.columns - Column headers
 * @param {boolean} [props.isCompact] - Render a compact table view
 * @param {boolean} [props.selectableColumn] - Whether columns can be selected
 * @param {string} [props.selectedCol] - Currently selected column
 * @param {Function} [props.onSelectCol] - Callback when a column is selected
 */
const TableDisplay = ({ table, tableIndex, isCompact = false, selectableColumn = false, selectedCol = '', onSelectCol = null }) => {
  const { table_name, columns, rows, row_count, col_count } = table

  // Limit display to first 50 rows for performance
  const displayRows = rows.slice(0, 50)
  const hasMoreRows = rows.length > 50

  return (
    <Paper variant="outlined" sx={{ mb: 2, overflow: 'hidden' }}>
      <Box sx={{ p: 2, bgcolor: 'grey.50', borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TableIcon color="primary" />
          <Typography variant="subtitle1" fontWeight="medium">
            {table_name || `Table ${tableIndex + 1}`}
          </Typography>
          <Chip 
            size="small" 
            label={`${row_count} rows × ${col_count} cols`}
            variant="outlined"
            sx={{ ml: 'auto' }}
          />
        </Box>
      </Box>

      <TableContainer sx={{ maxHeight: isCompact ? 600 : 400 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {columns.map((col, idx) => (
                <TableCell 
                  key={idx}
                  onClick={() => selectableColumn && onSelectCol && onSelectCol(col)}
                  sx={{ 
                    fontWeight: 'bold',
                    bgcolor: selectableColumn && selectedCol === col ? 'secondary.main' : 'primary.light',
                    color: 'white',
                    cursor: selectableColumn ? 'pointer' : 'default',
                    '&:hover': {
                      bgcolor: selectableColumn ? (selectedCol === col ? 'secondary.dark' : 'primary.main') : 'primary.light',
                    }
                  }}
                >
                  {col}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {displayRows.map((row, rowIdx) => (
              <TableRow 
                key={rowIdx}
                sx={{ 
                  '&:nth-of-type(odd)': { bgcolor: 'action.hover' },
                }}
              >
                {row.map((cell, cellIdx) => (
                  <TableCell key={cellIdx}>
                    {cell || '-'}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {hasMoreRows && (
        <Box sx={{ p: 1, bgcolor: 'grey.50', textAlign: 'center' }}>
          <Typography variant="caption" color="text.secondary">
            ... and {rows.length - 50} more rows
          </Typography>
        </Box>
      )}
    </Paper>
  )
}

export default TableDisplay
