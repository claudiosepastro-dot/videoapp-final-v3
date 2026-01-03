import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import Layout from './components/Layout'
import Auth from './components/Auth'
import { useRef } from 'react'
import VideoGenerator from './components/VideoGenerator'
import VideoGallery from './components/VideoGallery'
import AdminDashboard from './components/AdminDashboard'


// Protected Route Component
const ProtectedRoute = ({ children }) => {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Auth Error:", error)
        setLoading(false)
        return
      }
      setSession(data?.session ?? null)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  if (loading) return <div className="p-8 text-center">Loading...</div>
  if (!session) return <Navigate to="/auth" />

  return children
}

function App() {
  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/" element={
            <ProtectedRoute>
              <VideoGenerator />
            </ProtectedRoute>
          } />
          <Route path="/history" element={
            <ProtectedRoute>
              <VideoGallery />
            </ProtectedRoute>
          } />
          <Route path="/admin" element={
            <ProtectedRoute>
              <AdminDashboard />
            </ProtectedRoute>
          } />
        </Routes>
      </Layout>
    </Router>
  )
}

export default App
