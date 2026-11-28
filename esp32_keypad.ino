#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Keypad.h>

// ---- Fill these in ----
const char* ssid      = "YOUR_WIFI_NAME";
const char* password  = "YOUR_WIFI_PASSWORD";
const char* SITE_URL  = "https://YOUR-SITE.netlify.app/api/state";
const char* SECRET    = "SAME_AS_UPDATE_SECRET";

const byte ROWS = 4, COLS = 4;
char keys[ROWS][COLS] = {
  {'1','2','3','A'},
  {'4','5','6','B'},
  {'7','8','9','C'},
  {'*','0','#','D'}
};
byte rowPins[ROWS] = {12, 14, 27, 26};
byte colPins[COLS] = {25, 33, 32, 23};
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);

String input = "";

void sendNumber(const String& phone) {
  WiFiClientSecure client;
  client.setInsecure();               // skips certificate check (fine for this project)
  HTTPClient http;
  http.begin(client, SITE_URL);
  http.addHeader("Content-Type", "application/json");
  String body = "{\"action\":\"register\",\"phone\":\"" + phone + "\",\"secret\":\"" + SECRET + "\"}";
  int code = http.POST(body);
  Serial.printf("Server replied: %d\n", code);
  if (code == 200) Serial.println("Number registered!");
  else if (code == 409) Serial.println("Machine already registered to someone else.");
  else Serial.println("Failed - check number / Wi-Fi / secret.");
  http.end();
}

void setup() {
  Serial.begin(115200);
  keypad.setDebounceTime(50);
  WiFi.begin(ssid, password);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print("."); }
  Serial.println("\nConnected!");
  Serial.println("Enter 10-digit mobile number, # = submit, * = clear");
}

void loop() {
  char key = keypad.getKey();
  if (key == NO_KEY) return;

  if (key == '*') {
    input = "";
    Serial.println("Cleared");
  } else if (key == '#') {
    if (input.length() == 10) sendNumber(input);
    else Serial.println("Number must be exactly 10 digits.");
    input = "";
  } else if (key >= '0' && key <= '9') {
    if (input.length() < 10) input += key;
    Serial.println("Entered: " + input);
  }
}
