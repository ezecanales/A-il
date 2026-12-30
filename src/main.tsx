import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/libre-franklin/wght.css'
import './styles.css'
import { App } from './App'
import { getTheme, setTheme } from './pages/More'

if (getTheme() !== 'auto') setTheme(getTheme())
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
