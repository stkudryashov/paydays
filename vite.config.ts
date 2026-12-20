import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const pages = mode === 'pages'
  return {
    base: './',
    plugins: [
      react(),
      {
        name: 'offline-policy',
        apply: 'build',
        transformIndexHtml(html) {
          const webTags = pages
            ? `
    <link rel="manifest" href="./manifest.webmanifest">
    <meta name="theme-color" content="#6c4aef">
    <meta name="apple-mobile-web-app-title" content="Оклад">
    <meta name="mobile-web-app-capable" content="yes">
    <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
    <meta name="description" content="Календарь зарплаты, аванса и отпускных с учётом НДФЛ и праздников РФ. Работает без интернета после первой загрузки.">`
            : ''
          return html.replace(
            '<head>',
            `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src ${pages ? "'self'" : "'none'"}; worker-src ${pages ? "'self'" : "'none'"}; object-src 'none'; base-uri 'none'; frame-src 'none'">${webTags}`,
          )
        },
      },
    ],
  }
})
