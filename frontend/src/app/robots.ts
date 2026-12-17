import type { MetadataRoute } from "next";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://smartjobtracker.vn";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/login", "/register", "/terms", "/privacy"],
        disallow: ["/dashboard", "/dashboard/*", "/admin", "/admin/*", "/recruiter", "/recruiter/*", "/api", "/api/*"],
      },
    ],
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
