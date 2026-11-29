import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
// تهيئة الثيم فوراً قبل أول رسم — يحمي من وميض ثيم خاطئ (FOUC) في كل المساحات بما فيها الميدان
import "./services/themeService";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// تسجيل Service Worker لتحويل التطبيق إلى PWA يعمل بدون إنترنت (الإنتاج فقط)
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        console.log("[PWA] ✅ Service Worker registered — التطبيق يعمل بدون إنترنت");
        registration.addEventListener("updatefound", () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              console.log("[PWA] يتوفر تحديث جديد — أعد تشغيل التطبيق لتفعيله");
              newWorker.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });
      })
      .catch((err) => console.warn("[PWA] تسجيل فاشل:", err));
  });
}
