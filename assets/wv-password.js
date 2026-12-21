/* WILL'N VEST — œil afficher/masquer sur tous les champs mot de passe.
   Le mot de passe reste masqué par défaut ; l'œil l'affiche pendant la
   saisie, un second appui (ou la sortie du champ) le remasque. */
(function () {
  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.9 4.24A9.5 9.5 0 0 1 12 4c6.5 0 10 8 10 8a13.2 13.2 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3.5 8 10 8a9.7 9.7 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/></svg>';

  var style = document.createElement('style');
  style.textContent =
    '.wv-pwd-wrap{position:relative}' +
    '.wv-pwd-wrap input{padding-right:48px!important}' +
    '.wv-pwd-eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:38px;height:38px;border:0;border-radius:10px;background:transparent;color:#c4b29c;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}' +
    '.wv-pwd-eye:hover{color:#ffe08a;background:rgba(240,192,64,.1)}' +
    '.wv-pwd-eye:focus-visible{outline:2px solid rgba(240,192,64,.7);outline-offset:1px}' +
    '.wv-pwd-eye svg{width:20px;height:20px;pointer-events:none}';
  document.head.appendChild(style);

  function enhance(input) {
    if (input.dataset.wvEye) return;
    input.dataset.wvEye = '1';
    var wrap = document.createElement('div');
    wrap.className = 'wv-pwd-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wv-pwd-eye';
    btn.innerHTML = EYE;
    btn.setAttribute('aria-label', 'Afficher le mot de passe');
    btn.setAttribute('aria-pressed', 'false');
    btn.tabIndex = -1;
    wrap.appendChild(btn);

    function setVisible(visible) {
      input.type = visible ? 'text' : 'password';
      btn.innerHTML = visible ? EYE_OFF : EYE;
      btn.setAttribute('aria-label', visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
      btn.setAttribute('aria-pressed', visible ? 'true' : 'false');
    }
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      setVisible(input.type === 'password');
      input.focus();
    });
    input.addEventListener('blur', function () { setVisible(false); });
  }

  function scan() {
    document.querySelectorAll('input[type="password"]').forEach(enhance);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan);
  } else {
    scan();
  }
})();
