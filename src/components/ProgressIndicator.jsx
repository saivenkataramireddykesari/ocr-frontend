import React from 'react'
import {
  Box,
  LinearProgress,
  Typography,
  Paper,
  Fade,
  Chip,
  Grid,
  Zoom,
  Slide,
  keyframes,
  Tooltip,
} from '@mui/material'
import {
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  HourglassEmpty as HourglassIcon,
  Description as FileIcon,
  CloudUpload as UploadIcon,
  AutoAwesome as ProcessingIcon,
  Timer as TimerIcon,
  Speed as SpeedIcon,
  Schedule as ScheduleIcon,
  Settings as SettingsIcon,
} from '@mui/icons-material'

// Animation keyframes
const pulse = keyframes`
  0% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.1); opacity: 0.8; }
  100% { transform: scale(1); opacity: 1; }
`

const bounce = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-10px); }
`

const slideIn = keyframes`
  from { transform: translateX(-20px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
`

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`

const spin = keyframes`
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
`

// Helper function to format time in seconds to readable format
const formatTime = (seconds) => {
  if (!seconds || seconds < 0) return '0s'
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  if (minutes < 60) {
    return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`
  }
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return `${hours}h ${remainingMinutes}m`
}

/**
 * ProgressIndicator Component
 * Shows processing progress with engaging animations and visual feedback
 *
 * @param {Object} props
 * @param {boolean} props.isProcessing - Whether processing is active
 * @param {boolean} props.processingComplete - Whether processing is complete
 * @param {Object} props.progress - Progress information
 * @param {number} props.progress.totalFiles - Total files to process
 * @param {number} props.progress.processedFiles - Files processed so far
 * @param {number} props.progress.failedFiles - Files that failed
 * @param {string} props.progress.currentFile - Currently processing file
 * @param {number} props.progress.progressPercentage - Progress percentage (0-100)
 * @param {string} props.progress.currentStepDescription - Current processing step description
 * @param {number} props.progress.elapsedTimeSeconds - Elapsed time in seconds
 * @param {number} props.progress.estimatedTimeRemainingSeconds - Estimated remaining time
 * @param {number} props.progress.averageTimePerFileSeconds - Average time per file
 * @param {number} props.clientElapsedTime - Client-side elapsed time for smoother updates
 */
const ProgressIndicator = ({ isProcessing, processingComplete, progress, clientElapsedTime = 0 }) => {
  if (!isProcessing && !processingComplete && progress.progressPercentage === 0) {
    return null
  }

  const {
    totalFiles,
    processedFiles,
    failedFiles,
    currentFile,
    progressPercentage,
    currentStepDescription,
    elapsedTimeSeconds,
    estimatedTimeRemainingSeconds,
    averageTimePerFileSeconds
  } = progress
  const pendingFiles = totalFiles - processedFiles - failedFiles
  const successFiles = processedFiles - failedFiles
  
  // Use client elapsed time for smoother UI updates, fallback to server elapsed time
  const displayElapsedTime = clientElapsedTime > 0 ? clientElapsedTime : (elapsedTimeSeconds || 0)

  // Get status icon and text
  const getStatusDisplay = () => {
    if (processingComplete) {
      return {
        icon: <CheckCircleIcon sx={{ fontSize: 48, color: 'success.main', animation: `${pulse} 2s ease-in-out` }} />,
        title: 'Processing Complete!',
        subtitle: `All ${totalFiles} files have been processed`,
        color: 'success.light',
      }
    }
    if (isProcessing) {
      return {
        icon: <ProcessingIcon sx={{ fontSize: 48, color: 'white', animation: `${bounce} 1.5s ease-in-out infinite` }} />,
        title: 'Processing Documents...',
        subtitle: 'AI is extracting data from your files',
        color: 'primary.light',
      }
    }
    return {
      icon: <HourglassIcon sx={{ fontSize: 48 }} />,
      title: 'Ready to Process',
      subtitle: 'Click Process Folder to start',
      color: 'grey.100',
    }
  }

  const status = getStatusDisplay()

  return (
    <Fade in={true}>
      <Paper
        elevation={3}
        sx={{
          p: 4,
          mb: 3,
          borderRadius: 3,
          bgcolor: status.color,
          color: processingComplete ? 'text.primary' : 'white',
          position: 'relative',
          overflow: 'hidden',
          transition: 'all 0.5s ease-in-out',
        }}
      >
        {/* Animated background shimmer for processing state */}
        {isProcessing && (
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)',
              backgroundSize: '200% 100%',
              animation: `${shimmer} 2s infinite`,
            }}
          />
        )}

        {/* Header with Icon */}
        <Box sx={{ textAlign: 'center', mb: 3, position: 'relative', zIndex: 1 }}>
          <Box sx={{ mb: 2 }}>
            {status.icon}
          </Box>
          <Typography variant="h5" gutterBottom fontWeight="bold">
            {status.title}
          </Typography>
          <Typography variant="body1" sx={{ opacity: 0.9 }}>
            {status.subtitle}
          </Typography>
        </Box>

        {/* File Statistics Grid */}
        <Grid container spacing={2} sx={{ mb: 3, position: 'relative', zIndex: 1 }}>
          <Grid item xs={6} sm={3}>
            <Zoom in={true} style={{ transitionDelay: '100ms' }}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  bgcolor: processingComplete ? 'primary.main' : 'rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: 2,
                }}
              >
                <UploadIcon sx={{ mb: 1 }} />
                <Typography variant="h4" fontWeight="bold">
                  {totalFiles}
                </Typography>
                <Typography variant="caption" sx={{ opacity: 0.9 }}>
                  Total Files
                </Typography>
              </Paper>
            </Zoom>
          </Grid>
          
          <Grid item xs={6} sm={3}>
            <Zoom in={true} style={{ transitionDelay: '200ms' }}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  bgcolor: processingComplete ? 'success.main' : 'rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: 2,
                  animation: processedFiles > 0 ? `${pulse} 2s ease-in-out` : 'none',
                }}
              >
                <CheckCircleIcon sx={{ mb: 1 }} />
                <Typography variant="h4" fontWeight="bold">
                  {successFiles}
                </Typography>
                <Typography variant="caption" sx={{ opacity: 0.9 }}>
                  Processed
                </Typography>
              </Paper>
            </Zoom>
          </Grid>
          
          <Grid item xs={6} sm={3}>
            <Zoom in={true} style={{ transitionDelay: '300ms' }}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  bgcolor: isProcessing ? 'warning.main' : 'rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: 2,
                  animation: isProcessing ? `${bounce} 1s ease-in-out infinite` : 'none',
                }}
              >
                <HourglassIcon sx={{ mb: 1 }} />
                <Typography variant="h4" fontWeight="bold">
                  {pendingFiles}
                </Typography>
                <Typography variant="caption" sx={{ opacity: 0.9 }}>
                  Pending
                </Typography>
              </Paper>
            </Zoom>
          </Grid>
          
          <Grid item xs={6} sm={3}>
            <Zoom in={true} style={{ transitionDelay: '400ms' }}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  bgcolor: failedFiles > 0 ? 'error.main' : 'rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: 2,
                }}
              >
                <ErrorIcon sx={{ mb: 1 }} />
                <Typography variant="h4" fontWeight="bold">
                  {failedFiles}
                </Typography>
                <Typography variant="caption" sx={{ opacity: 0.9 }}>
                  Failed
                </Typography>
              </Paper>
            </Zoom>
          </Grid>
        </Grid>

        {/* Timing Information - Only shown during processing */}
        {isProcessing && (
          <Zoom in={true} style={{ transitionDelay: '500ms' }}>
            <Paper
              sx={{
                p: 2,
                mb: 3,
                bgcolor: 'rgba(255,255,255,0.15)',
                borderRadius: 2,
                position: 'relative',
                zIndex: 1,
              }}
            >
              {/* Current Step */}
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <SettingsIcon sx={{ mr: 1, fontSize: 20, animation: `${spin} 2s linear infinite` }} />
                <Typography variant="body2" fontWeight="medium">
                  Current Step: {currentStepDescription || 'Processing'}
                </Typography>
              </Box>
              
              {/* Timing Grid */}
              <Grid container spacing={2}>
                <Grid item xs={4}>
                  <Tooltip title="Time since processing started">
                    <Box sx={{ textAlign: 'center' }}>
                      <TimerIcon sx={{ fontSize: 20, mb: 0.5, opacity: 0.8 }} />
                      <Typography variant="h6" fontWeight="bold" sx={{ fontSize: '1.1rem' }}>
                        {formatTime(displayElapsedTime)}
                      </Typography>
                      <Typography variant="caption" sx={{ opacity: 0.8 }}>
                        Elapsed
                      </Typography>
                    </Box>
                  </Tooltip>
                </Grid>
                
                <Grid item xs={4}>
                  <Tooltip title="Estimated time to complete all files">
                    <Box sx={{ textAlign: 'center' }}>
                      <ScheduleIcon sx={{ fontSize: 20, mb: 0.5, opacity: 0.8 }} />
                      <Typography variant="h6" fontWeight="bold" sx={{ fontSize: '1.1rem' }}>
                        {formatTime(estimatedTimeRemainingSeconds)}
                      </Typography>
                      <Typography variant="caption" sx={{ opacity: 0.8 }}>
                        Remaining
                      </Typography>
                    </Box>
                  </Tooltip>
                </Grid>
                
                <Grid item xs={4}>
                  <Tooltip title="Average processing time per file">
                    <Box sx={{ textAlign: 'center' }}>
                      <SpeedIcon sx={{ fontSize: 20, mb: 0.5, opacity: 0.8 }} />
                      <Typography variant="h6" fontWeight="bold" sx={{ fontSize: '1.1rem' }}>
                        {averageTimePerFileSeconds > 0 ? `${averageTimePerFileSeconds.toFixed(1)}s` : '...'}
                      </Typography>
                      <Typography variant="caption" sx={{ opacity: 0.8 }}>
                        Per File
                      </Typography>
                    </Box>
                  </Tooltip>
                </Grid>
              </Grid>
            </Paper>
          </Zoom>
        )}

        {/* Progress Bar */}
        <Box sx={{ mb: 2, position: 'relative', zIndex: 1 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1, alignItems: 'center' }}>
            <Typography variant="body2" fontWeight="medium">
              Overall Progress
            </Typography>
            <Chip
              label={`${Math.round(progressPercentage)}%`}
              size="small"
              sx={{
                bgcolor: 'rgba(255,255,255,0.3)',
                color: 'inherit',
                fontWeight: 'bold',
              }}
            />
          </Box>
          
          <Box sx={{ position: 'relative' }}>
            <LinearProgress
              variant="determinate"
              value={progressPercentage}
              sx={{
                height: 12,
                borderRadius: 6,
                bgcolor: 'rgba(255,255,255,0.3)',
                '& .MuiLinearProgress-bar': {
                  bgcolor: 'white',
                  borderRadius: 6,
                  transition: 'transform 0.5s ease-in-out',
                },
              }}
            />
            {/* Animated progress indicator */}
            {isProcessing && (
              <Box
                sx={{
                  position: 'absolute',
                  top: -4,
                  left: `${progressPercentage}%`,
                  transform: 'translateX(-50%)',
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  bgcolor: 'white',
                  boxShadow: 2,
                  animation: `${pulse} 1s ease-in-out infinite`,
                  transition: 'left 0.5s ease-in-out',
                }}
              />
            )}
          </Box>
        </Box>

        {/* Current File Info */}
        {isProcessing && currentFile && (
          <Slide direction="up" in={true}>
            <Box
              sx={{
                mt: 2,
                p: 2,
                bgcolor: 'rgba(255,255,255,0.2)',
                borderRadius: 2,
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                position: 'relative',
                zIndex: 1,
              }}
            >
              <FileIcon sx={{ animation: `${slideIn} 0.5s ease-out` }} />
              <Box sx={{ flexGrow: 1, overflow: 'hidden' }}>
                <Typography variant="caption" sx={{ opacity: 0.8, display: 'block' }}>
                  Currently Processing:
                </Typography>
                <Typography
                  variant="body2"
                  fontWeight="medium"
                  sx={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    animation: `${slideIn} 0.5s ease-out`,
                  }}
                >
                  {currentFile}
                </Typography>
              </Box>
            </Box>
          </Slide>
        )}

        {/* Completion Message */}
        {processingComplete && (
          <Zoom in={true}>
            <Box sx={{ mt: 2, textAlign: 'center' }}>
              <Typography variant="body1" fontWeight="medium" color="success.dark">
                ✨ All files processed successfully! View your results below.
              </Typography>
              <Typography variant="body2" sx={{ mt: 1, opacity: 0.8 }}>
                Total time: {formatTime(displayElapsedTime)} • {processedFiles} files processed
                {averageTimePerFileSeconds > 0 && ` • Avg: ${averageTimePerFileSeconds.toFixed(1)}s per file`}
              </Typography>
            </Box>
          </Zoom>
        )}
      </Paper>
    </Fade>
  )
}

export default ProgressIndicator
