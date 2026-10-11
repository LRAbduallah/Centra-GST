# CentraGST Architecture

## System hierarchy

```mermaid
flowchart TB
    Main[Electron main process\nelectron/main.js] --> Window[BrowserWindow]
    Main --> Updater[electron-updater]
    Main --> IPC[IPC handlers]
    Window --> Renderer[React renderer\nsrc/main.tsx]
    Renderer --> App[App.tsx]
    App --> Sidebar[Sidebar navigation]
    App --> Screens[Feature screens]
    Screens --> InvoiceEditor[InvoiceEditor]
    Screens --> Orders[OrdersScreen]
    Screens --> Customers[CustomerScreen]
    Screens --> History[InvoiceHistory]
    Screens --> Reports[ReportsScreen]
    Screens --> Settings[SettingsScreen]
    Screens --> ProfileModal[ProfileModal]
    Screens --> CustomerModal[CustomerModal]
    Screens --> DBProxy[src/db.ts]
    DBProxy --> Preload[electron/preload.js]
    Preload --> IPC
    IPC --> Database[electron/database.js]
    Database --> SQLite[(SQLite database)]
```

## Module responsibilities

| Module | Responsibility |
|---|---|
| `electron/main.js` | Window creation, IPC handlers, printing/export dialogs, database lifecycle, backups, and auto-updates. |
| `electron/preload.js` | Allow-listed `window.electronAPI` bridge with context isolation. |
| `electron/database.js` | SQLite connection, schema, migrations, CRUD operations, and backups. |
| `src/db.ts` | Renderer-side database proxy. |
| `src/App.tsx` | Onboarding, active profile state, screen selection, and shared callbacks. |
| `Sidebar.tsx` | Navigation, profile switching, theme, and sidebar collapse. |
| `InvoiceEditor.tsx` | Invoice drafting, line items, calculations, and customer selection. |
| `InvoicePreview.tsx` | Printable invoice preview. |
| `CustomerScreen.tsx` | Customer directory, profile popup, purchase history, contacts, and prescription editing. |
| `CustomerModal.tsx` | Customer selection and quick creation from invoice/order flows. |
| `OrdersScreen.tsx` | Orders, recurring dates, reminder stages, next-cycle creation, and cycle deletion. |
| `InvoiceHistory.tsx` | Search, sort, inspect, and delete saved invoices. |
| `ReportsScreen.tsx` | Sales and GST reports. |
| `SettingsScreen.tsx` | Profiles, catalog, caution thresholds, and backup/restore. |
| `ProfileModal.tsx` | Multi-step business-profile editor, including GST and invoice configuration. |
| `src/utils/calculations.ts` | Tax-inclusive line arithmetic, discounts, GST splits, totals, and round-off. |

## Data flow

```mermaid
sequenceDiagram
    participant User
    participant Screen as React screen
    participant DB as src/db.ts
    participant Bridge as preload.js
    participant Main as main.js
    participant SQLite as database.js / SQLite

    User->>Screen: Create or edit record
    Screen->>DB: db.upsert*(id, profileId, data)
    DB->>Bridge: window.electronAPI.db.upsert*(...)
    Bridge->>Main: ipcRenderer.invoke(...)
    Main->>SQLite: Validate and write JSON record
    SQLite-->>Main: Success
    Main-->>Bridge: Result
    Bridge-->>DB: Promise result
    DB-->>Screen: Refresh state / show toast
```

## Business-profile isolation

Every profile-scoped record carries a `profileId` or is stored under a profile-specific catalog. Screens load records using the active profile ID.

```mermaid
flowchart LR
    ProfileA[Business Profile A] --> AData[(Catalog, invoices, customers, orders)]
    ProfileB[Business Profile B] --> BData[(Catalog, invoices, customers, orders)]
    Active[Active profile selector] -->|loads selected profile| AData
    Active -->|or| BData
```

## Invoice and customer relationship

```mermaid
flowchart TD
    Customer[Customer record] --> Contact[Name, mobile, address, GSTIN]
    Customer --> Rx[Default prescription]
    Customer --> Orders[Related orders]
    Customer --> Invoices[Related invoices]
    Rx -->|loaded when selected| InvoiceDraft[Invoice draft]
    Contact --> InvoiceDraft
    InvoiceDraft --> SavedInvoice[Saved invoice]
    InvoiceDraft -->|recurring line items| Order[Linked order]
```

Prescription is customer-owned data. It is edited in the customer edit form and reused by invoice/order creation flows.

## Recurring-cycle lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Reminded: follow-up completed
    Reminded --> Reordered: customer reorders
    Reminded --> Rejected: customer declines
    Pending --> Rejected: stop cycle
    Reordered --> [*]
    Rejected --> [*]
    Pending --> Deleted: delete with confirmation
    Reminded --> Deleted: delete with confirmation
    Deleted --> [*]
```

When a next cycle is created, the user chooses whether its purchase date is today or the previous cycle’s exhaustion date. Exhaustion and reminder dates are recalculated from that chosen start date.

## Release and update flow

```mermaid
flowchart LR
    Version[Update package.json version] --> Tag[Create matching v* tag]
    Tag --> Actions[GitHub Actions release workflow]
    Actions --> Build[Build Windows and macOS artifacts]
    Build --> Release[Publish GitHub Release]
    Release --> Check[Installed app checks updater]
    Check --> Download[Download update]
    Download --> Restart[Install on quit/restart]
```

The release workflow requires `contents: write`, verifies that the tag matches `package.json`, and publishes the platform metadata files used by `electron-updater`.
