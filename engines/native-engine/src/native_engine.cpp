#include <algorithm>
#include <chrono>
#include <cctype>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>

#ifdef _WIN32
  #define WIN32_LEAN_AND_MEAN
  #include <winsock2.h>
  #include <ws2tcpip.h>
  typedef SOCKET socket_t;
  #define CLOSE_SOCKET closesocket
  #define INVALID_SOCK INVALID_SOCKET
#else
  #include <arpa/inet.h>
  #include <netinet/in.h>
  #include <sys/socket.h>
  #include <unistd.h>
  typedef int socket_t;
  #define CLOSE_SOCKET close
  #define INVALID_SOCK (-1)
#endif

static uint64_t g_processed_ops = 0;
static double g_last_exec_micros = 0.0;
static auto g_started_at = std::chrono::steady_clock::now();

static uint32_t compute_crc32(const std::string& data) {
  uint32_t crc = 0xFFFFFFFFu;
  for (size_t i = 0; i < data.size(); ++i) {
    crc ^= static_cast<uint8_t>(data[i]);
    for (int bit = 0; bit < 8; ++bit) {
      uint32_t mask = static_cast<uint32_t>(-(static_cast<int32_t>(crc & 1u)));
      crc = (crc >> 1) ^ (0xEDB88320u & mask);
    }
  }
  return ~crc;
}

static std::string to_hex(uint32_t val) {
  std::ostringstream oss;
  oss << std::hex << std::uppercase << std::setw(8) << std::setfill('0') << val;
  return oss.str();
}

static double extract_json_number(const std::string& json, const std::string& key, double fallback) {
  std::string needle = "\"" + key + "\"";
  size_t pos = json.find(needle);
  if (pos == std::string::npos) return fallback;
  pos = json.find(':', pos + needle.size());
  if (pos == std::string::npos) return fallback;
  ++pos;
  while (pos < json.size() && std::isspace(static_cast<unsigned char>(json[pos]))) ++pos;
  if (pos >= json.size()) return fallback;
  char* endptr = nullptr;
  double v = std::strtod(json.c_str() + pos, &endptr);
  if (endptr == json.c_str() + pos) return fallback;
  return v;
}

static std::string build_health_json() {
  auto now = std::chrono::steady_clock::now();
  double uptime = std::chrono::duration_cast<std::chrono::milliseconds>(now - g_started_at).count() / 1000.0;
  std::ostringstream oss;
  oss << std::fixed << std::setprecision(2)
      << "{"
      << "\"status\":\"healthy\","
      << "\"engine\":\"FUELVERSE C/C++ Native Engine\","
      << "\"standard\":\"C++14\","
      << "\"compiler\":\"GCC " << __GNUC__ << "." << __GNUC_MINOR__ << "." << __GNUC_PATCHLEVEL__ << "\","
      << "\"uptimeSeconds\":" << uptime << ","
      << "\"processedOps\":" << g_processed_ops << ","
      << "\"lastExecMicros\":" << g_last_exec_micros << ","
      << "\"capabilities\":[\"flow_totalizer_compute\",\"thermal_volume_compensation\",\"ieee802_crc32_integrity\"]"
      << "}";
  return oss.str();
}

static std::string compute_flow_metrics_json(const std::string& body) {
  auto t0 = std::chrono::steady_clock::now();
  double opening = extract_json_number(body, "openingTotalizer", 1000.0);
  double closing = extract_json_number(body, "closingTotalizer", 1250.5);
  double observed = extract_json_number(body, "observedLiters", closing - opening);
  double temp_c = extract_json_number(body, "temperatureC", 28.0);
  double density = extract_json_number(body, "densityKgM3", 745.0);

  double totalizer_delta = closing - opening;
  double discrepancy = observed - totalizer_delta;
  // Standard petroleum thermal expansion coefficient (~0.00095 / C for motor spirit/diesel range)
  double alpha = (density < 780.0) ? 0.00110 : 0.00085;
  double factor_15c = 1.0 - alpha * (temp_c - 15.0);
  double compensated_15c = totalizer_delta * factor_15c;
  double mass_kg = compensated_15c * (density / 1000.0);
  bool anomaly = std::fabs(discrepancy) > 0.5 || totalizer_delta < 0.0;

  std::ostringstream payload_sig;
  payload_sig << std::fixed << std::setprecision(4)
              << opening << "|" << closing << "|" << observed << "|" << temp_c << "|" << density;
  uint32_t crc = compute_crc32(payload_sig.str());

  auto t1 = std::chrono::steady_clock::now();
  double micros = std::chrono::duration_cast<std::chrono::nanoseconds>(t1 - t0).count() / 1000.0;
  g_processed_ops += 1;
  g_last_exec_micros = micros;

  std::ostringstream oss;
  oss << std::fixed << std::setprecision(4)
      << "{"
      << "\"engine\":\"cpp-native\","
      << "\"openingTotalizer\":" << opening << ","
      << "\"closingTotalizer\":" << closing << ","
      << "\"totalizerDeltaLiters\":" << totalizer_delta << ","
      << "\"observedLiters\":" << observed << ","
      << "\"discrepancyLiters\":" << discrepancy << ","
      << "\"temperatureC\":" << temp_c << ","
      << "\"densityKgM3\":" << density << ","
      << "\"thermalFactor15C\":" << factor_15c << ","
      << "\"compensatedVolume15CLiters\":" << compensated_15c << ","
      << "\"estimatedMassKg\":" << mass_kg << ","
      << "\"anomalyFlag\":" << (anomaly ? "true" : "false") << ","
      << "\"crc32\":\"" << to_hex(crc) << "\","
      << "\"execMicros\":" << micros
      << "}";
  return oss.str();
}

static std::string dispatch_route(const std::string& method, const std::string& path, const std::string& body, int& status_code) {
  if (method == "GET" && (path == "/health" || path == "/diagnostics")) {
    status_code = 200;
    return build_health_json();
  }
  if (method == "POST" && path == "/compute/flow-metrics") {
    status_code = 200;
    return compute_flow_metrics_json(body);
  }
  status_code = 404;
  return "{\"error\":\"Unknown native engine route\"}";
}

static void send_http_response(socket_t client, int status_code, const std::string& json_body) {
  std::string status_text = (status_code == 200) ? "OK" : (status_code == 400 ? "Bad Request" : "Not Found");
  std::ostringstream resp;
  resp << "HTTP/1.1 " << status_code << " " << status_text << "\r\n"
       << "Content-Type: application/json; charset=utf-8\r\n"
       << "Content-Length: " << json_body.size() << "\r\n"
       << "Cache-Control: no-store\r\n"
       << "Connection: close\r\n\r\n"
       << json_body;
  std::string raw = resp.str();
  size_t sent = 0;
  while (sent < raw.size()) {
    int n = send(client, raw.data() + sent, static_cast<int>(raw.size() - sent), 0);
    if (n <= 0) break;
    sent += static_cast<size_t>(n);
  }
}

static void handle_client(socket_t client) {
  std::string req;
  char buf[4096];
  int content_length = 0;
  size_t header_end = std::string::npos;

  while (true) {
    int n = recv(client, buf, sizeof(buf), 0);
    if (n <= 0) break;
    req.append(buf, buf + n);
    if (header_end == std::string::npos) {
      header_end = req.find("\r\n\r\n");
      if (header_end != std::string::npos) {
        std::string headers = req.substr(0, header_end);
        std::string lower_headers = headers;
        std::transform(lower_headers.begin(), lower_headers.end(), lower_headers.begin(),
                       [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
        size_t cl_pos = lower_headers.find("content-length:");
        if (cl_pos != std::string::npos) {
          content_length = std::atoi(lower_headers.c_str() + cl_pos + 15);
        }
      }
    }
    if (header_end != std::string::npos) {
      size_t have_body = req.size() - (header_end + 4);
      if (have_body >= static_cast<size_t>(std::max(0, content_length))) break;
    }
    if (req.size() > 1048576) break;
  }

  if (header_end == std::string::npos) {
    send_http_response(client, 400, "{\"error\":\"Malformed HTTP request\"}");
    return;
  }

  size_t line_end = req.find("\r\n");
  std::string request_line = req.substr(0, line_end);
  std::istringstream iss(request_line);
  std::string method, raw_path;
  iss >> method >> raw_path;
  size_t qpos = raw_path.find('?');
  std::string path = (qpos == std::string::npos) ? raw_path : raw_path.substr(0, qpos);
  std::string body = req.substr(header_end + 4);
  if (content_length > 0 && body.size() > static_cast<size_t>(content_length)) {
    body = body.substr(0, static_cast<size_t>(content_length));
  }

  int status_code = 200;
  std::string json_out = dispatch_route(method, path, body, status_code);
  send_http_response(client, status_code, json_out);
}

int main(int argc, char* argv[]) {
  if (argc >= 3 && std::string(argv[1]) == "--cli") {
    std::string route = argv[2];
    int code = 200;
    std::string method = (route.find("/compute/") == 0) ? "POST" : "GET";
    std::string body;
    if (method == "POST") {
      std::ostringstream stdin_buf;
      stdin_buf << std::cin.rdbuf();
      body = stdin_buf.str();
    }
    std::string out = dispatch_route(method, route, body, code);
    std::cout << "{\"statusCode\":" << code << ",\"body\":" << out << "}" << std::endl;
    return (code < 400) ? 0 : 1;
  }

  int port = 8003;
  const char* env_port = std::getenv("NATIVE_ENGINE_PORT");
  if (env_port && std::atoi(env_port) > 0) {
    port = std::atoi(env_port);
  }
  if (argc >= 3 && std::string(argv[1]) == "--port" && std::atoi(argv[2]) > 0) {
    port = std::atoi(argv[2]);
  }

#ifdef _WIN32
  WSADATA wsa_data;
  if (WSAStartup(MAKEWORD(2, 2), &wsa_data) != 0) {
    std::cerr << "WSAStartup failed." << std::endl;
    return 1;
  }
#endif

  socket_t server = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  if (server == INVALID_SOCK) {
    std::cerr << "Failed to create native engine socket." << std::endl;
    return 1;
  }

  int opt = 1;
  setsockopt(server, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));

  sockaddr_in addr;
  std::memset(&addr, 0, sizeof(addr));
  addr.sin_family = AF_INET;
  addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  addr.sin_port = htons(static_cast<uint16_t>(port));

  if (bind(server, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0) {
    std::cerr << "Failed to bind 127.0.0.1:" << port << std::endl;
    CLOSE_SOCKET(server);
    return 1;
  }

  if (listen(server, 32) != 0) {
    std::cerr << "Listen failed." << std::endl;
    CLOSE_SOCKET(server);
    return 1;
  }

  std::cout << "FUELVERSE C/C++ Native Engine listening on http://127.0.0.1:" << port << std::endl;
  std::cout.flush();

  while (true) {
    socket_t client = accept(server, nullptr, nullptr);
    if (client == INVALID_SOCK) continue;
    handle_client(client);
    CLOSE_SOCKET(client);
  }

  CLOSE_SOCKET(server);
#ifdef _WIN32
  WSACleanup();
#endif
  return 0;
}
