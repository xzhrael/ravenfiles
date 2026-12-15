try {
  if (localStorage.getItem('ravenfiles-theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
  }
} catch {}
