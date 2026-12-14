import { useState, useEffect, useCallback } from 'react'
import * as api from '../services/api'

/**
 * Custom hook for managing document extraction operations
 * Handles processing, progress tracking, and result fetching
 */
export const useExtraction = () => {
  const [results, setResults] = useState([])
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingComplete, setProcessingComplete] = useState(false)
  const [showResults, setShowResults] = useState(true)
  const [progress, setProgress] = useState({
    totalFiles: 0,
    processedFiles: 0,
    failedFiles: 0,
    currentFile: null,
    progressPercentage: 0,
    currentStep: 'idle',
    currentStepDescription: 'Waiting to start',
    elapsedTimeSeconds: 0,
    estimatedTimeRemainingSeconds: 0,
    averageTimePerFileSeconds: 0,
  })
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [clientElapsedTime, setClientElapsedTime] = useState(0)
  const [processingStartTime, setProcessingStartTime] = useState(null)

  /**
   * Fetch all extraction results
   */
  const fetchResults = useCallback(async () => {
    try {
      const data = await api.getAllResults()
      if (data.success) {
        setResults(data.results)
      }
    } catch (err) {
      console.error('Error fetching results:', err)
    }
  }, [])

  /**
   * Start processing files in the input folder
   */
  const startProcessing = useCallback(async () => {
    try {
      setIsProcessing(true)
      setProcessingComplete(false)
      setShowResults(false)
      setError(null)
      setSuccess(null)
      setProcessingStartTime(Date.now())
      setClientElapsedTime(0)
      
      // Reset progress with timing fields
      setProgress({
        totalFiles: 0,
        processedFiles: 0,
        failedFiles: 0,
        currentFile: null,
        progressPercentage: 0,
        currentStep: 'initializing',
        currentStepDescription: 'Initializing processing',
        elapsedTimeSeconds: 0,
        estimatedTimeRemainingSeconds: 0,
        averageTimePerFileSeconds: 0,
      })

      const response = await api.processFolder()

      if (response.success) {
        setSuccess('Processing started successfully!')
        // Start polling for progress
        pollProgress()
      } else {
        setError(response.message)
        setIsProcessing(false)
        setShowResults(true)
      }
    } catch (err) {
      // Handle timeout but processing might still be running
      if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        setSuccess('Processing started! Monitoring progress...')
        pollProgress()
      } else {
        // Check for specific error types from backend
        const errorDetail = err.response?.data?.detail
        const errorMessage = err.response?.data?.message
        
        if (errorDetail?.includes('temporarily busy') || errorMessage?.includes('temporarily busy')) {
          setError('Gemini API is temporarily busy. Retrying automatically...')
        } else if (errorDetail?.includes('Permission Denied') || errorMessage?.includes('Permission Denied')) {
          setError('Google Cloud API Permission Denied. Please check your billing and API settings.')
        } else {
          setError(errorDetail || errorMessage || 'Failed to start processing')
        }
        
        setIsProcessing(false)
        setShowResults(true)
      }
    }
  }, [])

  /**
   * Poll for progress updates
   */
  const pollProgress = useCallback(async () => {
    const poll = async () => {
      try {
        const data = await api.getProgress()
        setProgress({
          totalFiles: data.total_files,
          processedFiles: data.processed_files,
          failedFiles: data.failed_files,
          currentFile: data.current_file,
          progressPercentage: data.progress_percentage,
          currentStep: data.current_step || 'processing',
          currentStepDescription: data.current_step_description || 'Processing',
          elapsedTimeSeconds: data.elapsed_time_seconds || 0,
          estimatedTimeRemainingSeconds: data.estimated_time_remaining_seconds || 0,
          averageTimePerFileSeconds: data.average_time_per_file_seconds || 0,
        })

        // Continue polling if still processing
        if (data.is_processing) {
          setTimeout(poll, 1000)
        } else {
          setIsProcessing(false)
          setProcessingComplete(true)
          setProcessingStartTime(null)
          setShowResults(true)
          // Refresh results when done
          await fetchResults()
          // Clear success message after showing results
          setTimeout(() => {
            setSuccess(null)
          }, 3000)
        }
      } catch (err) {
        console.error('Error polling progress:', err)
        // Don't stop processing on polling error, retry
        setTimeout(poll, 2000)
      }
    }

    poll()
  }, [fetchResults])

  // Client-side elapsed time counter for smoother UI updates
  useEffect(() => {
    let interval
    if (isProcessing && processingStartTime) {
      interval = setInterval(() => {
        setClientElapsedTime(Math.floor((Date.now() - processingStartTime) / 1000))
      }, 1000)
    }
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [isProcessing, processingStartTime])

  /**
   * Download a result file
   */
  const downloadResult = useCallback(async (filename) => {
    try {
      const blob = await api.downloadResult(filename)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${filename}.json`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError('Failed to download file')
    }
  }, [])

  /**
   * Clear error message
   */
  const clearError = useCallback(() => {
    setError(null)
  }, [])

  /**
   * Clear success message
   */
  const clearSuccess = useCallback(() => {
    setSuccess(null)
  }, [])

  // Fetch results on mount
  useEffect(() => {
    fetchResults()
  }, [fetchResults])

  return {
    results,
    isProcessing,
    processingComplete,
    showResults,
    progress,
    error,
    success,
    clientElapsedTime,
    startProcessing,
    fetchResults,
    downloadResult,
    clearError,
    clearSuccess,
  }
}

export default useExtraction
