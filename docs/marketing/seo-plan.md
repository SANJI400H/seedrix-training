# Seedrix Learning: SEO plan for Dubai, Abu Dhabi, Ras Al Khaimah and the whole UAE

**Nobody can guarantee a #1 ranking.** Google decides it, and the Dubai and Abu Dhabi head terms are contested by marketplaces and tutoring agencies with years of reviews and links. What we can do is give Google the best page for each search, in English and Arabic, and build reviews and links steadily.

**Realistic targets:**
- **Months 3–6:** top 3 for the smaller-emirate and long-tail searches, such as "home tutor Ras Al Khaimah" or "مدرس خصوصي رأس الخيمة".
- **Months 9–12+:** page 1, then top 3, for the Dubai and Abu Dhabi terms.

## 1. Built into the site (done)

| What | Where |
|---|---|
| A landing page for every emirate, in English and Arabic (14 pages) | `/en/tutors/dubai`, `/ar/tutors/dubai`, … covering all 7 emirates |
| A hub page linking all of them | `/en/tutors`, `/ar/tutors` |
| Footer links to every emirate page from every page | `components/marketing/footer.tsx` |
| Titles and descriptions written around search terms | "Home & Online Tutors in Dubai", "مدرس خصوصي في دبي", and the service pages ("IELTS, SAT & TOEFL Tutors in the UAE") |
| Canonical URL and hreflang (English ↔ Arabic ↔ x-default) on every page | `lib/seo.ts` |
| Structured data: Organization, WebSite, home-page FAQ; and on each emirate page Service (areaServed), FAQ and breadcrumbs | `app/[locale]/page.tsx`, `app/[locale]/tutors/[emirate]/page.tsx` |
| Sitemap with all pages, both languages and hreflang | `/sitemap.xml` |
| The thank-you page excluded from search results | `noindex` |
| The enquiry form on each emirate page pre-selects that emirate | |

Each emirate page has its own intro, local notes, neighbourhoods and FAQs, so the pages aren't near-duplicates. Keep it that way when editing.

**Not built yet: service × emirate pages** such as "IELTS tutor Dubai". Add them only when each can have genuinely different content (see §4). Thin copies of the same page get ignored or hurt the site.

## 2. At launch (week 1)

1. **Pick the final domain now** and set `NEXT_PUBLIC_SITE_URL` to it. Changing domains later throws away rankings.
   - The code currently falls back to `seedrixlearning.ae`.
   - You chose `seedrixllc.ae`. Note that it doesn't contain "training" or "tutor", so the brand has to carry it. Either domain works; just don't switch later.
2. **Google Search Console:** verify the domain (DNS record in Cloudflare), submit `/sitemap.xml`, then check Pages → Indexed after a week.
3. **Bing Webmaster Tools:** import from Search Console. Bing also feeds ChatGPT search and Copilot.
4. **Google Business Profile, as a service-area business:**
   - Use the real registered address (Shams, Sharjah Media City) and hide it.
   - Set the service areas to all seven emirates.
   - Category: "Tutoring service".
   - **One profile only.** Fake addresses per emirate break Google's rules and get suspended.
5. **Apple Business Connect** and **Bing Places:** same details.
6. **Consistency:** the business name, phone and website must be identical everywhere (site, Google, Instagram, Facebook, directories).

## 3. Reviews: the biggest ranking factor for local searches

- Ask every family for a Google review after the first month. The consultant sends the review link on WhatsApp with a one-line request.
- Reply to every review within 48 hours, in the review's language.
- Target: 10 reviews by month 3, 30 by month 6, 75 by month 12.
- Never buy reviews or offer discounts for them. Google removes them and can suspend the profile.
- Put the best reviews on the site once they are real; they replace the placeholder testimonials.

## 4. Content: what to publish next, in this order

One new page a week. Each in English and Arabic, written by someone who knows the subject, at least 600 words, with an FAQ.

| # | Page | Main searches (EN / AR) |
|---|---|---|
| 1 | IELTS tutors in Dubai and Abu Dhabi | ielts tutor dubai · مدرس ايلتس دبي |
| 2 | Shadow teachers in Dubai: how it works, school approval, costs | shadow teacher dubai · معلم ظل دبي |
| 3 | Maths and science tutors for Grade 11–12 (UAE university entry) | maths tutor dubai · مدرس رياضيات خصوصي |
| 4 | Arabic tutors for non-native children (expat schools) | arabic tutor for kids dubai |
| 5 | UAE private teacher work permit: what parents should check | private tutor permit uae · تصريح المعلم الخصوصي |
| 6 | British vs American curriculum tutoring: GCSE, A level, AP, SAT | gcse tutor dubai · sat tutor abu dhabi |
| 7 | Home tutor vs online tutor: which works for which child | |
| 8 | Special educational support at home: what a tutor can and can't do | sen tutor dubai |

Pages 1–3 are service × city pages. Link each from the matching emirate and service pages. The guides (5–8) earn links and appear in AI answers; link each to the relevant service.

## 5. Links (authority)

- Directories with real editorial checks: Yellow Pages UAE, plus the UAE and Sharjah business directories.
- Shams / Sharjah Media City member listings, if offered.
- Schools, nurseries and SEN centres you work with: a "recommended tutoring partners" mention is worth more than 50 directory links.
- A press story with a real angle, e.g. "UAE private tutor permits: what changed for parents", pitched to Khaleej Times, Gulf News or The National, with Seedrix's consultants as the source.
- **Never buy links or use link networks.** That is the fastest way to lose rankings.

## 6. Measure monthly

From Search Console, track for each emirate page:
- impressions;
- average position;
- clicks;
- the search terms people actually used.

From the portal, track leads with source "Website" by emirate. Rewrite any page that has impressions but few clicks: improve its title and description first.

## 7. Arabic matters more than most competitors realise

Most tutoring agencies in the UAE have thin or machine-translated Arabic pages. The full Arabic site, with search-led titles such as "مدرس خصوصي في دبي", is the quickest route to top-3 positions. Have a native speaker review every Arabic page before publishing; the current Arabic was written carefully but has not been proofread by a native speaker.
