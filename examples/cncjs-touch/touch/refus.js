/* Shared refusal presenter. A response never invents a permission. */
(function () {
  'use strict';
  var data=window.CNCTouchRefus||{familles:[],codes:{}},t=function(s){return window.cncI18n?window.cncI18n.t(s):s;};
  var families={};data.familles.forEach(function(r){families[r[0]]=r;});
  // P4: after a board restart or an alarm (server referenceLost), one cause for every
  // « not homed » refusal. Returns the French phrase (translated by the caller) or null.
  var LOST={restart:'La machine a redémarré : sa position est perdue. Faites la prise d’origine.',alarm:'Après une alarme, la position de la machine est perdue. Faites la prise d’origine.'};
  var seen=null;
  function unreferenced(m){return !!(m&&!(m.settings&&(m.settings.$22===0||m.settings.$22==='0'))&&(m.homed!==true||m.referenceLost));}
  function perdue(m){return unreferenced(m)&&m.referenceLost?LOST[m.referenceLost]||LOST.alarm:null;}
  function lire(error,machine){
    error=error||{};
    var m=machine===undefined?seen:machine;
    var family=error.code==='CNC_TOUCH_STREAM_LOST'?'flux-interrompu':data.codes[error.code],message=String(error.message||error.reason||'');
    if(!family){
      var patterns=[[/non connecté|Connexion machine/,'non-connectee'],[/Test du contact/,'test-contact'],[/Machine non référencée/,'origine-a-prendre'],[/Version Grbl inconnue|Réglage .* inconnu|maximale.*inconnue/,'reglages-non-lus'],[/Rechargez le fichier|Aucun fichier chargé/,'a-recharger'],[/pendant un travail|Pendant un travail/,'usinage-en-cours'],[/broche tourne|broche est commandée/,'broche-tourne'],[/Palpage en cours|Prise d’origine en cours|Déplacement en cours|doit être au repos/,'occupee']];
      patterns.some(function(p){if(p[0].test(message)){family=p[1];return true;}return false;});
    }
    var row=families[family]||families.inconnu,params=error.params||{},phrase=t(row[1]),famille=row[0];
    var values={appareil:params.appareil||params.owner||error.owner&&error.owner.label||t('autre appareil'),axe:params.axis||params.axe||'—',n:params.n||'—',N:params.over||params.line||'—',champ:params.field||params.name||'—',recherche:params.search||'—',search:params.search||'—',max:params.max||'—',s:params.s||'—',fichier:params.file||'—'};
    var remedies=row.slice(4).filter(function(r){return r&&r!=='aucun';});
    if(error.code==='ETOUCH_OFFSET_CHECKING'){phrase=t('La machine vérifie le zéro pièce. Attendez quelques secondes.');remedies=[];}
    if(/^ETOUCH_START_ROTARY(?:_|$)|^ETOUCH_ROTARY_ANALYSIS$/.test(error.code||'')){
      phrase=window.cncI18n.format(error.code,params,message);remedies=error.code==='ETOUCH_START_ROTARY'?['choisir-fichier']:['details'];famille='programme-a';
    }
    if(error.code==='ETOUCH_OFFSET_MISMATCH'||error.code==='ETOUCH_PROBE_OFFSET'){phrase=t('La machine n’applique pas le zéro pièce enregistré. Refaites-le.');remedies=['refaire-zero','verifier-zero'];}
    if((error.code==='ETOUCH_START_OUTSIDE'||error.code==='ETOUCH_CNC_FRAME_OUTSIDE')&&error.reasons&&error.reasons.length)return lire(error.reasons[0],m);
    if(error.code==='ETOUCH_CHECK_OUTSIDE_G53'){phrase=t('La ligne {N} sort de la machine. Refaire le zéro n’y change rien.');remedies=['choisir-fichier'];}
    if(error.code==='ETOUCH_MACHINE_OPERATION')phrase=t('Cette commande n’est pas reconnue. Rechargez la page au repos.');
    if(error.code==='ETOUCH_MACHINE_LASER_MODE_ON')phrase=t('Le mode laser est actif dans la machine.');
    if(error.code==='ETOUCH_TRAVEL_TOO_LOW')phrase=t('Le fichier descend {N} mm trop bas. Relevez la pièce, puis refaites le zéro Z.');
    if(error.code==='ETOUCH_TRAVEL_TOO_HIGH')phrase=t('Le fichier monte {N} mm trop haut. Abaissez la pièce, puis refaites le zéro Z.');
    if(error.code==='ETOUCH_PROBE_TRAVEL'){
      var over=Math.max(Number(params.low)-Number(params.min),Number(params.max)-Number(params.high));
      values.N=isFinite(over)?String(Math.ceil(Math.max(0,over)*10)/10):'—';
      if(isFinite(over)&&over>0)values.axe+=(Number(params.low)-Number(params.min)>=Number(params.max)-Number(params.high)?'−':'+');
    }
    var jogError=/Grbl a refusé le jog \(error:(\d+)\)/.exec(message);
    if(jogError){phrase=t('La machine a refusé le déplacement (erreur {n}).');values.n=jogError[1];remedies=['details'];}
    // error:15 (jog beyond travel) on an unreferenced machine: it takes itself for elsewhere.
    if(jogError&&jogError[1]==='15'&&unreferenced(m)){phrase=t('Position perdue : la machine croit être ailleurs. Faites la prise d’origine.');remedies=['prise-origine'];famille='position-perdue';}
    else if(row[0]==='origine-a-prendre'&&perdue(m)){phrase=t(perdue(m));remedies=['prise-origine'];famille='position-perdue';}
    if(window.cncI18n&&window.cncI18n.language==='fr')values.N=String(values.N).replace('.',',');
    phrase=phrase.replace(/\{([A-Za-z]+)\}/g,function(all,key){return Object.prototype.hasOwnProperty.call(values,key)?String(values[key]):'—';});
    return {famille:famille,phrase:phrase,remedes:remedies,details:{titre:t('Détails'),lignes:[{libelle:t('Code'),valeur:error.code||'—'},{libelle:t('Message'),valeur:message}],brut:error}};
  }
  var bands=[],requestKey='';
  function effacer(host){
    bands=bands.filter(function(b){if(b.host!==host)return true;if(b.node.parentNode)b.node.parentNode.removeChild(b.node);return false;});
  }
  function montrer(host,refusal,retry,options){
    if(!host)return;
    var r=refusal&&refusal.famille?refusal:lire(refusal);effacer(host);
    var band=document.createElement('div');band.className='ks-refus';band.setAttribute('role','status');
    var p=document.createElement('span');p.textContent='! '+r.phrase;band.appendChild(p);
    r.remedes.concat(['details']).filter(function(id,i,a){return a.indexOf(id)===i;}).forEach(function(id){
      var b=document.createElement('button');b.type='button';b.textContent=window.cncSeance?window.cncSeance.libelle(id):t('Détails');
      if(id==='recommencer')b.disabled=typeof retry!=='function';
      b.addEventListener('click',function(){if(id==='recommencer'){if(retry)retry();}else if(id==='details'&&window.cncShell)window.cncShell.details(r.details);else if(window.cncSeance)window.cncSeance.lancer(id);});band.appendChild(b);
    });
    host.appendChild(band);bands.push({host:host,node:band,key:requestKey,live:!!(options&&options.live)});return r;
  }
  window.cncRefus={lire:lire,montrer:montrer,effacer:effacer,perdue:perdue};
  if(window.addEventListener){
    window.addEventListener('cnc-screen-change',function(){bands.slice().forEach(function(b){effacer(b.host);});});
    // A live owner recomputes its refusal at each report and removes it itself.
    // Request-only errors still expire as soon as their inputs change.
    window.addEventListener('cnc-job-status',function(e){var d=e.detail||{},m=d.machine;seen=m||null;requestKey=JSON.stringify([m&&m.port,m&&m.name,m&&m.coordinates,m&&m.workOffset,m&&m.refusals,d.pilot&&d.pilot.state]);bands.slice().forEach(function(b){if(!b.live&&b.key!==requestKey)effacer(b.host);});});
    document.addEventListener('input',function(){bands.slice().forEach(function(b){effacer(b.host);});});
  }
})();
