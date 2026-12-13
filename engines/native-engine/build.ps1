$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path "$PSScriptRoot\bin" | Out-Null
g++ -std=c++14 -O2 -Wall -Wextra "$PSScriptRoot\src\native_engine.cpp" -o "$PSScriptRoot\bin\fuelverse-native-engine.exe" -lws2_32
Write-Host "Built $PSScriptRoot\bin\fuelverse-native-engine.exe"
