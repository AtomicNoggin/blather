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

### Offline email storage

The offline email storage module saves settings and MJML together in IndexedDB
on this device. The image is stored as a URL, not downloaded. Data is not
synchronized or backed up and can be removed by clearing site data. The module
is not yet connected to the UI.

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run ESLint
- `npm run test:offline` - Run IndexedDB storage tests (Node.js 22.18 or later)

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
