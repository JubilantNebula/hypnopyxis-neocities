/* Se activa antes de pintar. Si el módulo falla, se recupera la lectura estática. */
document.documentElement.classList.add('js');
window.hypnoBootTimeout = window.setTimeout(function () {
  if (!window.hypnoReady) document.documentElement.classList.remove('js');
}, 2500);
