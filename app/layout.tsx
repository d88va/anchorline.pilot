export const metadata = { title: "Anchorline Capital pilot", description: "Paper-trading news pilot" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
