"use client";
import "./globals.css";
import "react-toastify/dist/ReactToastify.css";
import ThemeProvider from "../components/ThemeProvider";
import ThemeSwitcher from "../components/ThemeSwitcher";
import ApiHealthProvider from "../components/ApiHealthProvider";
import UpdateProvider from "../components/UpdateProvider";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-mesh">
        <ThemeProvider>
          <div className="fixed inset-0 w-full h-full overflow-hidden">
            <div className="absolute inset-0 opacity-20">
              <svg
                width="100%"
                height="100%"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <pattern
                    id="smallGrid"
                    width="20"
                    height="20"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 20 0 L 0 0 0 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="0.5"
                      opacity="0.2"
                    />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#smallGrid)" />
              </svg>
            </div>
          </div>

          <main className="w-full relative z-10 overflow-x-hidden">
            <ApiHealthProvider>
              <div className="page-enter-active">{children}</div>
            </ApiHealthProvider>
          </main>

          <ThemeSwitcher />
          <div className="fixed bottom-0 w-full h-12 bg-gradient-to-t from-background/80 to-transparent z-10 pointer-events-none"></div>
          <UpdateProvider />
        </ThemeProvider>
      </body>
    </html>
  );
}
