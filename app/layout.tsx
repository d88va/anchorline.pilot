import "./globals.css";
import SiteNav from "./site-nav";

export const metadata = { title: "Anchorline Capital pilot", description: "News-driven paper trading. Pretend money only." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
      <body style={{ margin: 0 }}>
        <SiteNav />
        {children}
      </body>
    </html>
  );
}
