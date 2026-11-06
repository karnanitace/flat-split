# Graph Report - flat-split  (2026-11-06)

## Corpus Check
- Corpus is ~19,445 words - fits in a single context window. You may not need a graph.

## Summary
- 354 nodes · 879 edges · 20 communities (13 shown, 7 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 44 edges (avg confidence: 0.85)
- Token cost: 283,481 input · 0 output

## Community Hubs (Navigation)
- App Pages and Data Views
- Design System and UI Primitives
- Package Dependencies
- Layouts and Navigation Shell
- Auth and Group Forms
- Bill Scanning and OCR
- Server Actions and Supabase
- TypeScript Config
- Receipt Text Parser
- Root Layout and Brand Mark
- PWA Manifest
- Original App Logo
- 512px Logo Mark
- PostCSS Config
- Notice Component
- File Icon Asset
- Globe Icon Asset
- Next.js Logo Asset
- Vercel Logo Asset
- Window Icon Asset

## God Nodes (most connected - your core abstractions)
1. `react` - 38 edges
2. `Button()` - 22 edges
3. `next` - 21 edges
4. `GroupDetailPage()` - 21 edges
5. `Money()` - 20 edges
6. `useAuth()` - 19 edges
7. `createClient()` - 17 edges
8. `lucide-react` - 16 edges
9. `Avatar()` - 16 edges
10. `compilerOptions` - 16 edges

## Surprising Connections (you probably didn't know these)
- `metadata` --references--> `FlatSplit Logo Mark`  [INFERRED]
  src/app/layout.tsx → public/flat_split_mark.svg
- `viewport` --shares_data_with--> `FlatSplit Brand Palette (#2C3F2F green, #F7F6F2 off-white)`  [INFERRED]
  src/app/layout.tsx → public/flat_split_mark.svg
- `FlatSplit Locked Design System` --semantically_similar_to--> `CSS Variables + Custom Design System`  [INFERRED] [semantically similar]
  design.md → README.md
- `SplitLine` --conceptually_related_to--> `expense_splits table`  [INFERRED]
  design.md → README.md
- `GroupDetailPage()` --calls--> `createExpense()`  [EXTRACTED]
  src/app/(app)/groups/[id]/page.tsx → src/app/actions/expenses.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Six-table RLS-protected schema** — readme_table_profiles, readme_table_groups, readme_table_group_members, readme_table_expenses, readme_table_expense_splits, readme_table_settlements, readme_row_level_security [EXTRACTED 1.00]
- **Receipt scan to split flow** — readme_ai_receipt_scanner, readme_receipts_bucket, readme_gemini_2_5_flash, readme_expense_tracking [EXTRACTED 1.00]
- **Standard screen state components** — design_pageheader, design_ledgerskeleton, design_emptystate, design_notice [EXTRACTED 1.00]

## Communities (20 total, 7 thin omitted)

### Community 0 - "App Pages and Data Views"
Cohesion: 0.12
Nodes (48): ActivityPage(), GroupDetailPage(), GroupSettingsPage(), GroupExpense, GroupsPage(), DashboardPage(), GroupData, ProfilePage() (+40 more)

### Community 1 - "Design System and UI Primitives"
Cohesion: 0.05
Nodes (49): BalanceSummary, buttonClass, --container / --container-narrow, Editorial Finance + Scandinavian Minimalism palette, EmptyState, FlatSplit Locked Design System, formatCurrency, .ledger__total (+41 more)

### Community 2 - "Package Dependencies"
Cohesion: 0.06
Nodes (42): eslintConfig, dependencies, formik@^2.4.9, framer-motion@^12.34.2, @google/generative-ai@^0.24.1, lucide-react@^0.575.0, next@16.1.6, react@19.2.3 (+34 more)

### Community 3 - "Layouts and Navigation Shell"
Cohesion: 0.11
Nodes (23): @supabase/supabase-js@^2.97.0, lucide-react, react, @supabase/supabase-js, AppLayout(), AuthLayout(), dynamic, BottomNav() (+15 more)

### Community 4 - "Auth and Group Forms"
Cohesion: 0.14
Nodes (26): formik, yup, createSchema, joinSchema, Mode, NewGroupPage(), LoginPage(), loginSchema (+18 more)

### Community 5 - "Bill Scanning and OCR"
Cohesion: 0.13
Nodes (18): ParsedItem, ParsedReceipt, processReceipt(), ScanPage(), Step, BillUploader(), BillUploaderProps, compressImage() (+10 more)

### Community 6 - "Server Actions and Supabase"
Cohesion: 0.17
Nodes (15): nextConfig, @supabase/ssr@^0.8.0, next, @supabase/ssr, createExpense(), createGroup(), deleteExpense(), joinGroup() (+7 more)

### Community 7 - "TypeScript Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 8 - "Receipt Text Parser"
Cohesion: 0.21
Nodes (15): DATE_PATTERNS, detectStore(), extractDate(), extractTotal(), extractVAT(), isSkipLine(), isTotalLine(), ParsedItem (+7 more)

### Community 9 - "Root Layout and Brand Mark"
Cohesion: 0.22
Nodes (7): FlatSplit Brand Palette (#2C3F2F green, #F7F6F2 off-white), Division Sign Glyph (Splitting Metaphor), FlatSplit Logo Mark, metadata, schibsted, sourceSerif, viewport

### Community 10 - "PWA Manifest"
Cohesion: 0.22
Nodes (8): background_color, description, display, icons, name, short_name, start_url, theme_color

### Community 11 - "Original App Logo"
Cohesion: 0.50
Nodes (5): Bill Scanning and Splitting, Flat Split App Logo, Purple-to-Indigo Gradient Brand Style, Receipt with Division Sign Icon, Scan/Crop Corner Brackets

### Community 12 - "512px Logo Mark"
Cohesion: 0.67
Nodes (3): Dark Green and Off-White Brand Palette, Division Sign Motif, Flat Split Logo Mark (512px)

## Ambiguous Edges - Review These
- `Forest accent is a signal only` → `buttonClass`  [AMBIGUOUS]
  design.md · relation: conceptually_related_to

## Knowledge Gaps
- **23 isolated node(s):** `Next.js 16 (App Router)`, `Formik + Yup`, `supabase/fix-recursion.sql`, `supabase/allow-payer-selection.sql`, `AuthContext` (+18 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 120 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Smart Balances (simplified debt resolution)` connect `Design System and UI Primitives` to `App Pages and Data Views`?**
  _High betweenness centrality (0.160) - this node is a cross-community bridge._
- **What connects `Next.js 16 (App Router)`, `Formik + Yup`, `supabase/fix-recursion.sql` to the rest of the system?**
  _23 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App Pages and Data Views` be split into smaller, more focused modules?**
  _Cohesion score 0.11730769230769231 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Layouts and Navigation Shell` to `App Pages and Data Views`, `Package Dependencies`, `Auth and Group Forms`, `Bill Scanning and OCR`?**
  _High betweenness centrality (0.142) - this node is a cross-community bridge._
- **Should `Design System and UI Primitives` be split into smaller, more focused modules?**
  _Cohesion score 0.05027322404371585 - nodes in this community are weakly interconnected._
- **Why does `next` connect `Server Actions and Supabase` to `App Pages and Data Views`, `Package Dependencies`, `Layouts and Navigation Shell`, `Auth and Group Forms`, `Bill Scanning and OCR`, `Root Layout and Brand Mark`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `Forest accent is a signal only` and `buttonClass`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._