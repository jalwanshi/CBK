import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import './premium.css';
import './mobile.css';import './admin.css';
import './release52.css';
import './studio54.css';
import { installPinchZoomPrevention } from './lib/preventPinchZoom';

const mobile = matchMedia('(pointer:coarse) and (max-width: 1024px)');
let cleanup: (() => void) | undefined;
function syncZoom() {
  cleanup?.();
  cleanup = mobile.matches ? installPinchZoomPrevention() : undefined;
}
syncZoom();
mobile.addEventListener?.('change', syncZoom);
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cleanup?.();
    mobile.removeEventListener?.('change', syncZoom);
  });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
