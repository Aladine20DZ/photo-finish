import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
// تهيئة الثيم فوراً قبل أول رسم — يحمي من وميض ثيم خاطئ (FOUC) في كل المساحات بما فيها الميدان
import "./services/themeService";
// مهاجر التنظيف: يمسح بذور التثبيتات القديمة (localStorage + IndexedDB) قبل أي استيراد للخدمات
import { legacyDataCleanupService } from "./services/legacyDataCleanupService";

/**
 * تحميل التطبيق بعد إتمام مهاجر التنظيف حصراً:
 * خدمات البيانات القديمة كانت تزرع بذورها عند استيراد الوحدات (constructors أحادية)،
 * لذلك يجب أن يكتمل تنظيف التخزين قبل تنفيذ أي استيراد ثابت لشجرة App.
 * يُستورد App ديناميكياً (inlineDynamicImports في بناء الملف الواحد يعمل بكفاءة).
 */
const mount = () => {
  import("./App").then(({ default: App }) => {
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  });
};

// لا يرمي المهاجر أي خطأ (runIfPending آمن) — التحميل يتم دائماً نجاحاً أم فشلاً
legacyDataCleanupService.runIfPending().then(mount, mount);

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
