// The Ackee Prep server holds the accounts and progress shared with the phone app.
// This sends every /api/ request there, by way of relay.php on this website. It must load before the other scripts.
(() => {
  const SERVER = location.hostname === 'localhost' ? 'http://localhost:3000' : '/ackeeprep';
  const send = window.fetch.bind(window);
  window.fetch = (url, options) => typeof url === 'string' && url.startsWith('/api/')
    ? send(SERVER + url, { ...options, credentials: 'include' })
    : send(url, options);
  // Premium lessons come from the server, only for signed-in Premium students.
  if (document.currentScript.dataset.premium !== undefined)
    document.write('<script src="' + SERVER + '/api/premium.js"><\/script>');
})();
