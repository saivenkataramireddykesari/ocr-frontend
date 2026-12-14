import React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
} from '@mui/material'
import {
  Description as DescriptionIcon,
  Image as ImageIcon,
  TableChart as TableIcon,
  PictureAsPdf as PdfIcon,
  InsertDriveFile as FileIcon,
  Slideshow as PresentationIcon,
} from '@mui/icons-material'

/**
 * FileCard Component
 * Displays extraction results for a single file as a clickable card
 * Clicking navigates to the detail page
 *
 * @param {Object} props
 * @param {Object} props.result - Extraction result data
 */
const FileCard = ({ result }) => {
  const navigate = useNavigate()

  const {
    file_name,
    document_type,
    company_name,
    date,
    tables,
    metadata,
  } = result

  // Get appropriate icon based on file extension
  const getFileIcon = () => {
    const ext = file_name?.split('.').pop()?.toLowerCase()
    switch (ext) {
      case 'pdf':
        return <PdfIcon fontSize="large" />
      case 'jpg':
      case 'jpeg':
      case 'png':
      case 'bmp':
      case 'webp':
      case 'tif':
      case 'tiff':
        return <ImageIcon fontSize="large" />
      case 'xlsx':
      case 'xls':
      case 'csv':
        return <TableIcon fontSize="large" />
      case 'pptx':
        return <PresentationIcon fontSize="large" />
      default:
        return <FileIcon fontSize="large" />
    }
  }

  // Format extraction time
  const formatTime = (ms) => {
    if (!ms) return 'N/A'
    if (ms < 1000) return `${ms}ms`
    return `${(ms / 1000).toFixed(1)}s`
  }

  // Handle card click - navigate to detail page
  const handleCardClick = () => {
    navigate('/file-detail', { state: { result } })
  }

  return (
    <Card
      elevation={2}
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        cursor: 'pointer',
        transition: 'all 0.2s ease-in-out',
        '&:hover': {
          transform: 'translateY(-4px)',
          boxShadow: 6,
        },
      }}
      onClick={handleCardClick}
    >
      <CardContent sx={{ flexGrow: 1, p: 3 }}>
        {/* Icon and File Name */}
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 2 }}>
          <Box sx={{ color: 'primary.main' }}>
            {getFileIcon()}
          </Box>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography
              variant="h6"
              component="h2"
              gutterBottom
              sx={{
                color: 'primary.main',
                fontWeight: 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
              }}
            >
              {file_name}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {document_type && (
                <Chip size="small" label={document_type} color="primary" variant="outlined" />
              )}
              {company_name && (
                <Chip size="small" label={company_name} color="secondary" variant="outlined" />
              )}
            </Box>
          </Box>
        </Box>

        {/* Date */}
        {date && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            <strong>Date:</strong> {date}
          </Typography>
        )}

        {/* Metadata */}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2 }}>
          {metadata?.extraction_time_ms && (
            <Typography variant="body2" color="text.secondary">
              <strong>Time:</strong> {formatTime(metadata.extraction_time_ms)}
            </Typography>
          )}
          {tables && (
            <Typography variant="body2" color="text.secondary">
              <strong>Tables:</strong> {tables.length}
            </Typography>
          )}
        </Box>
      </CardContent>
    </Card>
  )
}

export default FileCard
