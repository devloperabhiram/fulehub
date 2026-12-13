#!/usr/bin/env sh
set -eu
mkdir -p "$(dirname "$0")/out"
javac -d "$(dirname "$0")/out" "$(dirname "$0")"/src/com/fuelverse/hub/*.java
echo "Compiled Java Handler Hub into $(dirname "$0")/out"
