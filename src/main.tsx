import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import App from './App';
import { rewriteLegacyLink } from './lib/legacyLinks';

// Links into the former query-addressed worlds land on the matching chapter anchor before the fragment is read.
rewriteLegacyLink();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
