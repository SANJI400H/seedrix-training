# Arabic text waiting for review

**Not yet checked by a native speaker.** New or changed Arabic text is listed here with its English. Correct it in `messages/ar.json`, then tick it off.

## Phase 1: payment page and payment link message

| Checked | Key | English | Arabic |
| --- | --- | --- | --- |
| [ ] | `paymentPage.payError` | Payment could not start. Please try again, or message us on WhatsApp. | تعذر بدء عملية الدفع. حاول مرة أخرى، أو راسلنا عبر واتساب. |
| [ ] | `paymentPage.notPayable` | This invoice can no longer be paid. Please message us on WhatsApp. | لم يعد بالإمكان دفع هذه الفاتورة. راسلنا عبر واتساب. |
| [ ] | `paymentPage.chooseMethod` | Choose how to pay | اختر طريقة الدفع |
| [ ] | `paymentPage.payAmount` | Pay AED {amount} | ادفع {amount} درهم |
| [ ] | `paymentPage.payOnlineTitle` | Pay online | الدفع عبر الإنترنت |
| [ ] | `paymentPage.bankTitle` | Pay by bank transfer | الدفع بالتحويل البنكي |
| [ ] | `paymentPage.bankOrTitle` | Or pay by bank transfer | أو ادفع بالتحويل البنكي |
| [ ] | `paymentPage.bankAccountName` | Account name | اسم الحساب |
| [ ] | `paymentPage.bankName` | Bank | البنك |
| [ ] | `paymentPage.bankIban` | IBAN | رقم الآيبان |
| [ ] | `paymentPage.bankReference` | Payment reference | مرجع الدفع |
| [ ] | `paymentPage.invoiceTitle` | Your invoice | فاتورتك |
| [ ] | `paymentPage.invoicePackage` | Package | الباقة |
| [ ] | `paymentPage.onlineUnavailable` | Online payment is not available right now. Please message us on WhatsApp. | الدفع عبر الإنترنت غير متاح حالياً. راسلنا عبر واتساب. |
| [ ] | `paymentPage.payWarning` | Pay only through this link or to the Seedrix LLC account on your invoice. Never pay cash or a personal account. | ادفع فقط عبر هذا الرابط أو إلى حساب Seedrix LLC المذكور في فاتورتك. لا تدفع نقداً أبداً ولا إلى حساب شخصي. |
| [ ] | `paymentPage.confirmingTitle` | We are confirming your payment | نحن نؤكد عملية الدفع |
| [ ] | `paymentPage.confirmingBody` | This usually takes less than a minute. This page updates by itself, so please do not pay again. | يستغرق ذلك عادةً أقل من دقيقة. تُحدَّث هذه الصفحة تلقائياً، لذا يرجى عدم الدفع مرة أخرى. |
| [ ] | `paymentPage.confirmingSlow` | This is taking longer than usual. If money left your account, please do not pay again. Message us on WhatsApp with your invoice number. | يستغرق التأكيد وقتاً أطول من المعتاد. إذا خُصم المبلغ من حسابك، فلا تدفع مرة أخرى. راسلنا عبر واتساب مع رقم الفاتورة. |
| [ ] | `paymentPage.confirmingRetry` | I did not finish paying. Go back to the invoice. | لم أُكمل الدفع. العودة إلى الفاتورة. |
| [ ] | `invoiceMessage.hello` | Hello {name}, | مرحباً {name}، |
| [ ] | `invoiceMessage.billIntro` | Here is your Seedrix Learning invoice {number}. | هذه فاتورتك من سيدركس للتعلّم رقم {number}. |
| [ ] | `invoiceMessage.student` | Student: {student} | الطالب: {student} |
| [ ] | `invoiceMessage.package` | Package: {package} | الباقة: {package} |
| [ ] | `invoiceMessage.amount` | Amount to pay: AED {amount} | المبلغ المطلوب: {amount} درهم |
| [ ] | `invoiceMessage.payHere` | See your invoice and how to pay: | اطّلع على فاتورتك وطريقة الدفع: |
| [ ] | `invoiceMessage.warning` | Pay only through this link or to the Seedrix LLC account on your invoice. Never pay cash or a personal account. | ادفع فقط عبر هذا الرابط أو إلى حساب Seedrix LLC المذكور في فاتورتك. لا تدفع نقداً أبداً ولا إلى حساب شخصي. |
| [ ] | `invoiceMessage.receiptIntro` | Thank you for your payment of AED {amount}. Your receipt {number}: | شكراً لك على دفع {amount} درهم. إيصالك رقم {number}: |
| [ ] | `invoiceMessage.subjectBill` | Invoice {number} | {company} | فاتورة {number} | {company} |
| [ ] | `invoiceMessage.subjectReceipt` | Receipt {number} | {company} | إيصال {number} | {company} |
| [ ] | `invoiceMessage.attached` | The invoice is attached as a PDF. | الفاتورة مرفقة بصيغة PDF. |
| [ ] | `invoiceMessage.button` | View invoice and pay | عرض الفاتورة والدفع |
| [ ] | `invoiceMessage.buttonReceipt` | View receipt | عرض الإيصال |

## Bank transfer only wording (until a payment gateway is approved)

| Checked | Key | English | Arabic |
| --- | --- | --- | --- |
| [ ] | `meta.pricingDescription` | Published prices: online private classes from AED 1,200 a month, home tutoring from AED 1,800 a month in any emirate, IELTS and TOEFL online AED 1,500. Pay by bank transfer against an official invoice. | أسعار منشورة: حصص خاصة أونلاين من 1,200 درهم شهرياً، ومدرّس في المنزل من 1,800 درهم شهرياً في أي إمارة، وآيلتس وتوفل أونلاين 1,500 درهم. الدفع بتحويل بنكي مقابل فاتورة رسمية. |
| [ ] | `meta.paymentDescription` | Pay your Seedrix invoice by bank transfer. Every payment is matched to an official Seedrix invoice. We do not accept cash. | ادفع فاتورة سيدركس بتحويل بنكي. تُطابق كل عملية دفع بفاتورة رسمية من سيدركس. لا نقبل النقد. |
| [ ] | `why.payBody` | Bank transfer to the Seedrix LLC account, never cash. Every payment is confirmed by an official Seedrix invoice. | تحويل بنكي إلى حساب Seedrix LLC، وليس نقداً أبداً. تُؤكد كل عملية دفع بفاتورة رسمية من سيدركس. |
| [ ] | `faq.a5` | Bank transfer to the Seedrix LLC account on your invoice. Seedrix does not accept cash. Every payment is confirmed by an official Seedrix invoice. | تحويل بنكي إلى حساب Seedrix LLC المذكور في فاتورتك. لا تقبل سيدركس الدفع النقدي. تُؤكد كل عملية دفع بفاتورة رسمية من سيدركس. |
| [ ] | `areas.sharedFaqPayA` | By bank transfer to the Seedrix LLC account, always against an official Seedrix invoice. We never take cash. | بتحويل بنكي إلى حساب Seedrix LLC، دائماً مقابل فاتورة رسمية من سيدركس. لا نقبل النقد أبداً. |
| [ ] | `llms.factPayment` | Payment by bank transfer against an official invoice; no cash. | الدفع بتحويل بنكي مقابل فاتورة رسمية؛ دون نقد. |
| [ ] | `pricingPage.intro` | What you see is what you pay. Every package starts with a 10-minute call so we can match the right teacher. Special educational support, shadow teaching and corporate training are quoted individually. | ما تراه هو ما تدفعه. تبدأ كل باقة بمكالمة 10 دقائق لنطابق المدرّس المناسب. الدعم التعليمي الخاص ومعلم الظل وتدريب الشركات تُسعَّر بشكل فردي. |
| [ ] | `pricingPage.onlineBody` | One-to-one online classes with a vetted tutor, anywhere in the UAE. Register and a consultant sends your invoice and schedules your first class. | حصص فردية أونلاين مع مدرّس تم التحقق منه، في أي مكان في الإمارات. سجّل ويرسل لك مستشار الفاتورة ويحدد موعد حصتك الأولى. |
| [ ] | `paymentPage.intro` | Payment is by bank transfer against an official Seedrix invoice. Find your invoice here, or register and we will send you one. | الدفع بتحويل بنكي مقابل فاتورة رسمية من سيدركس. ابحث عن فاتورتك هنا، أو سجّل وسنرسل لك فاتورة. |
| [ ] | `paymentPage.noCash` | Seedrix does not accept cash. All payments are made by bank transfer to the Seedrix LLC account, and are confirmed by an official Seedrix invoice. | لا تقبل سيدركس الدفع النقدي. تتم جميع المدفوعات بتحويل بنكي إلى حساب Seedrix LLC، ويتم تأكيدها بفاتورة رسمية من سيدركس. |
| [ ] | `paymentPage.requestTitle` | No invoice yet? | ليس لديك فاتورة بعد؟ |
| [ ] | `paymentPage.requestBody` | Register and a consultant calls you, agrees the package and sends your official invoice with the bank details. | سجّل ويتصل بك مستشار للاتفاق على الباقة ويرسل لك فاتورتك الرسمية مع بيانات الحساب البنكي. |
| [ ] | `paymentPage.requestCta` | Register now | سجّل الآن |
| [ ] | `serviceDetail.test-prep.faq3a` | Register and a consultant sends your invoice and schedules your first class; tell us your exam date and the plan fits around it. | سجّل ويرسل لك مستشار الفاتورة ويحدد موعد حصتك الأولى؛ أخبرنا بموعد اختبارك لتناسبه الخطة. |
| [ ] | `serviceDetail.online-home-tutoring.faq3a` | One-to-one live video classes at times you agree with the tutor. Register and a consultant sends your invoice and schedules the first class. | حصص فردية مباشرة بالفيديو في أوقات تتفق عليها مع المدرّس. سجّل ويرسل لك مستشار الفاتورة ويحدد موعد الحصة الأولى. |

## Parents' class confirmation page

| Checked | Key | English | Arabic |
| --- | --- | --- | --- |
| [ ] | `classesPage.title` | Your classes | حصصك |
| [ ] | `classesPage.metaTitle` | Confirm classes | Seedrix Learning | تأكيد الحصص | سيدركس للتعلّم |
| [ ] | `classesPage.loading` | Opening your classes... | جارٍ فتح الحصص... |
| [ ] | `classesPage.closedTitle` | This link is not open | هذا الرابط غير متاح |
| [ ] | `classesPage.closed` | It may have expired or been replaced by a newer one. Ask us for a new link. | ربما انتهت صلاحيته أو استُبدل برابط أحدث. اطلب منا رابطاً جديداً. |
| [ ] | `classesPage.whatsapp` | Message us on WhatsApp | راسلنا على واتساب |
| [ ] | `classesPage.intro` | Please check each class below. Confirm it if it took place, or tell us if something is wrong. | يرجى مراجعة كل حصة أدناه. أكّدها إذا تمت، أو أخبرنا إذا كان هناك خطأ. |
| [ ] | `classesPage.used` | {used} of {total} classes used, {left} left | تم استخدام {used} من {total} حصة، وتبقّى {left} |
| [ ] | `classesPage.usedOnly` | {used} classes used | عدد الحصص المستخدمة: {used} |
| [ ] | `classesPage.minutes` | {n} minutes | {n} دقيقة |
| [ ] | `classesPage.mode_home` | At home | في المنزل |
| [ ] | `classesPage.mode_online` | Online | أونلاين |
| [ ] | `classesPage.mode_centre` | At the centre | في المركز |
| [ ] | `classesPage.status_planned` | Planned | مُجدولة |
| [ ] | `classesPage.status_done` | Waiting for you | بانتظار تأكيدك |
| [ ] | `classesPage.status_confirmed` | Confirmed | مؤكدة |
| [ ] | `classesPage.status_disputed` | You told us something is wrong | أبلغتنا بوجود خطأ |
| [ ] | `classesPage.status_client_cancelled` | Cancelled by you | أُلغيت من طرفك |
| [ ] | `classesPage.status_teacher_cancelled` | Cancelled by the teacher | ألغاها المدرّس |
| [ ] | `classesPage.status_no_show` | Student did not attend | لم يحضر الطالب |
| [ ] | `classesPage.confirm` | It took place | تمت الحصة |
| [ ] | `classesPage.dispute` | Something is wrong | هناك خطأ |
| [ ] | `classesPage.what` | What is wrong? | ما الخطأ؟ |
| [ ] | `classesPage.send` | Send | إرسال |
| [ ] | `classesPage.cancel` | Go back | رجوع |
| [ ] | `classesPage.saving` | Saving... | جارٍ الحفظ... |
| [ ] | `classesPage.failed` | This was not saved. Check your connection and try again. | لم يتم الحفظ. تحقق من الاتصال وحاول مرة أخرى. |
| [ ] | `classesPage.empty` | No classes are recorded yet. | لا توجد حصص مسجّلة بعد. |
| [ ] | `classesPage.confirmedDone` | Class confirmed. Thank you. | تم تأكيد الحصة. شكراً لك. |
| [ ] | `classesPage.disputedDone` | Thank you. We will contact you about this class. | شكراً لك. سنتواصل معك بخصوص هذه الحصة. |
| [ ] | `classesPage.private` | This page shows only this course. Do not share the link. | تعرض هذه الصفحة هذه الدورة فقط. يرجى عدم مشاركة الرابط. |
| [ ] | `classesPage.message` | Hello, please check and confirm your classes with Seedrix Learning: {url} The link is only for you. | مرحباً، يرجى مراجعة حصصكم مع سيدركس للتعلّم وتأكيدها: {url} الرابط خاص بكم فقط. |

## Phase 4: online forms

This text is in `lib/onboarding/fields.ts`. The English is a working draft too: the owner will supply the final wording. Change `TERMS_VERSION` in `lib/onboarding/schema.ts` each time a statement people agree to changes.

| Checked | English | Arabic |
| --- | --- | --- |
| [ ] | Who is filling in this form? | من يملأ هذا النموذج؟ |
| [ ] | If the student is under 18, a parent or guardian must fill it in. | إذا كان عمر الطالب أقل من 18 عاماً، يجب أن يملأه ولي الأمر. |
| [ ] | Parent or guardian | ولي الأمر |
| [ ] | I am the student and I am 18 or older | أنا الطالب وعمري 18 عاماً أو أكثر |
| [ ] | Seedrix may send me news and offers on WhatsApp or by email. This is optional, and I can stop it at any time. | يمكن لسيدركس أن ترسل لي الأخبار والعروض عبر واتساب أو البريد الإلكتروني. هذا اختياري ويمكنني إيقافه في أي وقت. |
| [ ] | Permit expiry date | تاريخ انتهاء التصريح |
| [ ] | Student details | بيانات الطالب |
| [ ] | Tell us about the student so the teacher can prepare. It takes about 3 minutes. | أخبرونا عن الطالب حتى يستعد المعلم. يستغرق النموذج حوالي 3 دقائق. |
| [ ] | Your documents | مستنداتك |
| [ ] | Send a PDF or a clear photo of each one, up to 4 MB. Only the owner and admins of Seedrix can open them. You can also send them later. | أرسل ملف PDF أو صورة واضحة لكل مستند، بحد أقصى 4 ميغابايت. لا يمكن فتحها إلا لمالك سيدركس والإداريين. يمكنك أيضاً إرسالها لاحقاً. |
| [ ] | Emirates ID | الهوية الإماراتية |
| [ ] | Teaching permit | تصريح التدريس |
| [ ] | Good conduct certificate | شهادة حسن السيرة والسلوك |
| [ ] | Received. Choose another file to replace it. | تم الاستلام. اختر ملفاً آخر لاستبداله. |
| [ ] | Uploading… | جارٍ الرفع… |
| [ ] | Use a PDF, JPG or PNG file. | استخدم ملف PDF أو JPG أو PNG. |
| [ ] | This file is over 4 MB. | حجم الملف أكبر من 4 ميغابايت. |
| [ ] | The file was not saved. Please try again. | لم يتم حفظ الملف. يرجى المحاولة مرة أخرى. |
| [ ] | A parent or guardian must fill in this form for anyone under 18, or for someone else | يجب أن يملأ ولي الأمر هذا النموذج لمن هو دون 18 عاماً أو نيابة عن شخص آخر |
| [ ] | Please give your date of birth, so we know you are 18 or older | يرجى إدخال تاريخ ميلادك لنتأكد أن عمرك 18 عاماً أو أكثر |
| [ ] | Please fill in the student's details for Seedrix Learning: | يرجى تعبئة بيانات الطالب لدى سيدركس للتعلّم: |

## Phase 5: renewals and pricing

| Checked | Key | English | Arabic |
| --- | --- | --- | --- |
| [ ] | `renewal.message` | Hello, this is Seedrix Learning. {used} of your {total} classes are used. Would you like to continue with the same teacher? Reply here and we will arrange the next classes. | مرحباً، معكم سيدركس للتعلّم. تم استخدام {used} من أصل {total} حصة. هل ترغبون في الاستمرار مع المعلم نفسه؟ ردوا هنا وسنرتب الحصص القادمة. |
| [ ] | `renewal.finished` | Hello, this is Seedrix Learning. Your course has finished. Would you like to continue with the same teacher? Reply here and we will arrange the next classes. | مرحباً، معكم سيدركس للتعلّم. انتهت دورتكم. هل ترغبون في الاستمرار مع المعلم نفسه؟ ردوا هنا وسنرتب الحصص القادمة. |
| [ ] | `areas.fujairah.faq1a` | Yes, online across Fujairah, and at home where a tutor covers your area. The consultant confirms availability on the first call. | نعم، أونلاين في جميع أنحاء الفجيرة، وفي المنزل حيث يغطي مدرّس منطقتك. يؤكد المستشار التوفر في المكالمة الأولى. |
