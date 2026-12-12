export const metadata = {
  title: 'Trade Journal',
  description: 'Log trades, auto-tag the pattern behind each one, see what actually works.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, background: '#0f1115', color: '#e6e8eb' }}>
        {children}
      </body>
    </html>
  );
}
