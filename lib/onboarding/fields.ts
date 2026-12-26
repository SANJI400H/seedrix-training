import type { FormKind } from "./schema";
import { EMIRATES } from "./schema";

type L = { en: string; ar: string };
export type FormField = {
  name: string;
  label: L;
  hint?: L;
  type?: "text" | "tel" | "email" | "date" | "area" | "select";
  options?: Array<{ value: string; label: L }>;
  required?: boolean;
  autoComplete?: string;
  ltr?: boolean;
};
export type Section = { title: L; intro?: L; fields: FormField[] };

const l = (en: string, ar: string): L => ({ en, ar });
const emirates = EMIRATES.map((e, i) => ({ value: e, label: l(e, ["دبي", "الشارقة", "عجمان", "أبوظبي", "العين", "أم القيوين", "رأس الخيمة", "الفجيرة"][i]) }));

export const STUDENT_FIELDS: FormField[] = [
  { name: "name", label: l("Student's full name", "اسم الطالب الكامل"), required: true },
  { name: "date_of_birth", label: l("Date of birth", "تاريخ الميلاد"), type: "date" },
  { name: "grade", label: l("Grade, or \"adult\"", "الصف، أو \"بالغ\""), required: true },
  { name: "school", label: l("School", "المدرسة") },
  {
    name: "curriculum", label: l("Curriculum", "المنهج"), type: "select",
    options: [
      { value: "ministry", label: l("Ministry (UAE)", "وزاري (الإمارات)") }, { value: "american", label: l("American", "أمريكي") },
      { value: "british", label: l("British", "بريطاني") }, { value: "ib", label: l("IB", "البكالوريا الدولية") },
      { value: "indian", label: l("Indian", "هندي") }, { value: "other", label: l("Other", "أخرى") },
    ],
  },
  { name: "subjects", label: l("Subjects needed", "المواد المطلوبة"), required: true },
  {
    name: "delivery_mode", label: l("Where should classes be?", "أين تفضّلون الحصص؟"), type: "select", required: true,
    options: [{ value: "home", label: l("At home", "في المنزل") }, { value: "online", label: l("Online", "عن بُعد") }, { value: "centre", label: l("At the centre", "في المركز") }],
  },
  { name: "schedule", label: l("Best days and times", "الأيام والأوقات المناسبة") },
  { name: "goal", label: l("What would you like to achieve?", "ما الهدف من الدروس؟"), type: "area" },
  { name: "learning_needs", label: l("Learning needs or medical notes the teacher must know", "احتياجات تعليمية أو ملاحظات صحية يجب أن يعرفها المعلم"), hint: l("Optional. Share only what the teacher needs.", "اختياري. اكتبوا ما يحتاج المعلم إلى معرفته فقط."), type: "area" },
];

const ROLE: FormField = {
  name: "submitter_role", label: l("Who is filling in this form?", "من يملأ هذا النموذج؟"), type: "select", required: true,
  hint: l("If the student is under 18, a parent or guardian must fill it in.", "إذا كان عمر الطالب أقل من 18 عاماً، يجب أن يملأه ولي الأمر."),
  options: [{ value: "guardian", label: l("Parent or guardian", "ولي الأمر") }, { value: "learner", label: l("I am the student and I am 18 or older", "أنا الطالب وعمري 18 عاماً أو أكثر") }],
};
const EMERGENCY: FormField = { name: "emergency_contact", label: l("Emergency contact: name and number", "جهة اتصال للطوارئ: الاسم والرقم"), required: true };
/** Optional, separate from the agreement, and off until the person ticks it. */
export const MARKETING = l("Seedrix may send me news and offers on WhatsApp or by email. This is optional, and I can stop it at any time.", "يمكن لسيدركس أن ترسل لي الأخبار والعروض عبر واتساب أو البريد الإلكتروني. هذا اختياري ويمكنني إيقافه في أي وقت.");

export const SECTIONS: Record<FormKind, Section[]> = {
  client: [
    {
      title: l("Parent or adult learner", "ولي الأمر أو المتعلّم البالغ"),
      fields: [
        ROLE,
        { name: "name", label: l("Full name", "الاسم الكامل"), required: true, autoComplete: "name" },
        { name: "phone", label: l("Mobile number", "رقم الهاتف"), type: "tel", required: true, autoComplete: "tel", ltr: true },
        { name: "whatsapp", label: l("WhatsApp, if different", "رقم واتساب إن كان مختلفاً"), type: "tel", ltr: true },
        { name: "email", label: l("Email", "البريد الإلكتروني"), type: "email", autoComplete: "email", ltr: true },
        { name: "preferred_language", label: l("Preferred language", "لغة التواصل"), type: "select", required: true, options: [{ value: "Arabic", label: l("Arabic", "العربية") }, { value: "English", label: l("English", "الإنجليزية") }] },
        { name: "emirate", label: l("Emirate", "الإمارة"), type: "select", required: true, options: emirates },
        { name: "area", label: l("Area", "المنطقة") },
        { name: "address", label: l("Address for home classes", "العنوان للحصص المنزلية"), autoComplete: "street-address" },
        { name: "payer_names", label: l("Name on the bank account or card that will pay", "الاسم على الحساب البنكي أو البطاقة التي ستدفعون منها"), hint: l("Just the name, so we can recognise your payment. Never send card numbers.", "الاسم فقط حتى نتعرّف على دفعتكم. لا ترسلوا أرقام البطاقات أبداً."), required: true },
        EMERGENCY,
      ],
    },
  ],
  student: [{ title: l("Parent or adult learner", "ولي الأمر أو المتعلّم البالغ"), fields: [ROLE, EMERGENCY] }],
  teacher: [
    {
      title: l("About you", "معلوماتك"),
      fields: [
        { name: "name", label: l("Full name, as on your ID", "الاسم الكامل كما في الهوية"), required: true, autoComplete: "name" },
        { name: "phone", label: l("Mobile number", "رقم الهاتف"), hint: l("Outside the UAE, start with + and the country code.", "خارج الإمارات، ابدأ بعلامة + ثم رمز الدولة."), type: "tel", required: true, autoComplete: "tel", ltr: true },
        { name: "email", label: l("Email", "البريد الإلكتروني"), type: "email", required: true, autoComplete: "email", ltr: true },
        { name: "nationality", label: l("Nationality", "الجنسية"), required: true },
        { name: "emirate", label: l("Emirate, or country if outside the UAE", "الإمارة، أو الدولة إن كنت خارج الإمارات"), required: true },
        { name: "areas", label: l("Areas you can travel to", "المناطق التي يمكنك الوصول إليها") },
        { name: "languages", label: l("Languages you speak", "اللغات التي تتحدثها"), required: true },
      ],
    },
    {
      title: l("Teaching", "التدريس"),
      fields: [
        { name: "subjects", label: l("Subjects you teach", "المواد التي تدرّسها"), required: true },
        { name: "grade_range", label: l("Grades you teach", "الصفوف التي تدرّسها"), required: true },
        { name: "curricula", label: l("Curricula", "المناهج"), hint: l("For example: Ministry, British, American", "مثال: وزاري، بريطاني، أمريكي") },
        { name: "delivery_modes", label: l("How do you teach?", "كيف تدرّس؟"), type: "select", required: true, options: [{ value: "Home", label: l("At the student's home", "في منزل الطالب") }, { value: "Online", label: l("Online", "عن بُعد") }, { value: "Home and online", label: l("Both", "كلاهما") }] },
        { name: "availability", label: l("Days and times you are free", "الأيام والأوقات المتاحة"), type: "area", required: true },
        { name: "qualifications", label: l("Degrees and certificates", "الشهادات والمؤهلات"), type: "area", required: true },
        { name: "experience", label: l("Teaching experience", "الخبرة في التدريس"), type: "area", required: true },
        { name: "permit", label: l("Teaching permit or licence, if you have one", "تصريح أو رخصة تدريس إن وجدت") },
        { name: "permit_expires_on", label: l("Permit expiry date", "تاريخ انتهاء التصريح"), type: "date" },
        { name: "references", label: l("Two references: name and phone", "مرجعان: الاسم ورقم الهاتف"), type: "area" },
        { name: "bio", label: l("A short introduction for parents", "نبذة قصيرة لأولياء الأمور"), type: "area" },
      ],
    },
    {
      title: l("Pay", "الأجر"),
      intro: l("Your pay is agreed in your contract after we review this form.", "يُتّفق على الأجر في العقد بعد مراجعة هذا النموذج."),
      fields: [
        { name: "expected_rate", label: l("Rate you would like (AED per hour or class)", "الأجر المطلوب (درهم للساعة أو الحصة)"), required: true },
        { name: "bank_name", label: l("Bank name", "اسم البنك"), hint: l("Optional now. We need it before your first payment.", "اختياري الآن. نحتاجه قبل أول دفعة.") },
        { name: "iban", label: l("IBAN, in your own name", "رقم الآيبان باسمك"), ltr: true },
      ],
    },
  ],
};

export const AGREEMENTS: Record<FormKind, Array<{ name: string; label: L }>> = {
  client: [
    { name: "agree_terms", label: l("I have read and accept the Terms and the Privacy Policy.", "قرأت الشروط وسياسة الخصوصية وأوافق عليها.") },
    { name: "agree_payment", label: l("I will pay only through a Seedrix payment link or to the Seedrix LLC bank account. I will not pay cash or pay a teacher or staff member personally.", "سأدفع فقط عبر رابط دفع من سيدركس أو إلى الحساب البنكي لشركة Seedrix LLC. لن أدفع نقداً أو إلى حساب شخصي لمعلم أو موظف.") },
    { name: "agree_guardian", label: l("I am the learner, or the parent or guardian of the students above, and Seedrix may share the details the teacher needs for the classes.", "أنا المتعلّم أو ولي أمر الطلاب المذكورين، ويمكن لسيدركس مشاركة التفاصيل التي يحتاجها المعلم للحصص.") },
  ],
  student: [
    { name: "agree_terms", label: l("I have read and accept the Terms and the Privacy Policy.", "قرأت الشروط وسياسة الخصوصية وأوافق عليها.") },
    { name: "agree_guardian", label: l("I am the learner, or the parent or guardian of the students above, and Seedrix may share the details the teacher needs for the classes.", "أنا المتعلّم أو ولي أمر الطلاب المذكورين، ويمكن لسيدركس مشاركة التفاصيل التي يحتاجها المعلم للحصص.") },
  ],
  teacher: [
    { name: "agree_true", label: l("The information above is true, and Seedrix may store it to review my application. I have read the Privacy Policy.", "المعلومات أعلاه صحيحة، ويمكن لسيدركس حفظها لمراجعة طلبي. وقد قرأت سياسة الخصوصية.") },
    { name: "agree_checks", label: l("Seedrix may check my ID, certificates and references, and ask for a police clearance certificate before I teach.", "يمكن لسيدركس التحقق من هويتي وشهاداتي والمراجع، وطلب شهادة حسن سيرة وسلوك قبل أن أبدأ التدريس.") },
    { name: "agree_payment", label: l("I will not take payment for Seedrix classes directly from a client. Seedrix pays me by bank transfer.", "لن أستلم أي مبلغ من العميل مباشرة مقابل حصص سيدركس. تدفع لي سيدركس عبر تحويل بنكي.") },
  ],
};

export const TEXT = {
  titleClient: l("Welcome to Seedrix Learning", "أهلاً بكم في سيدركس للتعلّم"),
  titleTeacher: l("Teach with Seedrix Learning", "درّس مع سيدركس للتعلّم"),
  titleStudent: l("Student details", "بيانات الطالب"),
  introStudent: l("Tell us about the student so the teacher can prepare. It takes about 3 minutes.", "أخبرونا عن الطالب حتى يستعد المعلم. يستغرق النموذج حوالي 3 دقائق."),
  docs: l("Your documents", "مستنداتك"),
  docsIntro: l("Send a PDF or a clear photo of each one, up to 4 MB. Only the owner and admins of Seedrix can open them. You can also send them later.", "أرسل ملف PDF أو صورة واضحة لكل مستند، بحد أقصى 4 ميغابايت. لا يمكن فتحها إلا لمالك سيدركس والإداريين. يمكنك أيضاً إرسالها لاحقاً."),
  docEmirates: l("Emirates ID", "الهوية الإماراتية"), docPermit: l("Teaching permit", "تصريح التدريس"), docConduct: l("Good conduct certificate", "شهادة حسن السيرة والسلوك"),
  docReceived: l("Received. Choose another file to replace it.", "تم الاستلام. اختر ملفاً آخر لاستبداله."),
  docSending: l("Uploading…", "جارٍ الرفع…"),
  docType: l("Use a PDF, JPG or PNG file.", "استخدم ملف PDF أو JPG أو PNG."), docSize: l("This file is over 4 MB.", "حجم الملف أكبر من 4 ميغابايت."),
  docFailed: l("The file was not saved. Please try again.", "لم يتم حفظ الملف. يرجى المحاولة مرة أخرى."),
  introClient: l("Tell us about the student so we can choose the right teacher. It takes about 5 minutes.", "أخبرونا عن الطالب لنختار المعلم المناسب. يستغرق النموذج حوالي 5 دقائق."),
  introTeacher: l("Fill in this form to apply. We review it before anything is set up. It takes about 8 minutes.", "املأ هذا النموذج للتقديم. نراجعه قبل أي خطوة أخرى. يستغرق حوالي 8 دقائق."),
  safety: l("We never ask for card numbers, passwords or codes in this form.", "لا نطلب أبداً أرقام بطاقات أو كلمات مرور أو رموزاً في هذا النموذج."),
  student: l("Student", "الطالب"), addStudent: l("Add another student", "إضافة طالب آخر"), remove: l("Remove", "إزالة"),
  notes: l("Anything else we should know?", "هل هناك شيء آخر يجب أن نعرفه؟"),
  agree: l("Agreement", "الموافقة"), signature: l("Type your full name to sign", "اكتب اسمك الكامل للتوقيع"),
  terms: l("Terms", "الشروط"), privacy: l("Privacy Policy", "سياسة الخصوصية"),
  send: l("Send form", "إرسال النموذج"), sending: l("Sending…", "جارٍ الإرسال…"), choose: l("Choose…", "اختر…"), required: l("required", "مطلوب"),
  loading: l("Opening your form…", "جارٍ فتح النموذج…"),
  changes: l("Please correct this and send the form again:", "يرجى تصحيح ما يلي وإرسال النموذج مرة أخرى:"),
  thanksTitle: l("Thank you. We have your form.", "شكراً لك. وصلنا نموذجك."),
  thanks: l("Our team will review it and contact you.", "سيراجعه فريقنا ويتواصل معك."),
  closedTitle: l("This link can't be used", "لا يمكن استخدام هذا الرابط"),
  closed: l("It may have expired or been replaced. Please ask us for a new one.", "ربما انتهت صلاحيته أو تم استبداله. يرجى طلب رابط جديد منا."),
  fix: l("Please check the highlighted answers.", "يرجى مراجعة الإجابات المحددة."),
  failed: l("We couldn't send your form. Your answers are still here. Please try again.", "تعذّر إرسال النموذج. إجاباتك ما زالت هنا. يرجى المحاولة مرة أخرى."),
  whatsapp: l("Message us on WhatsApp", "راسلنا على واتساب"),
} satisfies Record<string, L>;

export const ERRORS: Record<string, L> = {
  required: l("Please fill this in", "يرجى تعبئة هذا الحقل"), choose: l("Please choose one", "يرجى الاختيار"), phone: l("Check the number. Outside the UAE, start with + and the country code", "تحقق من الرقم. خارج الإمارات، ابدأ بعلامة + ثم رمز الدولة"),
  email: l("Check the email address", "تحقق من البريد الإلكتروني"), iban: l("Check the IBAN", "تحقق من رقم الآيبان"), date: l("Check the date", "تحقق من التاريخ"),
  guardian: l("A parent or guardian must fill in this form for anyone under 18, or for someone else", "يجب أن يملأ ولي الأمر هذا النموذج لمن هو دون 18 عاماً أو نيابة عن شخص آخر"),
  adult: l("Please give your date of birth, so we know you are 18 or older", "يرجى إدخال تاريخ ميلادك لنتأكد أن عمرك 18 عاماً أو أكثر"),
  agree: l("Please tick this to continue", "يرجى الموافقة للمتابعة"), long: l("This is too long", "النص طويل جداً"),
};

/** The message staff send with the link. */
export function inviteText(kind: FormKind, locale: "en" | "ar", name: string, link: string) {
  if (locale === "ar") {
    return [`مرحباً ${name}،`, kind === "student" ? "يرجى تعبئة بيانات الطالب لدى سيدركس للتعلّم:" : kind === "client" ? "يرجى تعبئة نموذج التسجيل لدى سيدركس للتعلّم حتى نبدأ الحصص:" : "يرجى تعبئة نموذج التقديم للتدريس مع سيدركس للتعلّم:", link, "الرابط خاص بك وصالح لمدة 14 يوماً. لا نطلب فيه أرقام بطاقات أو كلمات مرور."].join("\n");
  }
  return [`Hello ${name},`, kind === "student" ? "Please fill in the student's details for Seedrix Learning:" : kind === "client" ? "Please fill in your Seedrix Learning registration form so we can start the classes:" : "Please fill in this form to apply to teach with Seedrix Learning:", link, "The link is only for you and works for 14 days. It never asks for card numbers or passwords."].join("\n");
}

/** The secret stays after the #, so it never reaches server logs, analytics or other sites. */
export const formUrl = (origin: string, locale: "en" | "ar", token: string) => `${origin}/${locale}/onboarding#${token}`;
