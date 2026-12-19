import "./globals.css";

export const metadata = { title: "OpsPulse · Service overview", description: "Daily service health and spend" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Restore the saved theme before the browser paints the dashboard. */}
        <script dangerouslySetInnerHTML={{ __html: `try {
          if (localStorage.getItem("opspulse-theme") === "light") document.documentElement.dataset.theme = "light";
        } catch {}` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
