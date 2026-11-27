# Blather - GrapesJS Editor with MJML & ProseMirror

A modern web application built with Next.js (frontend) and Node.js/Express (backend), featuring the GrapesJS visual editor with MJML support.

## Features

- **Next.js App Router**: Modern React framework with server-side rendering capabilities
- **GrapesJS Visual Editor**: Drag-and-drop website/email builder
- **MJML Support**: Built-in MJML email templates
- **ProseMirror Integration**: Rich text editing capabilities
- **Node.js Backend**: REST API for content management
- **Tailwind CSS**: Utility-first CSS framework
- **TypeScript**: Type-safe development experience

## Project Structure

```
blather/
├── src/
│ ├── app/ # Next.js app router (routes, layouts, pages)
│ ├── components/ # React components
│ ├── backends/ # Node.js backend utilities
│ └── lib/ # Shared libraries
├── public/ # Static assets
├── uploads/ # Uploaded files (created automatically)
├── next.config.mjs # Next.js configuration
├── package.json # Dependencies and scripts
└── README.md # This file
```

## Getting Started

### Prerequisites

- Node.js 18.x or later
- npm or yarn package manager

### Installation

1. Clone the [ProseMirror fork](https://github.com/AtomicNoggin/grapesjs-prosemirror)
   alongside Blather as `../grapesjs-prosemirror`. The
   `packages/grapesjs-prosemirror` link resolves to that sibling checkout.
   Install its dependencies and build it:

```bash
cd ../grapesjs-prosemirror
npm install --no-package-lock
npm run build
cd ../blather
```

2. Install Blather's dependencies:

```bash
npm install
```

3. Start the development server:

```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000) in your browser to see the application.

### Offline emails

Create an email from the offline list, then select Save Changes in settings to
save it and enter the editor. Save Changes in the editor creates a new MJML
version. Save & Close saves and returns to the list. The editor's Previous
versions menu can load an older version into the draft; save it to create a
new version. Saving settings updates the latest stored version's metadata
without saving unsaved editor-body changes.

The database schema changed without migration. Delete the old `blather`
IndexedDB database in browser developer tools before using this version.
The temporary user ID in local storage will be replaced by authentication and
is not a security boundary. Data stays in this browser on this device; it is
not synchronized or backed up. The summary image is stored as a URL, not
downloaded.

Editing the title, summary, or image URL updates the MJML head and its Open
Graph and Twitter metadata. The email language sets the MJML root's `lang` and,
when available, `dir` attributes; selecting (none) removes both.
Add email language tags to
`src/lib/emailLocales.ts` with their text direction; this list is separate from
application UI translations.
In the code editor, direct `mj-title`, `mj-preview`, and `mj-raw` children of
`mj-head` are read-only; title and preview can be changed in email settings.
Lines containing these elements show a lock icon in place of their line number.
Formatting can adjust their markup when it preserves the content; otherwise
those elements retain their original formatting.
Title and preview length recommendations are advisory and do not prevent saving.

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run ESLint
- `npm run test:offline` - Run IndexedDB storage tests (Node.js 22.18 or later)
- `npm run test:metadata` - Run MJML metadata tests (Node.js 22.18 or later)

## API Endpoints

### Health Check

- `GET /api/health` - Server health status

### Templates

- `GET /api/templates` - Get all available templates
- `POST /api/templates` - Create a new template

### Export

- `POST /api/export` - Export content with optional files

## Configuration

### Environment Variables

Create a `.env.local` file in the root directory:

```env
PORT=3000
DATABASE_URL=your_database_connection_string
```

### Customizing GrapesJS

Edit `src/components/GrapesJSEditor.tsx` to customize:

- Available plugins
- Canvas styles
- Storage settings
- Component configurations

## Technology Stack

- **Frontend**: Next.js 14, React 18, TypeScript, TailwindCSS
- **Editor**: GrapesJS v0.21+, GrapesJS MJML Plugin
- **Backend**: Node.js, Express (via Next.js API routes)
- **Database**: PostgreSQL/MongoDB (configure based on needs)
- **File Storage**: Local filesystem / Cloud storage (S3, etc.)

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the ISC License.

## Support

For support, please open an issue in the GitHub repository or contact the maintainer.
