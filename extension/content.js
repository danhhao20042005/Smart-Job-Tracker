/**
 * content.js – DOM Extraction Script for Smart Job Tracker Chrome Extension.
 *
 * Automatically extracts Job Title, Company Name, Salary, Location, and Notes
 * from TopCV, VietnamWorks, LinkedIn, or generic job postings.
 */

function extractJobData() {
  const url = window.location.href;
  const hostname = window.location.hostname;

  let title = "";
  let company = "";
  let salary = "";
  let location = "";
  let notes = "";

  // ── 1. TopCV Parser ────────────────────────────────────────────────────────
  if (hostname.includes("topcv.vn")) {
    const titleEl = document.querySelector(".job-detail__info--title, .job-title, h1");
    if (titleEl) title = titleEl.textContent.trim();

    const companyEl = document.querySelector(".company-name, .company-title, a[href*='/cong-ty/']");
    if (companyEl) company = companyEl.textContent.trim();

    const salaryEl = document.querySelector(".job-detail__info--salary, .salary, .job-salary");
    if (salaryEl) salary = salaryEl.textContent.trim();

    const locationEl = document.querySelector(".job-detail__info--location, .location, .address");
    if (locationEl) location = locationEl.textContent.trim();

    const descEl = document.querySelector(".job-description, .job-detail__information-detail");
    if (descEl) notes = descEl.innerText.slice(0, 1000).trim();
  }

  // ── 2. VietnamWorks Parser ──────────────────────────────────────────────────
  else if (hostname.includes("vietnamworks.com")) {
    const titleEl = document.querySelector("h1.job-title, h1[class*='job-title'], h1");
    if (titleEl) title = titleEl.textContent.trim();

    const companyEl = document.querySelector(".company-name, a[class*='company-name']");
    if (companyEl) company = companyEl.textContent.trim();

    const salaryEl = document.querySelector(".salary, [class*='salary']");
    if (salaryEl) salary = salaryEl.textContent.trim();

    const locationEl = document.querySelector(".location, [class*='location']");
    if (locationEl) location = locationEl.textContent.trim();

    const descEl = document.querySelector(".job-description, [class*='description']");
    if (descEl) notes = descEl.innerText.slice(0, 1000).trim();
  }

  // ── 3. LinkedIn Parser ──────────────────────────────────────────────────────
  else if (hostname.includes("linkedin.com")) {
    const titleEl = document.querySelector(
      ".job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, h1"
    );
    if (titleEl) title = titleEl.textContent.trim();

    const companyEl = document.querySelector(
      ".job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name"
    );
    if (companyEl) company = companyEl.textContent.trim();

    const bullets = document.querySelectorAll(
      ".job-details-jobs-unified-top-card__bullet, .jobs-unified-top-card__bullet"
    );
    if (bullets.length > 0) {
      location = bullets[0].textContent.trim();
    }

    const salaryEl = document.querySelector(".job-details-jobs-unified-top-card__job-insight");
    if (salaryEl && salaryEl.textContent.includes("$")) {
      salary = salaryEl.textContent.trim();
    }

    const descEl = document.querySelector("#job-details, .jobs-description__content");
    if (descEl) notes = descEl.innerText.slice(0, 1000).trim();
  }

  // ── 4. Generic Fallback Parser ──────────────────────────────────────────────
  if (!title) {
    const h1 = document.querySelector("h1");
    const ogTitle = document.querySelector("meta[property='og:title']");
    title = (h1 ? h1.textContent : (ogTitle ? ogTitle.getAttribute("content") : document.title)) || "";
    title = title.replace(/\s+/g, " ").trim();
  }

  if (!company) {
    const ogSite = document.querySelector("meta[property='og:site_name']");
    if (ogSite) {
      company = ogSite.getAttribute("content") || "";
    } else {
      // Heuristic: try splitting title by '-', '|', 'at'
      const parts = document.title.split(/[-|–•]/);
      if (parts.length > 1) {
        company = parts[parts.length - 1].trim();
      }
    }
  }

  if (!notes) {
    const ogDesc = document.querySelector("meta[property='og:description'], meta[name='description']");
    if (ogDesc) notes = ogDesc.getAttribute("content") || "";
  }

  return {
    title: title.slice(0, 200),
    company: company.slice(0, 150),
    salary: salary.slice(0, 80),
    location: location.slice(0, 150),
    url: url,
    notes: notes.slice(0, 2000),
  };
}

// Listen for message from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "EXTRACT_JOB_DETAILS") {
    const data = extractJobData();
    sendResponse(data);
  }
  return true;
});

