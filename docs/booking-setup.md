# Rezervasiya sistemini işə salmaq

Açarları heç kimə göndərmə və repoya yazma. Onlar yalnız Vercel-də qalır.

1. **Neon** (neon.tech): hesab və layihə aç. SQL Editor-də `db/schema.sql` faylının mətnini yapışdırıb işə sal. "Connection string" dəyərini kopyala.
2. **Resend** (resend.com): hesab aç, API key yarat. Domen təsdiqlənməyibsə, yalnız Resend hesabının öz email-inə göndərmək olur. Real ev sahibləri üçün domen lazımdır.
3. **Vercel** → vebinio → Settings → Environment Variables (Production və Preview):

| Ad | Dəyər |
|---|---|
| `DATABASE_URL` | Neon connection string |
| `RESEND_API_KEY` | Resend açarı |
| `BOOKING_FROM` | Domensiz test üçün `Reclusia <onboarding@resend.dev>` |
| `RECLUSIA_DEMO_HOST_EMAIL` | Demo sorğularının gələcəyi email (domensiz: Resend hesabının email-i) |
| `INQUIRY_EMAIL` | Satış səhifəsindəki formadan gələn mesajların email-i (domensiz: Resend hesabının email-i) |
| `BOOKING_SECRET` | Uzun təsadüfi mətn. Yaratmaq üçün: `node -e "console.log(crypto.randomBytes(32).toString('hex'))"` |

`BOOKING_SECRET` sonradan dəyişsə, köhnə email-lərdəki linklər işləməyəcək.

Bu dəyərlər olmadan da demo işləyir, amma heç nə göndərmir və bunu qonağa açıq yazır. Dəyərləri əlavə edib yenidən deploy edəndən sonra real göndərməyə özü keçir.

## Hansı reklam işləyir?
Neon SQL Editor-də:

```sql
select source, event, sum(n) from page_events group by 1, 2 order by 1, 2;
select source, count(*) from inquiries group by 1;
```

`view` səhifəyə baxış, `demo` demonun açılması, `contact` Instagram düyməsi və ya formadır. Ziyarətçi haqqında heç nə saxlanmır. Cədvəllər üçün `db/schema.sql` yenidən işə salınmalıdır (təkrar işə salmaq təhlükəsizdir).

## Lokal yoxlama
`npm test`, sonra `npm run dev` → http://localhost:4173/us/demo/. Göndərilən test email-ləri: http://localhost:4173/__outbox

## Yeni müştəri
`server/sites.js` faylına yeni sayt əlavə et və onun `hostEmailEnv` dəyişənini Vercel-də yarat.
