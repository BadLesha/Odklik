@echo off
title Odklik - zastavit
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\odklik.ps1" stop
