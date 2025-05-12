import { Inter } from 'next/font/google';
import './globals.css';
import { NotesProvider } from '@/contexts/NotesContext';
import RootLayoutClient from '@/components/RootLayoutClient';
import { GlobalErrorBoundary } from '@/components/GlobalErrorBoundary';

const inter = Inter({ subsets: ['latin'] });

// Add global error handlers
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    // Only log if it's not a message channel error (which we expect)
    if (!event.reason?.message?.includes('message channel closed')) {
      console.error('Unhandled promise rejection:', event.reason);
    }
    // Prevent the error from showing in the console
    event.preventDefault();
  });
}

export const metadata = {
  title: 'Clinical Notes',
  description: 'AI-powered clinical notes application',
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
    apple: '/favicon.svg',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body className={inter.className} suppressHydrationWarning>
        <GlobalErrorBoundary>
          <NotesProvider>
            <RootLayoutClient fontFamily={inter.style.fontFamily}>
              {children}
            </RootLayoutClient>
          </NotesProvider>
        </GlobalErrorBoundary>
      </body>
    </html>
  );
} 