This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Demo data (development databases only)

`npm run db:seed` fills the database from `DATABASE_URL` with demo data: 1 admin, 9 students, 10
activities across every category, join requests, chat messages and reports. It is safe to run again:
seed rows are reset to their seeded state, and data created by other accounts is left alone. It
refuses to run without `SEED_PASSWORD` (or `E2E_PASSWORD`), when `VERCEL_ENV` or `NODE_ENV` is
`production`, and against any database that isn't clearly for development: it runs only on a local
server (`localhost`), on a database whose name has dev, preview, local or test as a word, or on the
one you name in `SEED_DATABASE` (see `docs/setup.md`). Don't seed the shared Neon `preview` branch or
production: every preview URL would get an admin account with the team password.

All demo accounts share the password you put in `SEED_PASSWORD`. It is never stored in the
repository. Don't use a password you use anywhere else.

| Account | Role / state | Use it to |
|---|---|---|
| `admin@northeastern.edu` | admin | open `/admin`, resolve the two open reports |
| `student@northeastern.edu` | student | join activities, edit a profile, see the 403 on `/admin` |
| `maya.chen@northeastern.edu` (id `seed-host`) | student, hosts 2 activities | manage pending requests on "CS 3000 problem set study group" |
| `reported@northeastern.edu` | student, has an open user report | get suspended by the admin |
| `suspended@northeastern.edu` | suspended | see the "account is suspended" login message |

Other students: `priya.patel@`, `leo.martinez@`, `jordan.kim@`, `amara.okafor@` and
`ethan.nguyen@northeastern.edu`. The activity `/activities/seeded-activity` (pickup basketball) is
open with spots left; "Ramen run in Chinatown" is full; "Organic chem midterm review" is cancelled.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
