@echo off
echo 🚀 Starting NeuroChat - Backend + Flutter

echo 📦 Starting Backend Server...
cd backend
start cmd /k "npm run dev"

echo ⏳ Waiting 5 seconds for backend to start...
timeout /t 5

echo 📱 Starting Flutter App...
cd ..
flutter run

pause