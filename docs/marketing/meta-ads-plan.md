# Seedrix Learning: Meta ads plan, AED 2,000 a month

Facebook and Instagram, starting the month the site goes live. The aim is to get real leads at a known cost, then move budget to whatever works.

## 1. What AED 2,000 a month realistically buys

| | Planning figure | Why |
|---|---|---|
| Budget | AED 2,000 a month ≈ AED 66 a day | |
| Cost per lead | AED 60–150 | UAE education leads on Meta cost about USD 79 (≈ AED 290) for website forms ([SuperAds](https://www.superads.ai/facebook-ads-costs/cost-per-lead/education/united-arab-emirates)). Instant forms and WhatsApp chats are usually cheaper, but there is no reliable UAE benchmark for them, so this range is an assumption to test. |
| Leads a month | about 13–33 | |
| New families a month | about 2–4 | At 1 in 8 leads enrolling, helped by the 10-minute callback. |
| Payback | about 1 month | One family at about AED 2,000 a month leaves Seedrix about AED 1,000 a month after the tutor's share. |

At AED 2,000, ads are a **test-and-learn channel**, not the main growth engine. Most leads should come from SEO (see `seo-plan.md`), referrals and schools. Raise the budget only for the ads that bring families at under about AED 600 each.

## 2. Campaign structure

Keep it simple. A small budget split into many ad sets never leaves Meta's learning phase.

| Campaign | Objective | Daily | Monthly | Ad sets |
|---|---|---|---|---|
| **A. Lead forms** | Leads → Instant form (Higher intent) | AED 40 | AED 1,200 | A1 English · A2 Arabic (AED 20 a day each) |
| **B. WhatsApp chats** | Engagement → Messaging apps → WhatsApp | AED 20 | AED 600 | B1 one ad set, English and Arabic ads |
| **C. Retargeting** | Leads → Instant form | AED 7 | AED 200 | C1 people who engaged with the Page/Instagram or watched 50% of a video in the last 30 days |

**Locations:** add the emirates as places, not the whole country. That keeps spend inside the areas Seedrix serves.
- Months 1–2: Dubai, Abu Dhabi (city and Al Ain), Sharjah, Ras Al Khaimah.
- Month 3: add Ajman, Umm Al Quwain and Fujairah to the best-performing campaign.

**Audience:**
- Age 28–55, all genders.
- Advantage+ audience, with suggestions: Parents (children 4–17), Education, Homeschooling, IELTS, British/American school interests.
- Languages: English for A1, Arabic for A2.

**Placements:** Advantage+ placements. Most spend will go to Instagram Reels, Stories and the Feed.

**Schedule:** run every day, and turn on dayparting in month 2 if your data shows evenings win. Weeks before term exams and the Term 2 / Term 3 starts are peaks. Around Ramadan (expected February–March 2027), shift spend to the evening.

**Link tracking:** add these URL parameters to every ad so the portal records the campaign:
```
utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
```
Instant-form leads arrive in the portal through the Meta Lead Ads webhook with campaign, ad set and ad names already attached (setup: `docs/STAFF_PORTAL.md`, "Meta Lead Ads").

## 3. Instant form (campaigns A and C)

- **Type:** Higher intent, which adds a review step before submitting and gives fewer but better leads.
- **Intro headline:** "Find the right tutor for your child". Arabic: "اعثر على المدرّس المناسب لطفلك".
- **Questions:**
  1. Full name (prefilled)
  2. Phone number (prefilled)
  3. What do you need? Languages / School subjects / IELTS or SAT / Special educational support / Shadow teacher / Not sure
  4. Which emirate? (7 options)
  5. Child's grade or age (short answer)
  6. Home or online? Home / Online / Either
- **Privacy policy:** `https://<domain>/en/privacy` (Arabic form: `/ar/privacy`).
- **Thank-you screen:** "A Seedrix consultant will call you within 10 minutes." Button: WhatsApp us.

## 4. The ads

Each ad uses one 9:16 video, one 1:1 video and one image.
- **Video:** shoot short phone videos of a real tutor and a real consultant. Use the brand video (`public/brand/hero.mp4`) only as a 1:1 cut-down.
- **No stock photos of children.** Don't use photos of real students without written parental consent.

### English

**EN-1 · Speed (lead form)**
- Primary text: Looking for a tutor? Tell us what your child needs and a Seedrix consultant calls you back within 10 minutes, then matches a vetted, permit-holding tutor at home or online.
- Headline: A matched tutor, one call away
- Button: Sign up

**EN-2 · Exams (lead form)**
- Primary text: Grade 11–12 grades, IELTS or SAT coming up? We match your child with a tutor who teaches that exact exam, one-to-one, at home or online. Official invoice, no cash.
- Headline: Exam-ready, one-to-one
- Button: Get quote

**EN-3 · Special educational support (lead form)**
- Primary text: Finding the right support for a child with learning differences takes care. We verify every tutor's credentials before any introduction, for SEN support and shadow teaching across the UAE.
- Headline: SEN tutors and shadow teachers, checked
- Button: Learn more

**EN-4 · WhatsApp (campaign B)**
- Primary text: Message us on WhatsApp with your child's grade and subject. We'll suggest a tutor and a schedule the same day.
- Headline: Chat with a Seedrix consultant
- Button: Send WhatsApp message

### Arabic

**AR-1 · Speed (lead form)**
- Primary text: تبحث عن مدرّس خصوصي؟ أخبرنا باحتياج طفلك ويتصل بك مستشار سيدركس خلال 10 دقائق، ثم يطابقه مع مدرّس موثوق يحمل تصريح عمل، في المنزل أو أونلاين.
- Headline: مدرّس مناسب على بعد مكالمة
- Button: Sign up

**AR-2 · Ministry curriculum and Arabic (lead form)**
- Primary text: دعم في مواد منهج الوزارة واللغة العربية لكل الصفوف، مع مدرّس يدرّس بالعربية ويعرف المنهج. فاتورة رسمية ودفع بالبطاقة أو تابي أو تمارا.
- Headline: دعم مدرسي بالعربية
- Button: Get quote

**AR-3 · Remote emirates (lead form; locations RAK, Fujairah, UAQ only, month 3)**
- Primary text: في رأس الخيمة أو الفجيرة أو أم القيوين؟ نوفر لك مدرّسين موثوقين أونلاين، وزيارات منزلية حيث تتوفر.
- Headline: مدرّسون موثوقون أينما كنت
- Button: Learn more

**AR-4 · WhatsApp (campaign B)**
- Primary text: راسلنا على واتساب بصف طفلك والمادة، ونقترح عليك مدرّساً وجدولاً في اليوم نفسه.
- Headline: تحدث مع مستشار سيدركس
- Button: Send WhatsApp message

## 5. Weekly routine (30 minutes every Monday)

1. **Speed:** every lead called within 10 minutes during working hours. Check the Unassigned queue in the portal daily. Speed matters more than any ad setting.
2. **Outcomes in the portal:** mark each lead contacted, trial or enrolled. Reports → "By campaign" then shows cost per family, not just cost per lead.
3. **Kill rule:** after AED 300 spend, pause any ad whose cost per lead is above AED 150, or that has brought no qualified lead.
4. **Scale rule:** move budget to any ad that brings families at under AED 600 each. Raise its budget by no more than 20% every 3 days.
5. **Creative:** add one new video a fortnight, because ads wear out within 3–4 weeks at this spend.

## 6. Before the first ad runs

- [ ] Site live on the final domain, with real prices (the "AED [X]" placeholders removed).
- [ ] Meta Business Manager set up: the Facebook Page, the Instagram account and a WhatsApp Business number connected.
- [ ] Domain verified in Business Manager.
- [ ] Meta Lead Ads webhook connected and tested with Meta's Lead Ads Testing Tool (`docs/STAFF_PORTAL.md`).
- [ ] Payment method added to the ad account, with a monthly spending limit of AED 2,000.
- [ ] **Advertiser permit check.** The UAE Media Council's advertiser permit covers people who post promotional content. Staff or creators promoting Seedrix on their own accounts may each need one. Al Tamimi also notes that a company whose licence includes media activities may need a media licence instead ([Gulf News](https://gulfnews.com/living-in-uae/telephone-internet/advertiser-permit-uae-who-needs-it-and-how-to-apply-online-1.500278441), [Al Tamimi](https://www.tamimi.com/law-update/the-technology-issue-2026/articles/uae-advertiser-permit-applicability-for-sole-establishments-only-part-2/)). Seedrix's licence includes Advertising (7310), so ask Shams or the UAE Media Council before running ads from the company page.
- [ ] **Ad claims.** Say "vetted, permit-holding tutors". Never claim Seedrix teaches or is a school, and never guarantee grades.
