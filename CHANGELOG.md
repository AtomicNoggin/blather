# Changelog

All notable changes to Blather are documented in this file.

## [0.1.0] - 2026-11-26

### WEEK 1: Proof of Concept

Initial release of Blather — a full-featured dual-mode MJML editor built with GrapesJS, ProseMirror, and Next.js.

### Added

#### Editor Modes

- **Basic Editor** - Visual WYSIWYG canvas powered by GrapesJS for drag-and-drop MJML component authoring
- **Code Editor** - Live MJML source editor with real-time HTML compilation and diagnostics
- **Mode Switching** - Seamless transitions between editors with View Transitions API morphing (fallback to instant swap)
- **Source Synchronization** - Latest MJML synced when switching modes; no data loss or stale previews

#### MJML Support

- Full MJML 4.x component library via grapesjs-mjml plugin
- Live HTML compilation with error/warning diagnostics
- Self-closing tag normalization on import/export
- MJML-aware AST parsing and serialization

#### Code Editing

- **CodeMirror Integration** - Syntax-highlighted MJML source editing with language support
- **Formatting** - HTML beautification with configurable:
  - Indent size (0-8 spaces)
  - Line wrapping (40-160 chars)
  - Attribute wrapping
- **Preview Output** - Read-only view of compiled HTML:
  - Raw or minified output toggle
  - Lossless minification verification via visual diff
  - Copy-to-clipboard with feedback

#### Preview & Rendering

- **Responsive Device Preview** - Desktop (1024px) and mobile (375px) viewport modes
- **Live Compilation** - 300ms debounced compile on source changes
- **Diagnostics** - Full diagnostic list with:
  - Error/warning/info severity levels
  - Line:column location tracking
  - MJML tag name annotation
  - Compile crash messages with error details

#### Theme System

- **Color Mode Switcher** - Auto/Light/Dark modes
- **OS Preference Sync** - Auto mode respects system dark/light preference
- **Persistence** - Theme choice saved to localStorage, restored on return
- **Data Attributes** - Clean `<html data-theme>` API for CSS theming

#### Internationalization (i18n)

- **Dependency-Free** - Custom ~200-line i18n layer with zero external dependencies
- **Type-Safe** - TypeScript `satisfies` enforces translation completeness
- **Namespace Binding** - `useTranslations('code')` scopes catalog lookups
- **Variable Interpolation** - `{message}` placeholder substitution in strings
- **Plural Support** - Array syntax `['singular', 'plural']` with count variable
- **Dev/Prod Behavior** - Fail-loud in development, graceful fallback in production
- **GrapesJS Integration** - Locale catalog plumbed into editor initialization
- **Extensible** - Single new file (locales/fr.ts) to add a language

#### UI Components

- **TopBar** - Mode selector, template name, compile status, device switcher, save button
- **LeftPanel** - Tabbed interface for Blocks, Layers managers (GrapesJS delegates)
- **RightPanel** - Traits and Styles inspectors (GrapesJS delegates)
- **Canvas** - GrapesJS visual editor with MJML preview iframe
- **Resizers** - Draggable horizontal/vertical separators for panel width/height tuning

#### Developer Experience

- **Full TypeScript** - 100% typed codebase with strict mode
- **Next.js App Router** - Modern React Server Components + Client boundaries
- **Build System** - Turbopack-based dev, production build with static + dynamic routes
- **Code Quality** - ESLint + Prettier configured; Husky pre-commit hooks
- **Git Workflow** - Conventional commits with Copilot co-author trailer

#### Architecture

- **React Context** - Editor state centralized in EditorProvider (templateId, mode, device, etc.)
- **Imperative Bridges** - Code editor exposes getSource/setSource handle for mode flips
- **CSS Modules + BEM** - Scoped styling with responsive grid layouts
- **View Transitions** - Smooth canvas→preview morphing on mode switches
- **LocalStorage** - Persistence for theme, code editor settings

### Technology Stack

- **Frontend**: React 19, Next.js 16.4
- **Editor**: GrapesJS 0.21, GrapesJS MJML plugin, ~~GrapesJS ProseMirror~~
- **Code Editor**: CodeMirror 6
- **Styling**: CSS Grid, CSS custom properties, media queries
- **Build**: Turbopack, TypeScript, ESLint, Prettier
- **Backend**: Node.js (placeholder API routes)

### Project Structure

```
src/
├── app/                      # Next.js app directory
│   ├── layout.tsx            # Root layout with LocaleProvider
│   ├── page.tsx              # Home page with dynamic GrapesJSEditor
│   ├── globals.css           # Global styles, View Transitions
│   └── [routes]              # API endpoints (export, templates)
├── components/
│   ├── GrapesJSEditor/       # Editor shell and UI
│   │   ├── EditorContext.tsx # State + GrapesJS initialization
│   │   ├── EditorShell.tsx   # Layout composition
│   │   ├── TopBar.tsx        # Mode/device/save controls
│   │   ├── Canvas.tsx        # GrapesJS mount point
│   │   ├── LeftPanel.tsx     # Blocks/Layers tabs
│   │   ├── RightPanel.tsx    # Traits/Styles inspectors
│   │   ├── CodeEditorPanel.tsx # CodeMirror + preview
│   │   └── [utilities]       # Resizers, type defs, settings
│   └── ThemeSwitch.tsx       # Theme mode menu
├── i18n/                     # Internationalization
│   ├── locales/en.ts         # English catalog (defines Messages type)
│   ├── types.ts              # LocaleCode & Messages type defs
│   ├── config.ts             # LOCALES registry
│   ├── messages.ts           # translate() + lookup
│   ├── LocaleProvider.tsx    # Context + useTranslations hook
│   └── index.ts              # Barrel export
├── lib/                      # Utilities
│   ├── theme.ts              # Theme detection + application
│   ├── api.ts                # Fetch wrappers for backend
│   ├── htmlMinifier.ts       # HTML minification
│   └── [helpers]
└── server/                   # Node.js backend
    └── server.ts             # Express app (dev mode)

packages/
├── mjml-code-editor/         # MJML CodeMirror editor
│   ├── src/
│   │   ├── controller.ts     # MjmlEditorController
│   │   ├── language/mjml.ts  # CodeMirror MJML mode
│   │   ├── preview.ts        # HTML preview rendering
│   │   ├── react/codeMirror.tsx # React wrapper
│   │   ├── types.ts          # Type definitions
│   │   ├── sample.ts         # Sample MJML
│   │   └── [utilities]
│   └── package.json
└── grapesjs-mjml/            # Vendored GrapesJS MJML plugin
    └── [source]
```

### Known Limitations

- **English-only by default** - i18n layer is ready but locale switcher UI not yet implemented
- **No persistence** - Email designs are not saved to database (API stubs exist)
- **No authentication** - Public editor; no user accounts or permissions
- **No multi-user** - Single-user editing; no real-time collaboration
- **GrapesJS panels delegated** - Blocks/Layers/Traits/Styles rely on GrapesJS defaults; custom tweaking deferred
- **No table/invoice support** - MJML `<mj-table>` and `<mj-invoice>` not yet wired (future: custom MJML tags)

### Future Work

- [ ] Database persistence (versioned MJML, published HTML snapshots)
- [ ] WebSocket quicksave (automerge for multi-user editing)
- [ ] User authentication & account management
- [ ] Email sending (Mailchimp integration)
- [ ] Link validation in compiled HTML
- [ ] Table/invoice component support
- [ ] Additional language translations (French, Spanish, etc.)
- [ ] Schema export for autocomplete/validation
- [ ] Custom MJML tag extensibility
- [ ] Component library/templates
- [ ] Collaborative editing indicators

### Contributors

- Copilot (initial POC architecture & implementation)

---

[0.1.0]: https://github.com/AtomicNoggin/blather/releases/tag/0.1.0
