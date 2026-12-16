@echo off
setlocal
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:5009/').then(async r=>{const h=require('node:crypto').createHash('sha256');const m=require('./work/ops-release/candidate.json');const rows=require('./work/ops-release/'+m.manifest).files;process.exit(h.update(Buffer.from(await r.arrayBuffer())).digest('hex')===rows.find(x=>x.file==='dist/index.html').sha256?0:2)}).catch(()=>process.exit(1))"
if errorlevel 2 goto occupied
if not errorlevel 1 goto ready
node work/runItsmIntegration.mjs --ready-only
if errorlevel 1 goto failed
set "SIHDESK_SHOW_DEMO=1"
node work/defense-core/golden-edge.mjs
if errorlevel 1 goto failed
exit /b 0
:ready
echo Demo ready at http://127.0.0.1:5009/__acceptance/ADMIN
pause
exit /b 0
:occupied
echo Port 5009 is serving a different build. Check the local service before starting.
:failed
pause
exit /b 1
