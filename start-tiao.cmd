@echo off
cd /d "%~dp0"
<<<<<<< HEAD
echo TIAO - local server (FastAPI)
echo Open http://127.0.0.1:3001 after the server starts.
echo Requires Python 3.11 or newer. Stop with Ctrl+C.
python -m server --demo
=======
echo TIAO - local server
echo Open http://127.0.0.1:3001 after the server starts.
echo Requires Node.js 24 or newer. Stop with Ctrl+C.
node --env-file-if-exists=.env server/index.mjs --demo
>>>>>>> origin/main
pause
