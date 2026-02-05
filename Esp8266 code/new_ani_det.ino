#include <ESP8266WiFi.h>
#include <FirebaseESP8266.h>
#include <Servo.h>

// ---------------- WIFI CONFIG ----------------
#define WIFI_SSID "ENB"
#define WIFI_PASSWORD "111222333"

// ---------------- FIREBASE CONFIG ----------------
#define FIREBASE_HOST "farmradar-66e61-default-rtdb.firebaseio.com"
#define FIREBASE_AUTH ""   // Leave empty for test mode

FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

// ---------------- HARDWARE PINS ----------------
#define TRIG_PIN D1
#define ECHO_PIN D2
#define SERVO_PIN D3

Servo servo;

// ---------------- SETUP ----------------
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n🚀 Starting Farm Radar Firebase Sender...");

  // Connect to WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n✅ Wi-Fi connected!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());

  // Firebase setup
  config.database_url = FIREBASE_HOST;
  config.signer.test_mode = true; // Enables test mode (no auth required)

  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
  Serial.println("🔥 Firebase initialized successfully!");

  // Servo + Ultrasonic setup
  servo.attach(SERVO_PIN);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
}

// ---------------- GET DISTANCE ----------------
long getDistance() {
  // Trigger ultrasonic pulse
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(5);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  // 500 cm = ~29 ms echo travel time (one-way + return)
  // So give a timeout of ~40 ms (40000 µs)
  long duration = pulseIn(ECHO_PIN, HIGH, 40000);

  // Convert time to distance (cm)
  // speed of sound = 0.034 cm per µs, divide by 2 for round trip
  long distance = duration * 0.034 / 2;

  // Handle cases where no echo is received
  if (duration == 0) {
    distance = 500;  // assume max range when no echo
  }

  // Limit maximum reading to 500 cm
  if (distance > 500) distance = 500;

  return distance;
}


// ---------------- SEND TO FIREBASE ----------------
void sendRadarData(int angle, long dist) {
  Serial.printf("📡 Angle: %d°, Distance: %ld cm\n", angle, dist);

  if (Firebase.setInt(fbdo, "/radarData/angle", angle)) {
    Serial.println("✅ Angle uploaded successfully");
  } else {
    Serial.println("❌ Failed to upload angle: " + fbdo.errorReason());
  }

  if (Firebase.setInt(fbdo, "/radarData/distance", dist)) {
    Serial.println("✅ Distance uploaded successfully");
  } else {
    Serial.println("❌ Failed to upload distance: " + fbdo.errorReason());
  }
}

// ---------------- MAIN LOOP ----------------
void loop() {
  // Sweep 0° → 180°
  for (int pos = 0; pos <= 180; pos += 5) {
    servo.write(pos);
    delay(30);  // Servo stabilize
    long dist = getDistance();
    sendRadarData(pos, dist);
  }

  // Sweep 180° → 0°
  for (int pos = 180; pos >= 0; pos -= 5) {
    servo.write(pos);
    delay(30);
    long dist = getDistance();
    sendRadarData(pos, dist);
  }
}


