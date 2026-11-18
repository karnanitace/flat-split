# 🏠 FlatSplit

**Split bills with your flatmates — effortlessly.**

FlatSplit is a mobile-first web app for shared households to track expenses, scan receipts, and settle debts. Built for the German market with AI-powered receipt scanning optimized for supermarkets like Kaufland, Aldi, Netto, Lidl, REWE, and more.

---

## ✨ Features

- **📱 Mobile-First Design** — Sleek, app-like interface with smooth animations and a bottom navigation bar
- **👥 Groups** — Create or join groups with invite codes to manage shared expenses
- **💰 Expense Tracking** — Add expenses with equal, exact, or percentage-based splits
- **🧾 AI Receipt Scanner** — Upload a receipt photo and let Gemini AI extract items and prices automatically (optimized for German supermarket receipts)
- **📊 Smart Balances** — Automatically calculates who owes whom with simplified debt resolution
- **🤝 Settlements** — Record payments to settle debts within a group
- **📜 Activity Feed** — See all expenses and settlements across your groups in one timeline
- **🔐 Authentication** — Email/password and Google OAuth via Supabase Auth
- **👤 Profiles** — User profiles with avatar upload and display name

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | [Next.js 16](https://nextjs.org) (App Router) |
| **Language** | TypeScript |
| **Styling** | CSS Variables + Custom Design System |
| **Animations** | [Framer Motion](https://www.framer.com/motion/) |
| **Backend / Auth** | [Supabase](https://supabase.com) (Auth, Database, Storage) |
| **AI / OCR** | [Google Gemini 2.5 Flash](https://ai.google.dev/) |
| **Forms** | Formik + Yup |
| **Icons** | Lucide React |

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project (free tier works)
- A [Google AI Studio](https://aistudio.google.com/apikey) API key (free, for receipt scanning)

### 1. Clone & Install

```bash
git clone https://github.com/karnanitace/flat-split.git
cd flat-split
npm install
```

### 2. Configure Environment

Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
GEMINI_API_KEY=your-gemini-api-key
```

### 3. Set Up the Database

1. Go to your Supabase project → **SQL Editor**
2. Run the contents of `supabase/setup.sql` to create all tables, RLS policies, and triggers
3. *(If updating an existing database)* Run `supabase/fix-recursion.sql` for RLS policy fixes
4. Run `supabase/allow-payer-selection.sql` so members can record an expense paid by someone else
5. Run `supabase/secure-access-and-demo.sql` to restrict data to group members and protect the demo accounts (needs the `pg_cron` extension)
6. Run `supabase/photo-payment.sql` to store bank details for QR code payments
7. Run `supabase/confirm-settlements.sql` so payments only count once the recipient confirms them
8. Run `supabase/edit-expenses.sql` so group members can edit or delete expenses

### 4. Configure Supabase Storage

Create a storage bucket named `receipts` in your Supabase dashboard (Settings → Storage). Optionally create an `avatars` bucket for profile pictures.

### 5. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📁 Project Structure

```
src/
├── app/
│   ├── (app)/                  # Authenticated app pages
│   │   ├── page.tsx            # Dashboard (balances overview)
│   │   ├── groups/             # Group management
│   │   │   ├── page.tsx        # Groups list
│   │   │   ├── new/            # Create / join group
│   │   │   └── [id]/           # Group detail & settings
│   │   ├── scan/               # AI receipt scanner
│   │   ├── activity/           # Activity feed
│   │   └── profile/            # User profile
│   ├── (auth)/                 # Login & signup pages
│   ├── actions/                # Server actions (expenses, OCR)
│   └── layout.tsx              # Root layout
├── components/
│   ├── expenses/               # Expense cards, add expense sheet
│   ├── layout/                 # Mobile shell, bottom nav
│   ├── scanner/                # Bill uploader, parsed items list
│   └── ui/                     # Reusable UI components (Button, Card, etc.)
├── contexts/
│   └── AuthContext.tsx          # Auth state & session management
├── lib/
│   ├── supabase/               # Supabase client, server, middleware helpers
│   ├── balances.ts             # Balance calculation & debt simplification
│   └── ocr/                    # Receipt text parser (legacy)
└── middleware.ts               # Auth middleware
```

---

## 🧾 Receipt Scanner

The receipt scanner uses **Google Gemini 2.5 Flash** to analyze receipt images:

1. Upload or photograph a receipt
2. Image is uploaded to Supabase Storage
3. Gemini Vision AI extracts items, prices, store name, and total
4. Select a group and split the bill with members

Supported stores: **Kaufland, Aldi, Lidl, Netto, REWE, Edeka, Penny, Norma, dm, Rossmann**

---

## 📄 Database Schema

The app uses 6 main tables with Row Level Security (RLS):

- **profiles** — User profiles (synced from auth)
- **groups** — Groups with auto-generated invite codes
- **group_members** — Group membership with roles (admin/member)
- **expenses** — Expenses linked to groups
- **expense_splits** — Individual split amounts per user
- **settlements** — Recorded payments between members

See [`supabase/setup.sql`](supabase/setup.sql) for the full schema.

---

## 🔒 Security

- All tables use **Row Level Security** (RLS) — users can only access data from their own groups
- Auth sessions managed via **Supabase Auth** with JWT cookies
- Server actions validate authentication before any database mutations
- File uploads are scoped to the authenticated user's directory

---

## 📦 Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |

---

## 📝 License

This project is private and not licensed for redistribution.
