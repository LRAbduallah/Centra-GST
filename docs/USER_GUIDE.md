# CentraGST User Guide

CentraGST is an offline desktop billing and customer-management application. Each business profile has its own GST configuration, catalog, invoices, customers, and orders. Data is stored in the SQLite database selected during setup.

## Application hierarchy

```mermaid
flowchart TD
    Launch[Launch CentraGST] --> DB{Database ready?}
    DB -- No --> DBSetup[Create or open SQLite database]
    DB -- Yes --> Terms{Disclaimer accepted?}
    DBSetup --> Terms
    Terms -- No --> Disclaimer[Accept disclaimer]
    Terms -- Yes --> Profiles{Business profile exists?}
    Disclaimer --> Profiles
    Profiles -- No --> Startup[Create first business profile]
    Profiles -- Yes --> Workspace[Main workspace]
    Startup --> Workspace
    Workspace --> Invoice[Invoice]
    Workspace --> Orders[Orders & Recurring Tracker]
    Workspace --> Customers[Customers]
    Workspace --> History[Invoice History]
    Workspace --> Reports[Reports]
    Workspace --> Settings[Settings]
```

## First launch

1. Start the application with `npm run dev` during development or open the packaged installer in production.
2. Accept the legal disclaimer.
3. Choose **Create Database** to create a new SQLite file, or **Open Database** to use an existing one.
4. Create a business profile and configure its identity, GST, invoice numbering, bank information, and terms.
5. The app opens the invoice workspace with the selected profile active.

Keep the database file and its backups in a location included in your normal backup routine.

## Business profiles and configuration

Open **Settings → Business Profiles** to create, edit, switch, or delete profiles. Profiles are isolated from one another.

The profile wizard is organized as:

- **Step 1: Business Identity** — business name, display name, GSTIN, logo, address, and phone.
- **Step 2: Branding & Terms** — tagline, footer note, invoice terms, and bank details.
- **Step 3: GST & Invoice Config** — GST, CGST, SGST, invoice prefix, starting counter, invoice format, HSN label, and Place of Supply (State / Code).

Place of Supply is configured at the business-profile level and is automatically copied into new invoices.

## Product catalog

Open **Settings → Product Catalog** to add products or services. Configure the name, HSN code, tax-inclusive price, category, unit, GST rate, and recurring-product defaults.

During invoice creation, use catalog search to add a product. New line items can also be saved to the catalog. Catalog data belongs to the active profile.

## Invoice workflow

```mermaid
flowchart LR
    Start[New Invoice] --> Profile[Active business profile]
    Profile --> Customer[Select or create customer in popup]
    Customer --> Items[Add catalog or manual line items]
    Items --> Tax[GST, discount, and round-off calculation]
    Tax --> Preview[Live invoice preview]
    Preview --> Decision{Action}
    Decision --> Save[Generate and save]
    Decision --> Print[Print using OS dialog]
    Decision --> Export[Export PDF or PNG]
    Save --> History[Invoice History]
    Save --> CustomerRecord[Customer record and linked order]
```

1. Open **Invoice**.
2. Select or create a customer using **Select / Create Customer**.
3. Add products from the catalog or enter line items manually.
4. Review quantity, tax rate, discount, invoice date, and invoice number. Place of Supply comes from the active profile.
5. Check the live preview.
6. Generate the invoice. Generated invoices are saved locally and become locked.
7. Print or export the generated invoice.

Prescription editing is not available in the invoice form. Edit it through **Customers → View → Edit Customer**.

## Customer workflow

Open **Customers** to search the directory. Select a row or use **View** to open the customer popup.

The popup includes contact information, GSTIN, default optical prescription, total purchase amount, order/invoice/cycle counts, and an Order Purchase History table.

Use **Edit Customer** to update contact information or prescription data. Customer prescription values are reused when that customer is selected in a new invoice or order.

## Orders and recurring tracker

```mermaid
flowchart TD
    NewOrder[Create order] --> CustomerPick[Select or create customer]
    CustomerPick --> Product[Select product and order type]
    Product --> Recurring{Recurring order?}
    Recurring -- No --> SaveOrder[Save order]
    Recurring -- Yes --> Cycle1[Create first cycle]
    Cycle1 --> Tracker[Orders & Recurring Tracker]
    Tracker --> Stage[Update Pending, Reminded, Reordered, or Rejected]
    Tracker --> AddCycle[Add Next Cycle]
    AddCycle --> Choice{When should it start?}
    Choice -- Now --> NewNow[Start date = today]
    Choice -- After current cycle --> NewAfter[Start date = current exhaustion date]
    NewNow --> Dates[Calculate exhaustion and reminder dates]
    NewAfter --> Dates
    Dates --> Tracker
    Tracker --> Delete[Delete cycle with confirmation]
```

1. Open **Orders & Tracker** and choose **New Order**.
2. Select or create the customer, then select the order type and product.
3. For recurring orders, set box quantity, wear duration, and reminder lead days.
4. Create the order. The first cycle is stored under the recurring order.
5. Expand an order to view its cycle timeline.
6. Update stages: Pending, Reminded, Reordered, or Rejected.
7. Use **Add Next Cycle** and choose **Start Now** or **After Current Cycle**.
8. Use the trash icon to delete a cycle after confirmation. The parent order remains.

## Invoice history and reports

**Invoice History** provides search, sorting, viewing, and deletion of saved invoices.

**Reports** provides sales and GST analysis for the selected profile and date range. Review report totals before using them for accounting or statutory filing.

## Backup and restore

Open **Settings → Backup & Restore**.

- **Export Backup** creates a JSON backup containing profiles, catalogs, invoices, customers, orders, and settings.
- **Restore Backup** replaces current records after confirmation and reloads the app.
- The Electron process also creates rolling database backups at launch.

Always keep a dated backup before restoring or deleting significant data.

## Release updates for users

Updates are only available in packaged applications. Development builds do not update from GitHub Releases.

When a new release is published, the packaged app checks at startup and periodically while open. It downloads the update in the background and installs it after the app is quit/restarted.

If an update does not appear, confirm that the app is packaged, the GitHub Release is published, and the release contains the correct platform metadata and installer artifacts.
