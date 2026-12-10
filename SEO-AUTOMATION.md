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

## التشغيل لأول مرة (مرة واحدة، حوالي 10 دقايق)

1. افتح https://console.cloud.google.com بنفس حساب جوجل اللي عليه Search Console، واعمل Project جديد باسم `ascend-seo`.
2. من **APIs & Services → Library** دوّر على **Google Search Console API** ودوس **Enable**.
3. من **IAM & Admin → Service Accounts → Create service account**، سمّيه `ascend-indexing` ودوس **Done**.
4. افتح الـ service account، وروح على **Keys → Add key → Create new key → JSON**. هينزل عندك ملف JSON. **ما تبعتهوش لحد ولا تحطه في شات.**
5. انسخ الإيميل بتاع الـ service account (شكله `ascend-indexing@….iam.gserviceaccount.com`). في Search Console افتح **Settings → Users and permissions → Add user**، وحط الإيميل ده بصلاحية **Full**.
6. في GitHub افتح المستودع، وروح على **Settings → Secrets and variables → Actions → New repository secret**:
   - Name: `GSC_SERVICE_ACCOUNT`
   - Secret: افتح ملف الـ JSON والصق محتواه كله.
7. من **Actions → Google indexing → Run workflow** شغّله أول مرة، وشوف الملخص.

من بعد كده هيشتغل لوحده كل يوم. لو الـ secret مش موجود، الـ workflow بيكتب تنبيه وبيقف من غير ما يعمل أي أخطاء.
