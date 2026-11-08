@echo off
title Odklik
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\odklik.ps1" start %*
