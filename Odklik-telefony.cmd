@echo off
title Odklik (telefony v sieti)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\odklik.ps1" start -Lan
