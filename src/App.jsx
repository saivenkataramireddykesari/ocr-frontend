import React from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { Box, Container } from '@mui/material'
import Dashboard from './components/Dashboard'
import FileDetail from './pages/FileDetail'

/**
 * Main App Component
 * Provides routing configuration with Dashboard as home page
 * and FileDetail page for viewing individual file data
 */
function App() {
  return (
    <Router>
      <Box
        sx={{
          minHeight: '100vh',
          bgcolor: 'background.default',
          py: 4,
        }}
      >
        <Container maxWidth="xl">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/file-detail" element={<FileDetail />} />
          </Routes>
        </Container>
      </Box>
    </Router>
  )
}

export default App
