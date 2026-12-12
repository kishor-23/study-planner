import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import App from './App'
import AccountShell from './AccountShell'
import AppUpdate from './AppUpdate'
import './styles.css'

createRoot(document.getElementById('root')!).render(<StrictMode><AccountShell><App /></AccountShell><AppUpdate /></StrictMode>)
