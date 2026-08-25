import { router } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect } from 'react';

/** Redirects an earlier public URL home and prevents it from being indexed. */
export default function RetiredNorthvillePage() {
  useEffect(() => {
    router.replace('/');
  }, []);

  return (
    <Head>
      <title>ROVAH | Private Dog Parks & Fenced Dog Spaces</title>
      <meta name="robots" content="noindex, follow" />
      <meta httpEquiv="refresh" content="0;url=https://rovah.dog/" />
      <link rel="canonical" href="https://rovah.dog/" />
    </Head>
  );
}
