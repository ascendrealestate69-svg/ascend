# فهرسة جوجل الأوتوماتيك

الـ workflow اللي اسمه **Google indexing** بيشتغل لوحده كل يوم الساعة 7:17 الصبح بتوقيت القاهرة، وكمان بعد كل مرة الموقع يتبني. مش محتاج متصفح ولا كمبيوتر مفتوح، وبيعمل الحاجات دي:

1. بيبعت الـ sitemaps لجوجل تاني من خلال Search Console API، فجوجل بيعرف على طول بالصفحات الجديدة والمتعدلة.
2. بيكشف على حالة فهرسة كل صفحة في الـ sitemap باستخدام URL Inspection API. الحد 2,000 فحص في اليوم، والسكربت بيعمل لحد 600 في المرة الواحدة.
3. بيحفظ النتايج في المستودع:
   - `index-status.json`: حالة كل لينك، يعني متفهرس ولا لأ، والسبب، وآخر زيارة لجوجل.
   - `index-todo.txt`: اللينكات اللي لسه مش متفهرسة.
   - ملخص بالأرقام في صفحة الـ run على GitHub Actions.

إخطار Bing وYandex شغال لوحده من قبل كده من خلال IndexNow.

> جوجل مش بيسمح بزرار «Request indexing» من خلال API للصفحات العادية. الـ Indexing API مخصص لإعلانات الوظايف والبث المباشر بس. عشان كده الزرار ده فاضل يدوي، والـ workflow بيطلعلك في `index-todo.txt` اللينكات اللي محتاجاه بالظبط.

## الدخول على جوجل (من غير أي مفتاح محفوظ)

الـ workflow بيدخل على جوجل بطريقة **Workload Identity Federation**: GitHub بيثبت لجوجل إن التشغيل جاي من المستودع ده بالذات، وجوجل بيديله تصريح مؤقت بيخلص لوحده بعد ساعة. مفيش ملف JSON ولا secret محفوظ في أي حتة.

الإعداد اللي اتعمل (مرة واحدة):

- Project في Google Cloud: `ascend-seo-517322` (رقمه `55888038945`)، وفيه Google Search Console API وIAM Credentials API وSecurity Token Service API شغالين.
- Service account اسمه `ascend-indexing@ascend-seo-517322.iam.gserviceaccount.com`.
- مجموعة اسمها `github` وفيها ربط اسمه `ascend-repo` مع `https://token.actions.githubusercontent.com`، ومش بيقبل غير المستودع `ascendrealestate69-svg/ascend`.
- المستودع ده بس مسموحله يستخدم الـ service account (صلاحية Workload Identity User).
- الـ service account مضاف في Search Console على `sc-domain:ascendrealestates.com` بصلاحية **Full**. ده الشرط الوحيد اللي من غيره الفحص بيرجع «No access».

لو حبيت تشغله بإيدك: **Actions → Google indexing → Run workflow**.
