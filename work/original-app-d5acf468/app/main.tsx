import { isRecoveryLocation } from './utils/password-recovery'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app'
import ErrorBoundary from './cmps/common/error-boundary'
import config from './config'
import { initTelemetry } from './utils/telemetry/init-telemetry'
import './styles.css'
import { installRemoteNavigation } from './cmps/workspace/device-tools'

if(!isRecoveryLocation(location)) initTelemetry()
installRemoteNavigation()
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}) })

window.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search)
  const disableUIOverrideParam = urlParams.get('disableUI')
  if (!config.disableUI && !disableUIOverrideParam) {
    // biome-ignore lint/style/noNonNullAssertion: exists
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
  } else {
    void import('./vf').then(({ initVoroforce }) => initVoroforce({ force: true }))
  }
})
