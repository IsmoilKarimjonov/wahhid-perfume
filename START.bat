@echo off
chcp 65001 >nul
title Wahhid Perfume server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js topilmadi. https://nodejs.org dan LTS versiyani o'rnating, keyin qayta ishga tushiring.
  echo.
  pause
  exit /b
)
echo.
echo  Wahhid Perfume ishga tushmoqda...
echo  Sayt:   http://localhost:3000
echo  Admin:  http://localhost:3000/admin/   (login va parol: data\admin-login.txt)
echo  To'xtatish uchun shu oynani yoping.
echo.
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000/admin/ & start http://localhost:3000/"
node server.js
pause
