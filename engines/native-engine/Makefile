CXX ?= g++
CXXFLAGS ?= -std=c++14 -O2 -Wall -Wextra

all:
	mkdir -p bin
	$(CXX) $(CXXFLAGS) src/native_engine.cpp -o bin/fuelverse-native-engine

clean:
	rm -rf bin
