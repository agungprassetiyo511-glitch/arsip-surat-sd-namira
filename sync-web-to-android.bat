@echo off
echo Menyalin file terbaru dari folder web\ ke android\app\src\main\assets\www\ ...
if not exist "android\app\src\main\assets\www" mkdir "android\app\src\main\assets\www"
xcopy /E /Y /I "web\*" "android\app\src\main\assets\www\"
echo Selesai! Silakan buka folder android\ di Android Studio untuk build APK.
pause
