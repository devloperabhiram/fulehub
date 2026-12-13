$ErrorActionPreference = "Stop"
if (-not (Get-Command javac -ErrorAction SilentlyContinue)) {
  Write-Error "Java JDK (javac) is not installed on PATH. Install JDK 17+ or 21+ to compile Java Handler Hub."
  exit 1
}
New-Item -ItemType Directory -Force -Path "$PSScriptRoot\out" | Out-Null
javac -d "$PSScriptRoot\out" `
  "$PSScriptRoot\src\com\fuelverse\hub\JsonUtil.java" `
  "$PSScriptRoot\src\com\fuelverse\hub\ManagementEngine.java" `
  "$PSScriptRoot\src\com\fuelverse\hub\LedgerBatchProcessor.java" `
  "$PSScriptRoot\src\com\fuelverse\hub\JavaHandlerHubServer.java"
Write-Host "Compiled Java Handler Hub into $PSScriptRoot\out"
