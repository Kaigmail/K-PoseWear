@echo off
setlocal
rem Prefer IPv4. Node otherwise tries IPv6 first, and that path to Cloudflare is reset.
set "NODE_OPTIONS=--dns-result-order=ipv4first"
set "ROOT=%~dp0"
if exist "%ROOT%.runtime\node.exe" set "PATH=%ROOT%.runtime;%PATH%"
if exist "%ROOT%.runtime\node.exe" (set "NODE=%ROOT%.runtime\node.exe") else (set "NODE=node")
cd /d "%ROOT%app" || exit /b 1
echo Studio: http://127.0.0.1:8787/#studio
"%NODE%" scripts\start-studio.mjs
endlocal
