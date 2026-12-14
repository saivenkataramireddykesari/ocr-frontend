import React from 'react'
import {
  AppBar,
  Toolbar,
  Typography,
  Box,
  Chip,
} from '@mui/material'
import {
  DocumentScanner as DocumentScannerIcon,
  CloudDone as CloudDoneIcon,
  CloudOff as CloudOffIcon,
} from '@mui/icons-material'

/**
 * Header Component
 * Displays the application header with title and API status
 * 
 * @param {Object} props
 * @param {boolean} props.apiConfigured - Whether Gemini API is configured
 */
const Header = ({ apiConfigured }) => {
  return (
    <AppBar 
      position="static" 
      elevation={0}
      sx={{ 
        borderRadius: 2,
        mb: 3,
        background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
      }}
    >
      <Toolbar sx={{ py: 1 }}>
        <DocumentScannerIcon sx={{ mr: 2, fontSize: 32 }} />
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h5" component="h1" fontWeight="bold">
            AI Document Extractor
          </Typography>
          <Typography variant="body2" sx={{ opacity: 0.9 }}>
            Powered by Google Gemini Vision
          </Typography>
        </Box>
        <Chip
          icon={apiConfigured ? <CloudDoneIcon /> : <CloudOffIcon />}
          label={apiConfigured ? 'API Connected' : 'API Not Configured'}
          color={apiConfigured ? 'success' : 'error'}
          variant="filled"
          sx={{ 
            bgcolor: apiConfigured ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)',
            color: 'white',
            '& .MuiChip-icon': { color: 'white' },
          }}
        />
      </Toolbar>
    </AppBar>
  )
}

export default Header
