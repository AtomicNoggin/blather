import './globals.css';
import { THEME_INIT_SCRIPT } from '@/lib/theme';
import { LocaleProvider } from '@/i18n';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint to avoid a light->dark flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* Vendored Font Awesome (free 6.5.2), same source the playground uses.
 Served from /public so all.min.css's../webfonts/* paths resolve. */}
        <link rel="stylesheet" href="/fontawesome/css/all.min.css" />
      </head>
      <body>
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
