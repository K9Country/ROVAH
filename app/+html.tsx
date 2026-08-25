import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <title>Private Fenced Dog Parks & Dog Runs | ROVAH</title>
        <meta name="description" content="Find and reserve private dog parks, fenced dog parks, secure dog runs, and off-leash dog play spaces in Northville, Michigan." />
        <meta name="google-site-verification" content="9CRdtOX4xJ_n7RZuEyWmhmvIIn4kMO1ZUeL0oO3vKzk" />
        <link rel="canonical" href="https://rovah.dog/" />
        <meta property="og:site_name" content="ROVAH" />
        <meta property="og:title" content="ROVAH | Private Fenced Dog Parks & Dog Runs" />
        <meta property="og:description" content="Private dog parks, fenced dog runs, and secure off-leash play spaces in Northville, Michigan." />
        <meta property="og:url" content="https://rovah.dog/" />
        <meta property="og:type" content="website" />
        <meta name="theme-color" content="#0F3B24" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="ROVAH" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/rovah-pwa-192.png" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'ROVAH',
              alternateName: 'ROVAH Freedom for Dogs',
              url: 'https://rovah.dog/',
              logo: 'https://rovah.dog/rovah-pwa-512.png',
              description: 'A marketplace for reserving private spaces where dogs can run, play, and Unleash.',
            }),
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: serviceWorkerBootstrap }} />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}

const serviceWorkerBootstrap = `
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // ROVAH remains usable in a normal browser if registration is blocked.
      });
    });
  }
`;
