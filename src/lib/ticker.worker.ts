// Browsers slow timers down to one per minute in background tabs, but not in
// workers. Ticking from here keeps the alarm punctual.
setInterval(() => postMessage(null), 250)
