@echo off
rem Prefer IPv4. Node otherwise tries IPv6 first, and that path to Cloudflare is reset.
set "NODE_OPTIONS=--dns-result-order=ipv4first"
cd /d "%~dp0app" || exit /b 1
npm.cmd start
