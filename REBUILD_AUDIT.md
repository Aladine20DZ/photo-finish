# REBUILD_AUDIT.md — تدقيق إعادة البناء الشامل (PHOTO FINISH PRO V2)

**المرحلة 0 — Audit & Backup** | التاريخ: 2026-02-14 | الأساس: `3f56999` (v2.0.0) — وسم احتياطي `v2.0.0-backup-main`

> هذا التقرير هو الأساس الرسمي لإعادة البناء وفق MASTER PROMPT (منصة LWAS).
> كل بند موثق بأدلة file:line. لا تخمين.

---

## 1. خريطة البنية الحالية

**إجمالي المصدر:** 167 ملف ts/tsx/css — 75,761 سطراً.

| المسار | الملفات | السطور | الملاحظة |
|---|---|---|---|
| `src/` (الجذر) | 4 | 2,635 | App.tsx monolith 1,651 |
| `src/admin/` | 1 | 3,260 | AdminPortal.tsx فقط |
| `src/components/` | 83 | 38,671 | 13 مجلداً فرعياً |
| `src/services/` | 71 | 28,043 | incl. 7 messageHandlers |
| `src/types/` | 4 | 1,674 | athletics 700, supabase 447 |
| `src/stores/` | 1 | 250 | athleteStore (المخزن الوحيد) |
| `src/routing/` | 1 | 392 | routeResolver (SSOT للمسارات) |

**أكبر 10 ملفات (over 800):** AdminPortal 3,260 · LeagueExecutiveSuite 2,871 · CompetitionsBureauWorkspace 1,987 · App.tsx 1,651 · DigitalCompetitionSheetsWorkspace 1,555 · PlanningBureauWorkspace 1,541 · competitionsBureauService 1,441 · JudgePhoneView 1,434 · JudgesManagementOffice 1,269 · digitalResultSheetsService 1,174.

## 2. الدخول والتوجيه

- التمهيد: `main.tsx` → `<App/>` + SW يسجل في إنتاج فقط (`main.tsx:13-32`، cache `photo-finish-v1.0.0`).
- **لا Router مكتبة** — routing عبر `history.replaceState` وفق `src/routing/routeResolver.ts` (SSOT، مراحل سابقة): `/` عام، `/field/*` (فضاء ميداني مستقل)، `/portal/league?sub=*`، `/portal/admin`، `/portal/<tab>`. توافق كامل مع روابط legacy عبر query params + ترحيل صامت (`canonicalizeUrl`).
- شاشة الأدوار: `RoleSelector.tsx` (7 أدوار: start/finish/judge/chambre_dappel/checkpoint/athletics_manager/manual_timing) + `DutyCodeCheckIn`.
- NavShell (462 سطراً): رأس حي فقط (شارة حية، محدد المنافسة، ساعة، حالة سحابية، تبديل ثيم، i18n) + شريط 7 تبويبات. **يحمل هوية LWAS مكتوبة جامدة** (`NavShell.tsx:178,184,359-366`) و`dir="rtl"` جامدة داخلياً (`:157` — خطأ كامن في FR/EN).

## 3. جرد الشاشات/مساحات العمل

- **ال بوابة العامة:** LwasOfficialPortal (1,056) + LiveResultsTicker + CompetitionsEventsPage + DutyCodeCheckIn.
- **حساب الرابطة:** LeagueGate → LeagueExecutiveSuite (2,871) بـ **13 تبويباً فرعياً** (overview/events/competitions/planning/competitions-bureau/clubs_athletes/judges/reports/identity/records/announcements/roles_audit/recycle_bin) + مكتبي Planning (1,541) وCompetitions Bureau (1,987).
- **تبويبات أخرى:** sheets (DigitalCompetitionSheetsWorkspace 1,555)، entries (CompetitionEntriesAndResults 2,687)، coach (CoachRegistrationWizard 864)، admin (AdminGate→AdminPortal 3,260)، login + design-system (عبر URL فقط).
- **الميدان المستقل:** FieldSpaceEntry (729) على `/field` + SmartJudgeWorkspace كموزع («المهمة تصنع الواجهة»).
- **مساحات الحكام (كلها موصولة، صفر يتيمة):** HorizontalJumps 479 · VerticalJumps 453 · Throws 411 · FieldMode 408 · WindGauge 439 · TrackCourse 389 · CompetitionSecretary 472 · SmartJudgeDashboard 663 · JudgesManagementOffice 1,269 + StartPhoneView 583 · FinishPhoneView 984 · JudgePhoneView 1,434 · ChambreDappelView 931 · CheckpointJudgeView 510 · PassageMonitoringDashboard 514 · ManualTimingConsole 821 · LaneTapTimingDeck 705.
- سجل التحويل workspace→UI: `services/workspaceRegistry.ts` (13 WorkspaceKey).

## 4. طبقة البيانات

- **idbCompat.ts** (190): طبقة موحدة probe-then-bump فوق `athletics_competition_db_v1` — وُجدت لأن 4 خدمات فتحت نفس IDB بإصدارات متضاربة 1..4 وعلّقت بعضها صامتاً. أي تعديل مخزن V2 يجب أن يحافظ على هذا الانضباط.
- **IndexedDB:** athleteClubStorage (409، عداؤون/أندية/fئات) · coachWorkflowService (529) · fieldEventService (606) · checkpointStorage (530، مرور/مخالفات/حكام) · courseDesignerService (570) · archiveService · recycleBinService (486) · devicePurgeArchiveService (635) · syncQueueService (472، طابور دائم + ترحيل طابور شبحي LS).
- **localStorage (≈30 مفتاحاً):** competitionsService (1,097 — `pfp_national_competitions_v2`) · eventsService (511) · judgesAssignmentService (1,141) · digitalResultSheetsService (1,174) · chiefJudgeControlService (470) · planningBureauService (527) · lwasService (584) · portalAuthService (1,056) · licenseManager (1,067) · securityService (693) …
- **Supabase:** client + 6 مهاجرات SQL (مخطط كامل: leagues/clubs/athletes/competitions/results/licenses/audit_logs + sync journal + league accounts) + api/index.js (Vercel serverless) + server/*.js (sync/licensing/leagueAuth ~2,000 سطر).
- **المزامنة (5 طبقات في networkService 949):** WS relay (`VITE_RELAY_WS_URL`) → BroadcastChannel → WebRTC/PeerJS (STUN/TURN عام) → **MQTT عام `broker.emqx.io`** → SSE/HTTP. + syncQueueService بطابور دائم وإقرار خادمي وإعادة تشغيل فجوات.
- **مصدر الحقيقة الفعلي:** المنافسات=competitionsService، العداؤون/الأندية=athleteClubStorage (عبر athleteStore)، الحكام/التعيينات=judgesAssignmentService. **النتائج موزعة على 5 محركات** (fieldEvent، chiefJudgeControl، smartJudgeWorkspace، competitionEntries، digitalSheets) وتوحّد فقط في طبقة الحياة/التدقيق — **أخطر انقسام في V2**.

## 5. البيانات الافتراضية (حرِج — القاعدة الذهبية للإعادة البناء)

### (أ) مرجعية مقبولة (تُبقى، يُعاد تعريفها كمرجع ثابت)
- `disciplinesSeedService.ts:47` كتالوج التخصصات الرسمي (619 سطراً).
- محرك الفئات، أسماء الأدوار/المسارات، أصوات المسدس، مكتبة الأدوار.

### (ب) بذور تشغيلية يجب إزالتها كلياً
| الموقع | ما يبذره |
|---|---|
| `App.tsx:67-72` | `DEFAULT_RUNNERS` — 4 عدائين وهميين يصبحون سباقاً حياً ويتخزنون في `photo_finish_runners` |
| `App.tsx:74-112` | `DEFAULT_HEATS` — 3 أشواط وهمية → `photo_finish_heats_v3` |
| `App.tsx:384-405` | منافسة عدو ريفي افتراضية `comp_cc_default` تكتب في **IndexedDB** |
| `App.tsx:257` | اسم رابطة جامد |
| `stores/athleteStore.ts:7-12,152-155` | تكرار DEFAULT_RUNNERS + عداء placeholder |
| `competitionEntriesService.ts:45+` | `DEFAULT_ENTRIES` — 20 مشاركة بأداء وهمي وتواقيع |
| `competitionsService.ts:93-260,465-470,726-733` | 4 منافسات وطنية وهمية **تُبذر تلقائياً** في LS عند الفراغ |
| `judgesAssignmentService.ts:174-268` | 7 حكام وهميين بأرقام رخص + تعيينات بأكواد `DUTY-*` |
| `smartJudgeWorkspaceService.ts:69-230,346-348` | بذور عدائي وثب/رمي تُحقن عند فتح أي مساحة خارج المستقل |
| `coachWorkflowService.ts:19-62,64-109` | 3 مدربين **بأكواد PIN** + تسجيلات وهمية |
| `fieldEventService.ts:14-181,188` | مسابقة وثب طويل بسلاسل محاولات كاملة وهمية |
| `competitionsBureauService.ts:1074+,155` | 100م بأرقام قياسية وهمية |
| `digitalResultSheetsService.ts:415-426` | ورقة 8 عدائين افتراضية |
| `lwasService.ts:84-240,451` | هوية LWAS جامدة (أسماء/هواتف) + 4 أخبار وهمية + أرقام قياسية وهمية + ترتيب أندية وهمي |
| `LeagueExecutiveSuite.tsx:231-305,474-478` | أندية OSA/MCS/WAH/WYR + عداؤون + 5 حكام بأكواد `CHIEF-SAIDA-*` + سجل تدقيق وهمي |
| `DutyCodeCheckIn.tsx:37-93,160-165` | **5 أكواد مهام سحرية** (`LIG31-7K4M-Q9TX`…) + قبول أي كود ≥6 حروف — **ثغرة أمنية حية** |
| `TrackCourseJudgeWorkspace.tsx:61-69` | 6 عدائين وهميين incl. استبعاد TR16.8 |
| `NavShell.tsx:178,184` | اسم/مكان منافسة افتراضي عند عدم وجود منافسة نشطة |
| `AdminPortal.tsx:2563-2566` | مسح «الرتباطات التجريبية» يحفظ سعيدة فقط — انحياز مستأجر جامد |

**قاعدة V2:** بذور (ب) تُحذف كلياً + **مهاجر تنظيف** يمسح مفاتيح LS القديمة (`pfp_national_competitions_v2`، `photo_finish_heats_v3`، `photo_finish_runners`، `pfp_judge_*`) من أجهزة التثبيتات القديمة. كل شاشة تحصل على EmptyState مع زر «إضافة أول سجل».

## 6. المصادقة والتراخيص (ما يجب الحفاظ عليه حرفياً)

**4 أنظمة مصادقة:** portalAuth (sessions موقعة عبر server scrypt) · Supabase auth/RBAC · AdminGate (server-only، timing-safe، lockout) · DutyCode check-in (ضعيف — يُغلق في V2).

**التراخيص — مناطق محظور لمسها:**
1. المفتاح العمومي المثبت حرفياً: `DEFAULT_LICENSE_PUBLIC_KEY = 'QKXMTkpN9uC57U/O4G+N/9pUHyS3AgFOvrupynA3vWo='` (`securityService.ts:25`) + مسارات الاستيراد/الاشتقاق (`securityService.ts:24-70`).
2. تنسيق PFP1 (checksum 27 حرفاً) وتحليل PFP2 (`licenseManager.ts:216`) وقسائم TRF1 (`:510-513`).
3. `REVOKED_STATIC_CODE_HASHES` — 4 أكواد مسحوبة كـ SHA-256 (`licenseManager.ts:55-60`) و`BUILTIN_AUTHORIZED_LICENSES = []`.
4. مفاتيح LS: `pf_device_id_v2`، `pf_active_license_v2`، `pf_revocation_ledger_v2`، دفاتر الصادر `pf_admin_portal_master_ledger_v2`/`pf_admin_license_ledger`.
5. عقد الخادم: `/api/licensing/*`، `/api/public-key` (`api/index.js:52-54`) + `LICENSE_PRIVATE_KEY_BASE64` server-only.
6. تجربة 7 أيام من أول تشغيل (`pf_app_first_installed_at_v3`) وpaywall.

## 7. دورة حياة النتائج

`types/resultsLifecycle.ts` (160): 6 مراحل قانونية (draft→in_progress→awaiting_certification→official_certified→published + rejected) + جدول ~24 حالة أصلية + مصفوفة أدوار + سبب إلزامي ≥5 أحرف للرفض/الإعادة.
`resultsLifecycleService.ts` (385): adapters فوق المحركات — محركان مسجلان (field_event، xc_results)؛ **`bureau_discipline` و`digital_sheet` معلنان بلا adapters** — فجوة V2. التدقيق في `pfp_results_lifecycle_v1` (سقف 1,000)؛ publish يكتب ticker `pfp_certified_ticker_results` + بث RESULTS_CERTIFIED.

## 8. التوقيت وPhoto Finish

- الانطلاق: `handleFireGun` (App.tsx:656-681) بWebAudio + ساعة 10ms + ON_MARKS/SET broadcast؛ الاستدعاء يدوي (`false_start`) — **لا كاشف انطلاق خاطئ آلي** (V2: إضافة detection من OpticalGateDetector).
- النهاية الكاميرية: FinishPhoneView (984) — HD@60fps + قفل exposure/focus/WB + OpticalGateDetector (342) بمسح فرق بكسل 3 أحزمة + **زمن تقاطع مُستوفى** (`interpolatedCrossMs`).
- Slit-scan: `slitScanEngine.ts` (407) — canvas 4000×720، عمود 2px/frame، جدول x↔time، علامة `[DEMO/SYNTHETIC]` على الشريط الاصطناعي. Burst backup: `burstCaptureService.ts` (348). Viewer: PhotoFinishViewer (864) + شهادات (certificateExporter 538).
- يدوي: ManualTimingConsole (821) + LaneTapTimingDeck (705) + manualTimingService.
- العدو الريفي: checkpointStorage + passageSyncEngine (461، offline-first) + crossCountryResultEngine + courseDesigner (QR موقعة Ed25519) + QrScannerModal (jsQR).
- **مستهلكو getUserMedia الثلاثة:** FinishPhoneView، CheckpointJudgeView، QrScannerModal.

## 9. حالة نظام التصميم

- Tailwind 4 عبر `@import "tailwindcss"`؛ dark عبر `@custom-variant dark (&:where(.dark, .dark *))`؛ ثيم sunlight بعالي التباين للميدان.
- **1,901 لوناً hex جامداً** في .tsx (أعلى: LeagueExecutiveSuite 264، CompetitionsBureau 143، PlanningBureau 125) — يجب توكيدها.
- الخطوط: IBM Plex Sans Arabic عبر `local()` فقط (بلا ملفات خطوط!) + Barlow Condensed للعناوين الرياضية + Chakra Petch للأرقام.
- RTL: `index.html` ar/rtl + i18nService يضبط lang/dir لكل لغة — لكن NavShell يكسرها بdir جامد.
- الثيم بلا store — state محلي في NavShell (دورة dark→sunlight→light)؛ كتلة تجاوزات sunlight ~320 سطراً مكررة للعمل التوكيدي.

## 10. المكونات

- **لا shadcn/Radix** — Kit خاص: `src/components/design-system/` (23 ملفاً، 2,412 سطراً): Button/Input/Select/**Table عام (Column<T>)**/Modal/Drawer/**Toast+toastService**/**confirmService**/**GlobalDialogsHost**/Badge/StatusPill/RankBadge/StatsCard/**EmptyState**/Tabs/Timeline/Stepper/PageHeader…
- مكونات مشتركة: Header، NavShell، ErrorBoundary، PwaInstallButton، QrScannerModal، ArchiveModal، PhotoFinishViewer، ResultsPodium، OfficialFederationHeader…
- الحالة: Zustand واحد + LeagueContext + ~70 خدمة singleton بsubscribe().
- toast/confirm: 20 ملفاً مستخدماً (أعلى: GlobalDialogsHost 10، AdminPortal 8).

## 11. الاختبارات وCI

- Vitest 5 (60 ملفاً، **527 اختباراً**، 212 describe) + `tsc --noEmit` = **صفر أخطاء** (تحقق مرتين).
- CI واحدة: secret-scan على index → npm ci → tsc → vitest → build → dist verify → **فحص تسريب أسرار بعد البناء** (يحجب PFP2-…).
- **لا ESLint/Prettier إطلاقاً** — فجوة V2.

## 12. خريطة المخاطر (مرتبة)

1. **App.tsx محرك السباق** (1,651): حالة الأدوار/الأشواط/الساعة + 15+ معالج بث + paywall + شجرة العرض في مكون واحد؛ DEFAULT_RUNNERS معرفة مرتين (App.tsx:67 وathleteStore.ts:7). → استخراج race/session store.
2. **انقسام استمرارية ثلاثي** (LS 30 مفتاحاً + IDB 4+ مخازن + Supabase) وبذور مكتوبة داخل التخزين → تثبيتات قديمة ستبقى تحمل بيانات وهمية دون مهاجر تنظيف.
3. **خطر ترقية IDB**: أي تعديل مخازن يجب أن يمر عبر idbCompat probe-then-bump وإلا عاد التعليق الصامت.
4. **هشاشة توافق التراخيص**: المفتاح المثبت + التنسيقات + الهاشات + مفاتيح LS — كلها يجب أن تنجو حرفياً؛ التدوير يكسر الأكواد الصادرة سابقاً.
5. **تجزئة المصادقة (4 أنظمة)** + دخول ميداني ضعيف (أي كود ≥6 حروف) → توحيد على portalAuth وإغلاق fallback.
6. **خلط UI+بيانات**: LeagueExecutiveSuite/Bureau workspaces تحمل بذور useState ومنطقاً معاً؛ النتائج على 5 محركات بلا SSOT فعلي.
7. **هوية مستأجر جامدة** (LWAS Saïda في 4 مواضع) → تعميم من إعدادات الرابطة.
8. **حزمة شبكة 5 طبقات** مع MQTT/TURN عامة و3 تنفيذات relay موازية (vite plugin / relay-server / api) → خطر انزياح البروتوكول.
9. **دقة التوقيت** مرهونة بfps الكاميرا وقفل exposure وساعة 10ms — لا تضحى مقابل جمال.
10. **فجوات أدوات**: لا ESLint؛ sw.js مثبت على `v1.0.0` (خطر كاش قديم بعد كل نشر)؛ suite بطيء (45s timeouts).

---

## خطة المراحل (V2) — الربط بالتدقيق

| المرحلة | النطاق | يبني على |
|---|---|---|
| 1 Design System | توكيد اللوحة الجديدة (كحلي/أخضر/برتقالي)، Dark Mode tokens، خطوط ذاتية، RTL أدوات، إصلاح dir جامد | §9، §10 |
| 2 App Shell | NavShell جديد بلا هوية جامدة، محدد المنافسة، مركز إشعارات، حالة اتصال، EmptyState موحد | §2، §9 |
| 3 Data Architecture | مصدر وحيد للمنافسات/الأندية/العدائين، مهاجر تنظيف LS، إلغاء كل بذور (ب)، أنماط RLS للـ Supabase | §4، §5 |
| 4 League Portal | لوحة قيادة بأرقام حقيقية صفرية، أندية/عداؤون/منافسات/مكتب من CRUD حقيقي | §3، §4 |
| 5 Judges & Assignments | حذف الأكواد السحرية، توجيه أدق، إنشاء مهام حقيقية + QR | §5، §6 |
| 6 Field Operations | مساحات الميدان على البيانات المركزية، بلا بذور حقن | §8 |
| 7 Real-Time Sync | تقليص الطبقات، إغلاق MQTT العام كافتراضي، لوحة مراقبة أجهزة | §4، §12-8 |
| 8 Results & Archive | adapters للنوعين الفجوتين، اعتماد/نشر/أرشفة موحدة | §7 |
| 9 Security & Licensing | تجميد مناطق (6) في وحدة مجمدة + اختبارات توافق، RBAC، تدقيق | §6 |
| 10 Testing & Production | ESLint، إصدار SW ديناميكي، اختبارات القبول الـ21، نشر | §11، §12 |

**المخرجات المطلوبة لكل مرحلة:** تنفيذ فعلي + تحقق (tsc/vitest/build/browser) + كوميت مستقل + دفع.

**النسخة الاحتياطية:** وسم `v2.0.0-backup-main` على `3f56999` — نقطة الرجوع قبل أي ترحيل.
