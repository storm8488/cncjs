'use strict';
// Offline checks only: explicit test list, no fixture server or machine connection.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {spawnSync} = require('child_process');
const root = __dirname;
const tests = [
 'harn-page','harn-surface','harn-flows','vert-harness','vert-layout','vert2-layout','vert2-harness','program-progress',
 'textes-regles','confirmation-labels','placement-loading','session-geometry','jog-choices','rail-fixed','control-labels',
 'usinage-ecran','reprise-volet','check-screen','check-drawing','files-verdict','derogation','arcs','dashboard','real-interface','home-actions','job-dialog','start-override','work-offset','probe-defaults','page-benches','job-display',
 'library-transitions','library-file-state','library-comparison','machine-limits',
 'preview-dimensions','preview-viewer','preview','probe-diagram',
 'probe-lock','probe-model','probe-preparation','probe-profiles','probe-transfer','probe-real','probe-real-ui','block-probe-dialog',
 'real-history','screen-saver','simulation-alarm','simulation-history',
 'simulation-motion','simulation-report','simulation-ui','simulation',
 'transition-performance','viewport-fit','viewport-stability','layout-stability-probe','startup','display-settings','download-file',
 'viewport-phases','hidden-views','preview-worker','library-payload',
 'library-lifecycle','library-upload-payload','library-regeneration-cancel','history-view',
 'job-stream-client','flow-recovery','stream-protocol','library-identity','api-prefix','controller-state','connection-status','operator-tools','i18n','journal-languages','profile-storage','perf-harness','viewport-recall','viewport-warmup','macros','system-monitor','tablet-actions','header-clock','backlight','viewport-scroll','commissioning','kept-screens','viewport-mutation','dom-fixture','interface-guide','grbl-help','travel-check','job-resume','status-strip','screen-lock','job-follow','viewport-throttle','tool-position','preview-depth','preview-3d',
 'numeric-pad','text-keyboard','compact-layout','action-feedback','library-context','bundle',
 'feedback-states','numeric-rules','strip-messages','job-dialog-strip','real-motion','zero-machine','origin-sheet','zero-piece','probe-assistant','probe-diagnostic','gcode-corpus','library-page-fit','layout-exceptions',
 'control-attribution','program-check-view','preview-identity','server-history','projects','server-messages',
 'strip-guard','strip-continuity','preview-notes','no-simulation-access','connect-cnc',
 'motion-estimate','preview-inspect','laser-view','preview-gl','preview-sidecar','job-motion','viz-i18n',
 'tablet-profile','tablet-diagnostic','scenario-profiles','simulated-kind','laser-z','wifi-settings','system-updates','settings-backup',
 'preview-3d-gpu','preview-3d-live','preview-3d-overlays','responsive-wide','origin-preview','session-renew','job-stream-no-session','scenario-perf-safety','scenario-perf-defects',
 'network-hint','session-backoff','session-refused','settings-identity','session-race','plain-403','monotonic-delays','report-age-clock','dashboard-pause-guard','frame-refusal-reasons',
 'bughunt-c-1','bughunt-f3','axis-a-l0','axis-a-l1','axis-a-l2','axis-a-l3','axis-a-l4',
 'v2-idle-frames','v2-gate','v2-contract','v2-i18n','v2-mounts','v2-review-fixes',
 'v2-inspect','v2-inspect-index','v2-inspect-contract','v2-inspect-scene','v2-inspect-lifecycle','v2-inspect-measure','v2-inspect-style',
 'v2-sequences','v2-sequences-provider','v2-sequences-geometry','v2-origin',
 'v2-observation','v2-observation-history','v2-observation-lifecycle',
 'v2-journal-context',
 'v2-suivi','v2-suivi-style','v2-suivi-preview','home-suivi',
 'v2-preparer','v2-preparer-reopen','v2-preparer-rest','v2-preparer-layout','preparer-style','v2-files','v2-files-frames','files-screen','machine-screen','remise-en-route','position-perdue','more-screen','seance','parcours-server','fil','refus','refus-table','confirmation-classes','direct-calls','cache-version','commandes-migration','transverse-screen',
 'v2-settings','v2-journal','v2-machine','v2-machine-release','v2-machine-frames',
 'performance-v2-safety',
 'auto-connect','auto-reload','auto-reload-recovery',
 'small-screens',
 'cnc-frame',
 // Merge of the lots: F5 and F10 in the same page load.
 'f5-f10',
 // Night of 26 November, lot N1: file analysis (stock depth, tools, spindle spin-up).
 'program-analysis',
 // Lot N3: notification of the end, of a pause and of an alarm.
 'notify'
].map(name=>'test-'+name+'.cjs');
// The backend (job service, event stream, motion preflight, probe input) lives in
// src/server/services/touch and is covered by the root Jest suite (`yarn test`).
const results = [];
const args = process.argv.slice(2);
if(args.length && (args.length!==2 || args[0]!=='--report')) {
 console.error('Usage : node verify-project.cjs [--report chemin.json]');
 process.exit(2);
}
if(Number(process.versions.node.split('.')[0])<18) {
 console.error('Vérifications sur PC : Node.js 18 ou ultérieur requis. Le serveur Pi est indépendant.');
 process.exit(2);
}
function check(name, action) {
 const start=Date.now();
 try { action(); results.push({name,ok:true,ms:Date.now()-start}); console.log('OK  '+name); }
 catch(error) { results.push({name,ok:false,ms:Date.now()-start,error:error.message}); console.error('ÉCHEC  '+name+'\n'+error.message); }
}
function run(file, syntax) {
 const child=spawnSync(process.execPath,syntax?['--check',path.join(root,file)]:[path.join(root,file)],
  {cwd:root,encoding:'utf8',timeout:30000,maxBuffer:1024*1024,windowsHide:true});
 if(child.error || child.status!==0) throw Error(child.error?child.error.message:(child.stderr||child.stdout||'Processus interrompu'));
 // A test whose awaited promise never settles exits 0 without running its last checks:
 // every test ends by printing its PASS line, so a missing one is a failure.
 if(!syntax){const last=String(child.stdout||'').trim().split('\n').pop()||'';if(!/\bPASS\b|\bpass(ed)?\b/i.test(last))throw Error('Test interrompu avant sa fin (pas de ligne PASS) : '+file);}
}
const manifestPath=path.join(root,'release-manifest.json');
if(fs.existsSync(manifestPath)) check('Intégrité de la sauvegarde',()=>{
 const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 if(manifest.version!==1 || !manifest.files || !Object.keys(manifest.files).length) throw Error('Manifeste invalide');
 Object.keys(manifest.files).forEach(file=>{
  const target=path.resolve(root,file);
  if(!target.startsWith(root+path.sep)) throw Error('Chemin hors archive');
  const actual=crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
  if(actual!==manifest.files[file]) throw Error('Fichier modifié : '+file);
 });
});
// On a damaged archive, do not execute tests from the altered package.
if(!results.some(result=>!result.ok)) {
 check('Syntaxe des scripts',()=>{
  const scripts=fs.readdirSync(path.join(root,'touch')).filter(name=>name.endsWith('.js')).map(name=>'touch/'+name);
  scripts.push('preview-server.cjs','dom-fixture.cjs','verify-project.cjs','browser-strip.cjs','build-bundle.cjs','browser-run.cjs','measure-performance-v2.cjs');
  scripts.concat(tests).forEach(file=>run(file,true));
 });
 check('Ressources locales des deux pages',()=>{
  ['index.html','simulation.html'].forEach(file=>{
   const html=fs.readFileSync(path.join(root,'touch',file),'utf8');
   const references=html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi);
   for(const match of references) {
    const reference=match[1].split(/[?#]/)[0];
    // CNCjs supplies absolute server resources, e.g. socket.io; these are not bundled.
    if(!reference || /^(?:\/|[a-z]+:)/i.test(reference)) continue;
    if(!fs.statSync(path.join(root,'touch',reference)).isFile()) throw Error('Ressource absente : '+reference);
   }
  });
 });
 tests.forEach(file=>check(file,()=>run(file,false)));
}
const report={version:1,date:new Date().toISOString(),node:process.version,scope:'offline-mocks-only',
 physicalMachineTested:false,ok:results.every(result=>result.ok),results};
if(args.length) fs.writeFileSync(path.resolve(args[1]),JSON.stringify(report,null,2)+'\n');
console.log(results.filter(result=>result.ok).length+'/'+results.length+' contrôles réussis. Aucun essai matériel.');
if(!report.ok) process.exitCode=1;
