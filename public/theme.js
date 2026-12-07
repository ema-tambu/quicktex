// Applies a saved light/dark override before first paint (kept external for the CSP).
try { var t = JSON.parse(localStorage.getItem('qt:theme')); if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; } catch (e) {}
