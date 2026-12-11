import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import GuestBooking from './GuestBooking.tsx'
import StaffLogin, { isStaff } from './StaffLogin.tsx'

// "/" = guest booking page · "/staff" = staff login, then the host dashboard
const path = location.pathname
const page = path.startsWith('/staff') ? (isStaff() ? <App /> : <StaffLogin />) : <GuestBooking />

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {page}
  </StrictMode>,
)
