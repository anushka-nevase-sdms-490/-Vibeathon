import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import GuestBooking from './GuestBooking.tsx'

// /book = public guest booking page; everything else = host dashboard
const isGuest = location.pathname.startsWith('/book')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isGuest ? <GuestBooking /> : <App />}
  </StrictMode>,
)
