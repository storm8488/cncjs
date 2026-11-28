/* global io */
(function () {
  'use strict';
  var uiLocale=window.cncI18n||{t:function(s){return s;},html:function(s){return s;}};
  var $ = function (id) { return document.getElementById(id); };
  var store = window.cncState, compact = !!(store&&window.CNCJobStream), disposers = [], droTimer = null, latestState = null, lastPaint = 0, coordinateSignature='';
  // Live values (4 per second during a job) are written into their single text node:
  // replacing the node (textContent) also restyles it.
  function setText(el, text) { if (!el || el.textContent === text) return; var n = el.firstChild; if (n && n.nodeType === 3 && !n.nextSibling) n.data = text; else el.textContent = text; }
  function bind(target,name,fn){target.addEventListener(name,fn);disposers.push(function(){target.removeEventListener(name,fn);});}

  function badge(id, text, cls) {
    var el = $(id);
    setText(el, text);
    var name = 'badge' + (cls ? ' ' + cls : '');
    if (el.className !== name) el.className = name;
  }
  function notice(msg) {
    var el = $('notice');
    setText(el, msg || '');
    if (el.hidden !== !msg) el.hidden = !msg;
  }
  function num(v) {
    var n = parseFloat(v);
    return isNaN(n) ? '–' : n.toFixed(3);
  }
  function clearCoords() {
    latestState = null;
    coordinateSignature='';
    if (droTimer !== null) { clearTimeout(droTimer); droTimer = null; }
    if(document.hidden||window.cncShell&&['home','jog'].indexOf(window.cncShell.screen())<0)return;
    ['wx','wy','wz','mx','my','mz'].forEach(function (id) { setText($(id), '–'); });
  }

  var saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('cnc') || '{}');
  } catch (e) { /* Optional browser facility unavailable. */ }

  var token = saved.state && saved.state.session &&
              saved.state.session.token;

  // CNCjs tokens expire after 30 days (accessTokenLifetime). Without CNCjs users the server
  // hands out a fresh one on /api/signin, so a kiosk renews it here instead of needing the
  // main app opened again. With users, the server only returns the same token: nothing changes.
  function storedToken() { try { return JSON.parse(localStorage.getItem('cnc')).state.session.token || ''; } catch (_) { return ''; } }
  // done: a new token was stored. refused(users): no new token from this answer; users is true when
  // /signin refused it (only CNCjs with user accounts does): the operator must sign in again.
  function renewSession(done, refused) {
    var x = new XMLHttpRequest(), sent = storedToken();
    x.open('POST', (store ? store.get().apiBase : '/api') + '/signin');
    x.timeout = 15000;
    x.setRequestHeader('Content-Type', 'application/json');
    x.onload = function () {
      var r = null; try { r = JSON.parse(x.responseText); } catch (_) { /* Optional browser facility unavailable. */ }
      // Another tab changed the session meanwhile (D-7): this older answer must not replace it.
      if (storedToken() !== sent) { if (refused) refused(false); return; }
      if (x.status !== 200 || !r || !r.token || r.token === sent) { if (refused) refused(x.status !== 200); return; }
      try {
        var d = JSON.parse(localStorage.getItem('cnc') || '{}');
        d.state = d.state || {};
        d.state.session = { enabled: !!r.enabled, token: r.token, name: r.name || '' };
        localStorage.setItem('cnc', JSON.stringify(d));
      } catch (_) { if (refused) refused(false); return; }
      if (done) done();
    };
    // No answer (error, timeout, abort): the caller is always released.
    x.onerror = x.ontimeout = x.onabort = function () { if (refused) refused(false); };
    x.send(JSON.stringify(sent ? { token: sent } : {}));
  }
  // Change credentials without reloading the kiosk or replaying an operator action.
  function activateSession() {
    var wasStarted=started;
    token=storedToken();
    if(!token)return;
    recoveryNeeded=false;
    if(renewTimer!==null){clearTimeout(renewTimer);renewTimer=null;}
    if(!started)init();
    var socket=window.cncSocket;
    if(wasStarted&&socket&&socket.io&&socket.io.opts){
      socket.io.opts.query='token='+encodeURIComponent(token);
      socket.query=socket.io.opts.query;
      socket.disconnect();socket.connect();
    }
    if(typeof CustomEvent==='function'&&window.dispatchEvent)window.dispatchEvent(new CustomEvent('cnc-session-renewed',{detail:null}));
  }
  var started = false, renewing = false, lastRenewal = null, sessionNotice = '', renewTimer=null, recoveryNeeded=false;
  function retrySession(delay){if(renewTimer!==null)return;renewTimer=setTimeout(function(){renewTimer=null;recoverSession();},delay);}
  function recoverSession(){recoveryNeeded=true;var left=renew(null);if(left>0)retrySession(left);}
  function elapsed() { var p = window.performance; return p && typeof p.now === 'function' ? p.now() : Date.now(); }
  // One renewal attempt a minute at most, for the whole page (load, refused socket, refused
  // requests): with CNCjs users and an expired session, every refusal would otherwise ask again.
  // The time of the last attempt is also kept for the tab (sessionStorage), so a manually
  // reloaded page does not ask again at once. Returns milliseconds left to wait (0: sent).
  function wait() {
    var now = elapsed(), left = lastRenewal !== null && now - lastRenewal >= 0 && now - lastRenewal < 60000 ? 60000 - (now - lastRenewal) : 0;
    var last = 0; try { last = Number(sessionStorage.getItem('cnc-touch-signin')) || 0; } catch (_) { /* Optional browser facility unavailable. */ }
    if (last && Date.now() - last >= 0 && Date.now() - last < 60000) left = Math.max(left, 60000 - (Date.now() - last));
    return left;
  }
  function renew(done) {
    var left = wait();
    if (renewing) return 0;
    if (left > 0) return left;
    renewing = true; lastRenewal = elapsed();
    try { sessionStorage.setItem('cnc-touch-signin', String(Date.now())); } catch (_) { /* Optional browser facility unavailable. */ }
    renewSession(function () { renewing = false; activateSession(); if (done) done(); }, function (users) {
      renewing = false;
      // Another tab stored a session meanwhile (D-7), or none was needed: a page still waiting for
      // a token starts with the stored one.
      if (storedToken()&&(!started||storedToken()!==token))activateSession();
      if(recoveryNeeded||!storedToken())retrySession(60000);
      if (!users) return;
      sessionNotice = uiLocale.t('Session CNCjs refusée : ouvrez CNCjs à la racine du même serveur, reconnectez-vous, puis rechargez /touch/.');
      notice(sessionNotice);
    });
    return 0;
  }
  // A page with a token simply waits for the next renewal; one without a token (reloaded within the
  // minute after an attempt) tries again once the minute has passed.
  function first() {
    var left = renew(null);
    if (left > 0 && !token) setTimeout(first, left);
  }
  first();
  setInterval(function () { renew(null); }, 12 * 3600 * 1000);

  // A request refused for its session (job-stream.js, job-controls.js: HTTP 401, or 403 without a
  // JSON body): renewed in place, or the operator must sign in again (CNCjs users).
  window.addEventListener('cnc-session-refused', recoverSession);
  window.addEventListener('storage',function(e){if(e&&e.key==='cnc'&&storedToken()&&storedToken()!==token)activateSession();});

  if (!token) {
    badge('st-server', uiLocale.t('Serveur : authentification requise'), 'warn');
    notice(uiLocale.t("Ouvrez CNCjs à la racine du même serveur, connectez-vous, puis rechargez /touch/."));
    return;
  }
  init();
  function init() {
  started = true;
  notice('');
  var socket = compact ? null : io.connect(location.origin, {
    reconnection: true,
    query: 'token=' + encodeURIComponent(token)
  });
  function on(name,fn){if(!socket)return;socket.on(name,fn);disposers.push(function(){if(socket.off)socket.off(name,fn);else if(socket.removeListener)socket.removeListener(name,fn);});}

  function authError(err) {
    // The socket keeps the token it was opened with: an expired one is refused on reconnect.
    var text = err && (err.message || err.description || err.type) || String(err);
    if (/jwt|token|unauthori/i.test(text)) recoverSession();
    badge('st-server', uiLocale.t('Serveur : connexion refusée'), 'err');
    notice(uiLocale.t('Erreur CNCjs : ') + (
      err && (err.message || err.description) || String(err)
    ));
  }
  on('error', authError);
  on('connect_error', authError);
  window.cncSocket = socket;

  on('connect', function () {
    badge('st-server', uiLocale.t('Serveur : connecté'), 'ok');
  });

  on('disconnect', function () {
    badge('st-server', uiLocale.t('Serveur : déconnecté'), 'err');
    badge('st-ctrl', uiLocale.t('Contrôleur : inconnu'), 'warn');
    badge('st-state', uiLocale.t('État : données périmées'), 'warn');
    clearCoords();
    notice(uiLocale.t('Connexion au serveur perdue. Les valeurs affichées ne sont plus à jour.'));
  });

  function paintCoordinates() {
    droTimer = null;
    if (!latestState || document.hidden || window.cncShell && ['home','jog'].indexOf(window.cncShell.screen())<0) return;
    lastPaint = Date.now();
    var w = latestState.wpos || {}, m = latestState.mpos || {};
    ['x','y','z'].forEach(function (axis) { setText($('w'+axis), num(w[axis])); setText($('m'+axis), num(m[axis])); });
  }
  bind(window,'cnc-screen-change',function(e){if(e.detail==='home'||e.detail==='jog'){if(latestState)paintCoordinates();else clearCoords();}else if(droTimer!==null){clearTimeout(droTimer);droTimer=null;}});
  bind(document,'visibilitychange',function(){if(!document.hidden)paintCoordinates();});
  function receive(type, state, port) {
    badge('st-ctrl', uiLocale.t('Contrôleur : ') + (port || type), 'ok');
    var s = state && state.status;
    if (!s) return;
    var a = s.activeState || '';
    var cls = /alarm/i.test(a) ? 'err' : /hold|door/i.test(a) ? 'warn' : 'ok';
    badge('st-state', uiLocale.t('État : ') + a, cls);
    var signature=JSON.stringify([s.wpos,s.mpos]);
    if(signature===coordinateSignature)return;
    coordinateSignature=signature;
    latestState = s;
    if (document.hidden || window.cncShell && ['home','jog'].indexOf(window.cncShell.screen())<0) return;
    if (Date.now() - lastPaint >= 150) paintCoordinates();
    else if (droTimer === null) droTimer = setTimeout(paintCoordinates, 150 - (Date.now() - lastPaint));
  }
  // Axis A, lot L1: the fourth axis under X, Y and Z in the work position card, when the server
  // says it is configured (machine.axisA, .cncrc setting touch.axisA.enabled): the work value,
  // the machine value, the scale note and its help. Display only: no button, no command. Without the key
  // nothing is created in the page; a key that goes away hides what was shown.
  var axisRow = null;
  function axisValue(a, kind, fresh) {
    var v = fresh && a.state === 'available' ? a[kind] : null;
    return typeof v === 'number' && isFinite(v) ? v.toFixed(3) + ' °' : '—';
  }
  function paintAxisA(machine) {
    var a = machine && machine.axisA && typeof machine.axisA === 'object' ? machine.axisA : null, card = $('home-work-card'), box = $('home-coords');
    if (!a) {
      if (axisRow && !axisRow.node.hidden) { axisRow.node.hidden = true; if (box && box.classList) box.classList.remove('home-coords--a'); }
      return;
    }
    if (!axisRow) {
      axisRow = {node: document.createElement('p'), work: document.createElement('b'), machine: document.createElement('span'), note: document.createElement('small')};
      axisRow.node.id = 'home-axis-a'; axisRow.node.className = 't-axis-a'; axisRow.work.className = 't-axis-a-work'; axisRow.machine.className = 't-axis-a-machine'; axisRow.note.className = 't-axis-a-note';
      [axisRow.work, axisRow.machine, axisRow.note].forEach(function (n) { axisRow.node.appendChild(n); });
      if (card) card.appendChild(axisRow.node);
    }
    if (axisRow.node.hidden) axisRow.node.hidden = false;
    if (box && box.classList && !box.classList.contains('home-coords--a')) box.classList.add('home-coords--a');
    setText(axisRow.work, 'A ' + axisValue(a, 'wpos', !!machine.fresh));
    setText(axisRow.machine, uiLocale.t('Machine') + ' A ' + axisValue(a, 'mpos', !!machine.fresh));
    setText(axisRow.note, a.scale !== 'qualified' ? uiLocale.t('échelle non vérifiée') : '');
    // Native help keeps the values on their row; rest reports never prove that the chuck is held.
    var help = uiLocale.t('Position rapportée par la carte ; orientation réelle du mandrin non vérifiée.');
    if (axisRow.node.getAttribute('title') !== help) axisRow.node.setAttribute('title', help);
  }
  if (store) disposers.push(store.subscribe(function (state) {
    if(compact)badge('st-server',state.transportConnected?uiLocale.t('Serveur : suivi connecté'):uiLocale.t('Serveur : suivi indisponible'),state.transportConnected?'ok':'warn');
    if(state.transportConnected)sessionNotice='';
    var machine = state.machine;
    paintAxisA(machine);
    if (!machine || !machine.fresh) {
      clearCoords();
      badge('st-ctrl', machine ? uiLocale.t('Contrôleur : ')+machine.port : uiLocale.t('Contrôleur : aucun sélectionné'), 'warn');
      badge('st-state', uiLocale.t('État : données indisponibles'), 'warn');
      notice(sessionNotice || state.transportReason || (machine ? uiLocale.t('Rapport machine périmé.') : uiLocale.t('Aucun contrôleur suivi : ouvrez le port dans CNCjs au PC ou choisissez le contrôleur dans Fichiers. Port fermé, Arrêter n’atteint pas la machine.')));
      return;
    }
    receive(machine.type, {status:{activeState:machine.activeState,wpos:machine.coordinates&&machine.coordinates.wpos,mpos:machine.coordinates&&machine.coordinates.mpos}},machine.port);
    notice(sessionNotice||state.transportReason||'');
  }));
  window.cncConnection = {dispose:function(){
    clearCoords();
    disposers.forEach(function(dispose){dispose();});disposers=[];
    if(socket&&socket.disconnect)socket.disconnect();
  }};
  bind(window,'pagehide',function(event){if(!event||!event.persisted)window.cncConnection.dispose();});

  if(!compact)badge('st-server', uiLocale.t('Serveur : connexion…'), 'warn');

  // Navigation entre écrans (affichage uniquement)
  var tabs = document.querySelectorAll('.tab');
  function showScreen(name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle('active', screens[i].id === 'screen-' + name);
    }
    for (var j = 0; j < tabs.length; j++) {
      tabs[j].classList.toggle('active', tabs[j].getAttribute('data-screen') === name);
    }
  }
  for (var k = 0; k < tabs.length; k++) {
    bind(tabs[k],'click', function () {
      showScreen(this.getAttribute('data-screen'));
    });
  }
  }
})();

