
import React, { useEffect, useState, useRef } from "react";
import { initializeApp } from "firebase/app";
import { getDatabase, ref, onValue } from "firebase/database";
import * as cocoSsd from "@tensorflow-models/coco-ssd";
import "@tensorflow/tfjs";

// ===============================
// 🔥 Firebase Configuration
// ===============================
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_APP.firebaseapp.com",
  databaseURL: "https://farmradar-66e61-default-rtdb.firebaseio.com",
  projectId: "farmradar-66e61",
  storageBucket: "YOUR_APP.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// ===============================
// 💬 Telegram Bot Configuration
// ===============================
const BOT_TOKEN = "8462257902:AAHTmOJjJUcUyybDU5UXu1e4PTqlGhegSBc"; // e.g. 123456789:ABCxyz
const CHAT_ID = "6809481124"; // numeric ID from getUpdates

export default function App() {
  const [angle, setAngle] = useState(0);
  const [distance, setDistance] = useState(0);
  const [animal, setAnimal] = useState("None");
  const [status, setStatus] = useState("Initializing...");
  const [model, setModel] = useState(null);
  const [lastUpdated, setLastUpdated] = useState("—");

  const videoRef = useRef();
  const cameraCanvasRef = useRef();
  const radarCanvasRef = useRef();

  // ===============================
  // ☁️ Firebase Realtime Listener
  // ===============================
  useEffect(() => {
    const radarRef = ref(db, "radarData");
    onValue(radarRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setAngle(data.angle || 0);
        setDistance(data.distance || 0);
        if (data.timestamp) {
          const date = new Date(data.timestamp);
          setLastUpdated(date.toLocaleTimeString());
        } else {
          setLastUpdated(new Date().toLocaleTimeString());
        }
      }
    });
  }, []);

  // ===============================
  // 🎥 Setup Camera
  // ===============================
  useEffect(() => {
    async function setupCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoRef.current.srcObject = stream;
        await new Promise((resolve) => {
          videoRef.current.onloadedmetadata = () => {
            videoRef.current.play();
            resolve();
          };
        });
        setStatus("✅ Camera ready");
      } catch (err) {
        console.error(err);
        setStatus("❌ Camera error");
      }
    }
    setupCamera();
  }, []);

  // ===============================
  // 🧠 Load TensorFlow Model
  // ===============================
  useEffect(() => {
    async function loadModel() {
      setStatus("🧠 Loading AI model...");
      const loadedModel = await cocoSsd.load();
      setModel(loadedModel);
      setStatus("✅ Model ready, scanning...");
    }
    loadModel();
  }, []);

  // ===============================
  // 💬 Telegram Send Function
  // ===============================
  const sendTelegramAlert = async (animalName, distance) => {
    try {
      const message = `🚨 Animal Detected!\n🐾 Type: ${animalName}\n📏 Distance: ${distance} cm\n🕒 Time: ${new Date().toLocaleTimeString()}`;
      const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: CHAT_ID, text: message }),
      });
      console.log("✅ Telegram alert sent:", message);
    } catch (err) {
      console.error("❌ Telegram alert failed:", err);
    }
  };

  // ===============================
  // 👁️ Animal Detection + Telegram Alert
  // ===============================
  useEffect(() => {
    if (!model) return;
    const ctx = cameraCanvasRef.current.getContext("2d");
    let lastAlertTime = 0;

    const detect = async () => {
      if (videoRef.current.readyState !== 4) {
        requestAnimationFrame(detect);
        return;
      }

      const predictions = await model.detect(videoRef.current);
      ctx.clearRect(0, 0, cameraCanvasRef.current.width, cameraCanvasRef.current.height);
      ctx.strokeStyle = "lime";
      ctx.lineWidth = 2;
      ctx.font = "14px Arial";
      ctx.fillStyle = "yellow";

      const animals = predictions.filter(
        (p) =>
          ["dog", "cat", "cow", "horse", "sheep", "bird", "bear", "elephant", "zebra", "giraffe"].includes(p.class) &&
          p.score > 0.6
      );

      if (animals.length > 0) {
        const detectedAnimal = animals[0].class;
        setAnimal(detectedAnimal);

        // 🕒 Send Telegram alert every 15 seconds max
        const now = Date.now();
        if (now - lastAlertTime > 15000) {
          lastAlertTime = now;
          await sendTelegramAlert(detectedAnimal, distance);
        }
      } else {
        setAnimal("None");
      }

      predictions.forEach((p) => {
        const [x, y, w, h] = p.bbox;
        ctx.strokeRect(x, y, w, h);
        ctx.fillText(`${p.class} ${(p.score * 100).toFixed(0)}%`, x, y > 10 ? y - 6 : y + 14);
      });

      requestAnimationFrame(detect);
    };
    detect();
  }, [model, distance]);

  // ===============================
  // 🧭 Draw Radar Visualization
  // ===============================
  useEffect(() => {
    const canvas = radarCanvasRef.current;
    const ctx = canvas.getContext("2d");
    const center = { x: 200, y: 200 };

    ctx.clearRect(0, 0, 400, 400);
    ctx.strokeStyle = "#0f0";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.arc(center.x, center.y, 150, 0, 2 * Math.PI);
    ctx.stroke();

    const rad = (angle - 90) * (Math.PI / 180);
    const x = center.x + distance * 1.5 * Math.cos(rad);
    const y = center.y + distance * 1.5 * Math.sin(rad);

    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(x, y);
    ctx.stroke();
  }, [angle, distance]);

  // ===============================
  // 🖥️ UI Layout
  // ===============================
  return (
    <div style={{ textAlign: "center", background: "#111", color: "white", minHeight: "100vh", padding: 20 }}>
      <h2>🐄 Farm Animal Radar System</h2>
      <p>{status}</p>
      <p>
        Angle: {angle}° | Distance: {distance} cm
      </p>
      <p>Detected Animal: {animal}</p>
      <p>🕒 Last Updated: {lastUpdated}</p>

      <div style={{ position: "relative", display: "inline-block", marginTop: 20 }}>
        <video
          ref={videoRef}
          width="640"
          height="480"
          autoPlay
          muted
          playsInline
          style={{ transform: "scaleX(-1)", borderRadius: 8 }}
        />
        <canvas
          ref={cameraCanvasRef}
          width="640"
          height="480"
          style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
        />
      </div>

      <div style={{ marginTop: 30 }}>
        <canvas
          ref={radarCanvasRef}
          width="400"
          height="400"
          style={{ background: "#000", borderRadius: "50%", boxShadow: "0 0 20px #0f0" }}
        />
      </div>
    </div>
  );
}
