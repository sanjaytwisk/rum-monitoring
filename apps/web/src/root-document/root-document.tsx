import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";

/** The HTML document every page renders into. */
export function RootDocument() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
