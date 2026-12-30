// Light or dark, as chosen in My account. With no choice, the device's own setting is used.
try {
  const t = JSON.parse(localStorage.getItem('ackee-prep-v1'))?.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {}
