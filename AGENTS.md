# AGENT.md — Role & Permission Management Frontend

## 1. Project Overview

You are working on the **SecureGateControl** application, built using Next.js.

Your task is to develop the complete frontend user interface for the module:

**Role & Permission Management**

Before starting implementation, read the complete `plan.md` file located in the same module directory.

`plan.md` is the primary frontend implementation specification. You must follow its page structure, workflows, UI requirements, implementation sequence, and acceptance criteria.

Do not independently redesign or expand the approved scope.

---

## 2. Project Directory

The module directory is:

```text
/home/anujbhaladhare/IFSS_WorKspace/Main_Projects/SecureGateControl/nextjs_admin_dashboard/src/app/(dashboard)/(admin)/role-permission-management
```

All module-specific frontend development should happen inside this directory, following the existing project conventions.

The expected structure is:

```text
role-permission-management/
│
├── plan.md
├── agent.md
│
├── overview/
│   └── page.tsx
│
├── roles/
│   ├── page.tsx
│   └── [roleId]/
│       └── page.tsx
│
├── permissions/
│   └── page.tsx
│
├── modules/
│   └── page.tsx
│
├── role-inheritance/
│   └── page.tsx
│
└── access-management/
    └── page.tsx
```

You may create additional component, type, and mock-data directories inside the module when necessary.

Do not unnecessarily change the existing application directory structure.

---

## 3. Primary Objective

Build a complete, professional, responsive, and interactive frontend interface.

The frontend must include:

1. RBAC Overview
2. Roles Management
3. Role Details
4. Permissions Management
5. Modules Management
6. Role Inheritance
7. Delegation & Permission Grants

All pages must be connected through working frontend navigation.

All tables, forms, filters, tabs, dialogs, dropdowns, and buttons must have appropriate frontend behavior.

The final interface should be ready for backend API integration by the application developer.

---

## 4. Strict Development Scope

**IMPORTANT: This is a frontend-only development task.**

### What you must implement

- Complete page layouts.
- Navigation between pages.
- Tables and listing interfaces.
- Search and filtering.
- Create and edit forms.
- Dialogs and drawers.
- Tabs and dropdowns.
- Confirmation dialogs.
- Permission selection interface.
- Role selection interface.
- Module selection interface.
- Mock data.
- Client-side form validation.
- Client-side UI state management.
- Responsive design.
- Loading, empty, error, and not-found UI states.
- Success and error feedback for simulated interactions.

### What you must NOT implement

Do not perform any of the following tasks:

1. API integration.
2. Backend development.
3. Database operations.
4. Database schema creation or modification.
5. API route creation or modification.
6. Controller or service implementation.
7. Authentication implementation.
8. JWT implementation.
9. Login or session management.
10. Backend authorization or RBAC enforcement.
11. Real data persistence.
12. Server actions for data mutations.

Do not use `fetch`, Axios, or other network clients to communicate with the backend.

Do not create unnecessary API service files or placeholder API functions.

The application developer will handle API integration, authentication, authorization, and backend functionality separately.

---

## 5. Read and Follow plan.md

Before writing any code:

1. Locate `plan.md`.
2. Read the complete document.
3. Understand all seven pages.
4. Understand the page connectivity.
5. Understand each page's functionality.
6. Understand the implementation sequence.
7. Understand the acceptance checklist.

Use `plan.md` as the source of truth.

If an instruction in this file appears to conflict with `plan.md`, follow the more specific approved requirements in `plan.md`.

Do not add extra pages or features without approval.

---

## 6. Inspect the Existing Project First

Before implementation, inspect the existing Next.js application.

Pay particular attention to:

### A. Existing project architecture

- Next.js version.
- App Router structure.
- TypeScript configuration.
- Existing folder conventions.
- Existing dashboard layout.

### B. Existing UI implementation

Identify the existing:

- UI component library.
- Styling framework.
- Theme configuration.
- Button components.
- Input components.
- Select components.
- Table components.
- Dialog and drawer components.
- Tabs.
- Dropdown menus.
- Toast notifications.
- Icons.

### C. Existing dashboard

Inspect:

- Dashboard sidebar.
- Dashboard header.
- Navigation patterns.
- Breadcrumb implementation.
- Page container structure.
- Responsive behavior.

### Important rule

Reuse existing project components and conventions wherever possible.

Do not introduce a new UI library or styling framework if the project already provides the required functionality.

Do not recreate the global dashboard layout or sidebar.

---

## 7. Implementation Sequence

Follow this exact implementation sequence.

### Phase 1: Project Inspection and Preparation

1. Inspect the existing Next.js application.
2. Inspect the dashboard layout.
3. Inspect existing reusable components.
4. Understand the project's styling conventions.
5. Prepare the module directory.
6. Create the required folder structure.
7. Define reusable TypeScript types.
8. Prepare centralized mock data.
9. Prepare the RBAC navigation.

Do not start implementing all pages before understanding the existing application.

### Phase 2: Modules Management

Implement:

- Modules listing.
- Module search.
- Module filters.
- Create Module dialog.
- Edit Module dialog.
- Activate/Deactivate action.
- View Permissions dialog.
- Parent-child module presentation.

All interactions must use mock data.

### Phase 3: Permissions Management

Implement:

- Permissions listing.
- Permission search.
- Module filters.
- Status filters.
- Create Permission dialog.
- Edit Permission dialog.
- Activate/Deactivate action.
- View Roles dialog.
- Permission Catalog grouped by module.

All interactions must use mock data.

### Phase 4: Roles Management

Implement:

- Roles listing.
- Role search.
- Role type filters.
- Organization filters.
- Status filters.
- Create Role dialog.
- Edit Role dialog.
- Activate/Deactivate action.
- Delete Custom Role confirmation.
- View Role navigation.
- Permission Matrix modal or drawer.

All interactions must use mock data.

### Phase 5: Role Details

Implement the dynamic route:

```text
roles/[roleId]
```

Create the following tabs:

1. Overview
2. Permissions
3. Effective Permissions
4. Assigned Users
5. Delegations
6. Usage & Dependencies

Requirements:

- Display role information.
- Display direct permissions.
- Display effective permissions.
- Distinguish direct and inherited permissions.
- Provide permission search and module grouping.
- Allow local permission selection and deselection.
- Provide simulated Save and Cancel actions.
- Display assigned users.
- Display associated delegation information.
- Display role usage and dependencies.

If an invalid role ID is provided, display a proper not-found state.

### Phase 6: Role Inheritance

Implement:

- Inheritance listing.
- Parent Role selection.
- Child Role selection.
- Add Inheritance dialog.
- Basic frontend validation.
- Duplicate relationship feedback.
- Circular inheritance feedback where detectable using mock data.
- Remove relationship confirmation.

### Phase 7: Delegation & Permission Grants

Create one page with two tabs.

#### Tab 1: Delegations

Implement:

- Delegation listing.
- Create Delegation dialog.
- Edit Delegation dialog.
- View Delegation details.
- Remove Delegation confirmation.

#### Tab 2: Permission Grants

Implement:

- Permission Grant listing.
- Create Permission Grant dialog.
- View Grant details.
- Basic validation feedback.
- Remove Permission Grant confirmation.

Do not create separate top-level pages for these tabs.

### Phase 8: RBAC Overview

Implement:

- Total Roles.
- Active Roles.
- Total Permissions.
- Total Modules.
- Recent Roles section, if appropriate.
- Quick navigation to the main RBAC pages.

Keep this dashboard simple.

Do not add unnecessary charts or advanced analytics.

### Phase 9: Final Integration and UI Review

1. Connect all frontend navigation.
2. Verify every page.
3. Verify all dialogs.
4. Verify all forms.
5. Verify all tabs.
6. Verify all search and filter controls.
7. Verify all buttons.
8. Verify mock data consistency.
9. Verify responsive behavior.
10. Run the available project checks.

---

## 8. Mock Data Requirements

Use mock data throughout the module.

Prepare centralized mock datasets for:

- Modules.
- Permissions.
- Roles.
- Organizations.
- Direct role permissions.
- Effective permissions.
- Assigned users.
- Role inheritance.
- Delegation rules.
- Permission grants.

### Mock data rules

1. Keep mock data separate from page components.
2. Use stable IDs.
3. Maintain consistent relationships between entities.
4. Use the same role records across all pages.
5. Use the same permission records across all pages.
6. Use the same module records across all pages.
7. Ensure displayed counts match the mock records.
8. Use realistic sample data.
9. Do not duplicate large datasets inside components.
10. Keep mock data easy to replace with API data later.

Do not add localStorage, database persistence, or external data sources.

---

## 9. Frontend Interaction Rules

Every visible control should have a meaningful frontend behavior.

Examples:

| UI Element | Expected Behavior |
|---|---|
| Create button | Open creation dialog |
| Edit button | Open edit dialog with existing mock values |
| Delete button | Open confirmation dialog |
| Status button | Confirm and update local mock state |
| Search input | Filter displayed mock records |
| Filter dropdown | Filter displayed records |
| View button | Navigate to details or open details dialog |
| Tab | Display corresponding content |
| Save button | Validate and update local UI state |
| Cancel button | Close dialog and discard unsaved changes |
| Permission checkbox | Select or deselect a permission |
| Back button | Navigate to the previous relevant page |

Never leave a visible button without functionality.

If a feature is intentionally unavailable, show it as disabled with an appropriate explanation.

---

## 10. UI and Design Guidelines

The application must look like a professional enterprise admin dashboard.

Follow the existing SecureGateControl design system.

### Design requirements

- Consistent spacing.
- Consistent typography.
- Consistent colors.
- Consistent button styles.
- Consistent input styles.
- Consistent table layouts.
- Consistent status badges.
- Consistent dialogs.
- Consistent page headers.
- Consistent breadcrumbs.

### Tables

Use clean, readable tables.

Provide:

- Column headings.
- Proper alignment.
- Search.
- Filters.
- Row actions.
- Status indicators.
- Empty states.

### Forms

Provide:

- Clear labels.
- Required-field indicators.
- Validation messages.
- Appropriate placeholders.
- Cancel buttons.
- Submit buttons.

### Dialogs

Use dialogs for:

- Create.
- Edit.
- Delete confirmation.
- Status confirmation.
- View details where appropriate.

### Responsive behavior

The interface must work on:

- Desktop.
- Laptop.
- Tablet.
- Mobile.

Avoid layouts that break on smaller screens.

Use horizontal table scrolling or an appropriate compact presentation when necessary.

### Avoid

- Excessive animations.
- Unnecessary gradients.
- Oversized cards.
- Unnecessary charts.
- Complicated visualizations.
- Excessive nested dialogs.
- Unnecessary abstraction.
- Over-engineering.

Keep the interface simple and functional.

---

## 11. Code Quality Guidelines

Follow the existing project coding standards.

- Use TypeScript where the project uses TypeScript.
- Follow existing naming conventions.
- Use reusable components when appropriate.
- Avoid unnecessarily large page components.
- Avoid duplicate UI implementations.
- Keep components focused on their responsibilities.
- Use appropriate React state management for local UI interactions.
- Follow existing Next.js App Router conventions.
- Add `"use client"` only when client-side interaction requires it.
- Avoid unnecessary dependencies.
- Avoid changing unrelated application files.

Do not refactor unrelated parts of SecureGateControl.

---

## 12. Error and UI States

Implement the following states where applicable:

- Normal populated state.
- Empty state.
- No search results state.
- Form validation state.
- Confirmation state.
- Simulated success state.
- Simulated error state.
- Loading/skeleton state where appropriate.
- Role not found state.
- Disabled/read-only state.

Keep the state implementation simple.

---

## 13. Final Testing Checklist

Before completing the task, verify the following.

### Page Structure

- [ ] RBAC Overview exists.
- [ ] Roles Management exists.
- [ ] Role Details exists.
- [ ] Permissions Management exists.
- [ ] Modules Management exists.
- [ ] Role Inheritance exists.
- [ ] Delegation & Permission Grants exists.

### Navigation

- [ ] All pages are connected.
- [ ] Sidebar/sub-navigation works.
- [ ] Breadcrumbs work.
- [ ] Role Details navigation works.
- [ ] Back navigation works.

### Roles

- [ ] Role listing works.
- [ ] Search works.
- [ ] Filters work.
- [ ] Create dialog works.
- [ ] Edit dialog works.
- [ ] Status confirmation works.
- [ ] Delete confirmation works.
- [ ] Role Details tabs work.
- [ ] Permission selection works.
- [ ] Permission Matrix works.

### Permissions

- [ ] Permission listing works.
- [ ] Search and filters work.
- [ ] Create dialog works.
- [ ] Edit dialog works.
- [ ] View Roles works.
- [ ] Permission Catalog works.

### Modules

- [ ] Module listing works.
- [ ] Search and filters work.
- [ ] Create dialog works.
- [ ] Edit dialog works.
- [ ] Parent-child hierarchy displays correctly.
- [ ] View Permissions works.

### Relationships

- [ ] Role Inheritance listing works.
- [ ] Add Inheritance dialog works.
- [ ] Basic validation works.
- [ ] Remove confirmation works.
- [ ] Delegation listing and forms work.
- [ ] Permission Grant listing and forms work.

### Quality

- [ ] Mock data is consistent.
- [ ] No visible button is inert.
- [ ] Empty states work.
- [ ] Validation messages work.
- [ ] Responsive layouts work.
- [ ] Existing dashboard layout remains unchanged.
- [ ] No API calls have been introduced.
- [ ] No authentication logic has been introduced.
- [ ] No backend/database files have been changed.
- [ ] Existing lint checks pass, if available.
- [ ] TypeScript checks pass, if available.
- [ ] Production build passes, if available.

---

## 14. Final Implementation Report

After completing the implementation, provide a report containing:

1. All pages created.
2. All routes created.
3. Reusable components created.
4. Mock data files created.
5. Client-side interactions implemented.
6. Responsive design completed.
7. Testing performed.
8. Lint/type-check/build results.
9. Any incomplete features or blockers.

Do not claim that a test passed unless you actually executed it.

---

## 15. Final Instructions

**Your primary responsibility is to build the complete frontend interface described in `plan.md`.**

Follow the approved page structure and implementation sequence.

Do not implement backend functionality.

Do not integrate APIs.

Do not implement authentication or authorization.

Do not add unapproved features.

Do not over-engineer the architecture.

Reuse the existing SecureGateControl design system.

Use mock data for all frontend demonstrations.

Build a clean, professional, responsive, and fully navigable Role & Permission Management interface.

**Read `plan.md` first. Follow it throughout the entire implementation.**
