import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { Toaster } from '@/components/ui/sonner'
import { LiveProvider } from '@/hooks/LiveProvider'
import Overview from '@/pages/Overview'

import Automation from '@/pages/Automation'
import Control from '@/pages/Control'
import History from '@/pages/History'
import Monitoring from '@/pages/Monitoring'

export default function App() {
  return (
    <LiveProvider>
      <BrowserRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<Overview />} />
              <Route path="monitoring" element={<Monitoring />} />
              <Route path="control" element={<Control />} />
              <Route path="automation" element={<Automation />} />
              <Route path="history" element={<History />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
      </BrowserRouter>
      <Toaster position="top-center" />
    </LiveProvider>
  )
}
