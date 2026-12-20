/**
 * content.js – Multi-layer DOM & JSON-LD Extraction Script for Smart Job Tracker.
 *
 * Layer 1: Site-specific modern DOM parsers (TopCV, VietnamWorks, LinkedIn, ITviec, TopDev, CareerViet)
 * Layer 2: Schema.org JobPosting JSON-LD extraction (resilient to CSS class changes)
 * Layer 3: Smart meta/heuristic fallback with job-board noise filtering
 */

(function () {
  if (window.__SJT_CONTENT_SCRIPT_LOADED__) return;
  window.__SJT_CONTENT_SCRIPT_LOADED__ = true;

  const JOB_BOARD_NAMES = new Set([
    "topcv",
    "topcv.vn",
    "vietnamworks",
    "vietnamworks.com",
    "linkedin",
    "linkedin.com",
    "itviec",
    "itviec.com",
    "topdev",
    "topdev.vn",
    "careerviet",
    "careerviet.vn",
    "careerbuilder",
    "jobsgo",
    "jobsgo.vn",
    "glints",
    "indeed",
    "glassdoor",
    "vieclam24h",
    "joboko",
  ]);

  function cleanText(value) {
    if (!value) return "";
    return String(value).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }

  function cleanMultiline(value) {
    if (!value) return "";
    return String(value)
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function stripHtml(html) {
    if (!html) return "";
    const doc = new DOMParser().parseFromString(String(html), "text/html");
    return cleanMultiline(doc.body ? doc.body.innerText || doc.body.textContent || "" : "");
  }

  function isJobBoardName(name) {
    const normalized = cleanText(name).toLowerCase();
    if (!normalized) return true;
    for (const board of JOB_BOARD_NAMES) {
      if (normalized === board || normalized.startsWith(board + " ") || normalized.endsWith(" " + board)) {
        return true;
      }
    }
    return false;
  }

  function stripSiteSuffix(title) {
    let text = cleanText(title);
    if (!text) return "";
    text = text
      .replace(/\s*[-|–•]\s*(TopCV(\.vn)?|VietnamWorks|LinkedIn|ITviec|TopDev|CareerViet|CareerBuilder|JobsGO|Glints|Indeed|Glassdoor).*$/i, "")
      .replace(/^Tuyển\s+(dụng\s+)?/i, "")
      .trim();
    return text;
  }

  function firstText(selectors, root = document) {
    for (const selector of selectors) {
      const nodes = root.querySelectorAll(selector);
      for (const el of nodes) {
        const text = cleanText(el.innerText || el.textContent);
        if (text) return text;
      }
    }
    return "";
  }

  function firstMultiline(selectors, root = document) {
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      if (el) {
        const text = cleanMultiline(el.innerText || el.textContent);
        if (text && text.length > 30) return text;
      }
    }
    return "";
  }

  // ── JSON-LD Schema.org JobPosting Parser ───────────────────────────────────
  function findJobPostingNode(node) {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findJobPostingNode(item);
        if (found) return found;
      }
      return null;
    }
    const type = node["@type"];
    if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) {
      return node;
    }
    if (node["@graph"]) {
      return findJobPostingNode(node["@graph"]);
    }
    return null;
  }

  function formatMoney(value, currency) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return "";
    if (currency === "VND" || currency === "VNĐ") {
      if (num >= 1_000_000) {
        const millions = num / 1_000_000;
        return `${Number.isInteger(millions) ? millions : millions.toFixed(1)} triệu`;
      }
      return `${num.toLocaleString("vi-VN")} VNĐ`;
    }
    if (currency === "USD") {
      return `$${num.toLocaleString("en-US")}`;
    }
    return `${num.toLocaleString("en-US")} ${currency || ""}`.trim();
  }

  function extractFromJsonLd() {
    const result = { title: "", company: "", salary: "", location: "", notes: "" };
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent || "");
        const job = findJobPostingNode(parsed);
        if (!job) continue;

        if (job.title) result.title = cleanText(job.title);

        if (job.hiringOrganization) {
          const orgName =
            typeof job.hiringOrganization === "string"
              ? job.hiringOrganization
              : job.hiringOrganization.name;
          if (orgName && !isJobBoardName(orgName)) {
            result.company = cleanText(orgName);
          }
        }

        // Salary
        const baseSalary = job.baseSalary;
        if (baseSalary) {
          const currency = baseSalary.currency || (baseSalary.value && baseSalary.value.currency) || "";
          const val = baseSalary.value || baseSalary;
          if (typeof val === "string" || typeof val === "number") {
            result.salary = cleanText(formatMoney(val, currency) || String(val));
          } else if (val && typeof val === "object") {
            const minV = val.minValue;
            const maxV = val.maxValue;
            const singleV = val.value;
            if (minV && maxV) {
              const minStr = formatMoney(minV, currency);
              const maxStr = formatMoney(maxV, currency);
              if (minStr && maxStr) {
                result.salary =
                  currency === "VND" || currency === "VNĐ"
                    ? `${minStr.replace(/ triệu$/, "")} - ${maxStr}`
                    : `${minStr} - ${maxStr}`;
              }
            } else if (maxV) {
              result.salary = `Tới ${formatMoney(maxV, currency)}`;
            } else if (minV) {
              result.salary = `Từ ${formatMoney(minV, currency)}`;
            } else if (singleV) {
              result.salary = formatMoney(singleV, currency);
            }
          }
        }

        // Location
        const locRaw = Array.isArray(job.jobLocation) ? job.jobLocation[0] : job.jobLocation;
        if (locRaw) {
          const addr = locRaw.address || locRaw;
          if (typeof addr === "string") {
            result.location = cleanText(addr);
          } else if (addr && typeof addr === "object") {
            const parts = [addr.addressLocality, addr.addressRegion]
              .map((p) => cleanText(p))
              .filter(Boolean);
            const uniqueParts = [...new Set(parts)];
            result.location = uniqueParts.join(", ") || cleanText(addr.streetAddress);
          }
        }
        if (!result.location && job.jobLocationType === "TELECOMMUTE") {
          result.location = "Remote";
        }

        // Description
        if (job.description) {
          result.notes = stripHtml(job.description);
        }
        break;
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }
    return result;
  }

  // ── Label-value helper for Vietnamese & English info boxes ─────────────────
  function findLabeledValue(labelRegex, containerSelectors) {
    const containers = containerSelectors.length
      ? document.querySelectorAll(containerSelectors.join(", "))
      : [document.body];

    for (const container of containers) {
      if (!container) continue;
      const children = container.querySelectorAll("div, li, p, span, dt, th");
      for (const el of children) {
        if (el.children.length > 2) continue;
        const text = cleanText(el.textContent);
        if (!text || text.length > 40) continue;
        if (labelRegex.test(text)) {
          // Check next sibling first
          const next = el.nextElementSibling;
          if (next) {
            const val = cleanText(next.innerText || next.textContent);
            if (val && val.length <= 120 && !labelRegex.test(val)) return val;
          }
          // Check parent's next sibling
          if (el.parentElement && el.parentElement.nextElementSibling) {
            const val = cleanText(
              el.parentElement.nextElementSibling.innerText ||
                el.parentElement.nextElementSibling.textContent
            );
            if (val && val.length <= 120 && !labelRegex.test(val)) return val;
          }
        }
      }
    }
    return "";
  }

  function extractSalaryFromText(text) {
    if (!text) return "";
    const patterns = [
      /(?:Tới|Từ|Trên|Lên đến)?\s*\d+(?:[.,]\d+)?\s*(?:-|–|đến|~)\s*\d+(?:[.,]\d+)?\s*(?:triệu|tr|VNĐ|VND|USD|\$)/i,
      /(?:Tới|Từ|Trên|Lên đến|Up to)\s*\d+(?:[.,]\d+)?\s*(?:triệu|tr|VNĐ|VND|USD|\$)/i,
      /\$\s?\d[\d,]*(?:\s*(?:-|–|to)\s*\$?\s?\d[\d,]*)?(?:\s*\/\s*(?:yr|year|mo|month|hr))?/i,
      /\d+(?:[.,]\d+)?\s*(?:triệu|USD)(?:\s*\/\s*tháng)?/i,
      /Thỏa\s*thuận|Thoả\s*thuận|Cạnh\s*tranh|Negotiable/i,
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) return cleanText(m[0]);
    }
    return "";
  }

  // ── Site-specific DOM Parsers ──────────────────────────────────────────────
  function extractTopCV() {
    const data = { title: "", company: "", salary: "", location: "", notes: "" };

    data.title = firstText([
      "h1.job-detail__info--title",
      ".job-detail__info--title",
      ".box-header-job h1",
      "h1",
    ]);

    data.company = firstText([
      ".job-detail__company--information-item.company-name .name",
      ".company-name-label a.name",
      ".company-name-label .name",
      ".job-detail__company--information a[href*='/cong-ty/']",
      ".company-title a",
      ".company-title",
    ]);

    // Modern TopCV info cards: .job-detail__info--section
    const sections = document.querySelectorAll(".job-detail__info--section");
    for (const sec of sections) {
      const label = cleanText(
        sec.querySelector(".job-detail__info--section-content-title")?.textContent
      ).toLowerCase();
      const val = cleanText(
        sec.querySelector(".job-detail__info--section-content-value")?.textContent
      );
      if (!val) continue;
      if (label.includes("lương") || label.includes("salary")) data.salary = val;
      else if (label.includes("địa điểm") || label.includes("location")) data.location = val;
    }

    if (!data.salary) {
      data.salary =
        firstText([".job-detail__info--salary", ".box-info-job .salary"]) ||
        findLabeledValue(/^(Mức\s*lương|Thu\s*nhập|Salary)$/i, [".job-detail__info", ".job-detail__box--left"]);
    }

    if (!data.location) {
      data.location =
        firstText([".job-detail__info--location", ".box-address .content-tab"]) ||
        findLabeledValue(/^(Địa\s*điểm|Nơi\s*làm\s*việc|Location)$/i, [".job-detail__info", ".job-detail__box--left"]);
    }

    // Combine JD sections (Mô tả công việc + Yêu cầu ứng viên)
    const descBlocks = document.querySelectorAll(".job-description__item");
    if (descBlocks.length > 0) {
      const parts = [];
      for (const block of descBlocks) {
        const heading = cleanText(block.querySelector("h3, .job-description__item--title")?.textContent);
        const content = cleanMultiline(
          block.querySelector(".job-description__item--content")?.innerText || ""
        );
        if (content) {
          parts.push(heading ? `${heading}:\n${content}` : content);
        }
      }
      data.notes = parts.join("\n\n");
    }
    if (!data.notes) {
      data.notes = firstMultiline([
        ".job-detail__information-detail--content",
        ".job-description",
      ]);
    }
    return data;
  }

  function extractVietnamWorks() {
    const data = { title: "", company: "", salary: "", location: "", notes: "" };

    data.title = firstText([
      "h1[name='title']",
      "h1.job-title",
      "h1[class*='JobTitle']",
      "main h1",
      "h1",
    ]);

    data.company = firstText([
      "a[name='company']",
      "a[href*='/nha-tuyen-dung/']",
      "a[href*='/company/']",
      "[class*='CompanyName'] a",
      "[class*='company-name']",
    ]);

    data.salary =
      firstText(["span[name='salary']", "[class*='Salary'] span", "[class*='salary']"]) ||
      findLabeledValue(/^(Mức\s*lương|Salary)$/i, ["main", "section"]);

    data.location =
      firstText(["[name='location']", "[class*='Location'] a", "[class*='location']"]) ||
      findLabeledValue(/^(Địa\s*điểm|Nơi\s*làm\s*việc|Work\s*Location|Location)$/i, ["main", "section"]);

    data.notes = firstMultiline([
      "[class*='JobDescription']",
      ".job-description",
      "[class*='description']",
    ]);
    return data;
  }

  function extractLinkedIn() {
    const data = { title: "", company: "", salary: "", location: "", notes: "" };

    // Scope to the active job details pane (critical on LinkedIn split-view search pages)
    const pane =
      document.querySelector(".jobs-search__job-details--wrapper") ||
      document.querySelector(".job-view-layout") ||
      document.querySelector("main") ||
      document;

    data.title = firstText(
      [
        ".job-details-jobs-unified-top-card__job-title h1",
        ".job-details-jobs-unified-top-card__job-title a",
        ".job-details-jobs-unified-top-card__job-title",
        ".jobs-unified-top-card__job-title",
        ".top-card-layout__title",
        "h1",
      ],
      pane
    );

    data.company = firstText(
      [
        ".job-details-jobs-unified-top-card__company-name a",
        ".job-details-jobs-unified-top-card__company-name",
        ".jobs-unified-top-card__company-name a",
        ".topcard__org-name-link",
      ],
      pane
    );

    // Location in LinkedIn's primary description container: "Ho Chi Minh City, Vietnam · 2 days ago · ..."
    const primaryDesc = firstText(
      [
        ".job-details-jobs-unified-top-card__primary-description-container",
        ".job-details-jobs-unified-top-card__tertiary-description-container",
        ".topcard__flavor--bullet",
      ],
      pane
    );
    if (primaryDesc) {
      const firstSegment = cleanText(primaryDesc.split("·")[0]);
      if (firstSegment && firstSegment.length <= 100) {
        data.location = firstSegment;
      }
    }
    if (!data.location) {
      data.location = firstText(
        [".job-details-jobs-unified-top-card__bullet", ".jobs-unified-top-card__bullet"],
        pane
      );
    }

    // Salary from job insight pills or buttons
    const insightNodes = pane.querySelectorAll(
      ".job-details-jobs-unified-top-card__job-insight, .job-details-preferences-and-skills__pill, button[aria-label*='salary' i]"
    );
    for (const node of insightNodes) {
      const text = cleanText(node.innerText || node.textContent);
      const found = extractSalaryFromText(text);
      if (found) {
        data.salary = found;
        break;
      }
    }

    data.notes = firstMultiline(
      [
        "#job-details",
        ".jobs-description__content",
        ".jobs-box__html-content",
        ".show-more-less-html__markup",
      ],
      pane
    );
    return data;
  }

  function extractITviec() {
    const data = { title: "", company: "", salary: "", location: "", notes: "" };
    data.title = firstText(["h1.job-details__title", ".job-details__header h1", "h1"]);
    data.company = firstText([
      ".employer-name a",
      ".job-details__sub-title",
      "a[href*='/companies/']",
    ]);
    data.salary = firstText([".salary-text", ".job-details__salary", "[class*='salary']"]);
    data.location = firstText([".job-details__address", ".address__full-address"]);
    data.notes = firstMultiline([".job-details__overview", ".job-details__paragraph", "section.job-content"]);
    return data;
  }

  function extractTopDevOrCareerViet() {
    const data = { title: "", company: "", salary: "", location: "", notes: "" };
    data.title = firstText(["h1.job-title", "h1.title", "main h1", "h1"]);
    data.company = firstText([
      "a.job-company-name",
      "a[href*='/nha-tuyen-dung/']",
      "a[href*='/companies/']",
      ".company-name",
    ]);
    data.salary =
      firstText([".salary", "[class*='salary']"]) ||
      findLabeledValue(/^(Mức\s*lương|Lương|Salary)$/i, ["main", "section"]);
    data.location =
      firstText([".location", ".map a", "[class*='location']"]) ||
      findLabeledValue(/^(Địa\s*điểm|Nơi\s*làm\s*việc|Location)$/i, ["main", "section"]);
    data.notes = firstMultiline([".job-description", ".detail-row", "#job-description", "article"]);
    return data;
  }

  function mergePrefer(primary, secondary) {
    return {
      title: primary.title || secondary.title || "",
      company: primary.company || secondary.company || "",
      salary: primary.salary || secondary.salary || "",
      location: primary.location || secondary.location || "",
      notes: primary.notes || secondary.notes || "",
    };
  }

  function extractJobData() {
    const url = window.location.href;
    const hostname = window.location.hostname.toLowerCase();

    const jsonLd = extractFromJsonLd();
    let dom = { title: "", company: "", salary: "", location: "", notes: "" };
    let preferDomOverJsonLd = false;

    if (hostname.includes("topcv.vn")) {
      dom = extractTopCV();
    } else if (hostname.includes("vietnamworks.com")) {
      dom = extractVietnamWorks();
    } else if (hostname.includes("linkedin.com")) {
      dom = extractLinkedIn();
      // LinkedIn SPA search view updates DOM without updating JSON-LD
      preferDomOverJsonLd = true;
    } else if (hostname.includes("itviec.com")) {
      dom = extractITviec();
    } else if (hostname.includes("topdev.vn") || hostname.includes("careerviet.vn")) {
      dom = extractTopDevOrCareerViet();
    }

    const merged = preferDomOverJsonLd
      ? mergePrefer(dom, jsonLd)
      : {
          // Prefer DOM for title/salary/location when site parser found clean values,
          // and JSON-LD for company (very reliable) & missing fields
          title: dom.title || jsonLd.title,
          company: (!isJobBoardName(dom.company) ? dom.company : "") || jsonLd.company,
          salary: dom.salary || jsonLd.salary,
          location: dom.location || jsonLd.location,
          notes: dom.notes && dom.notes.length >= 60 ? dom.notes : jsonLd.notes || dom.notes,
        };

    // ── Generic Fallbacks ────────────────────────────────────────────────────
    if (!merged.title) {
      const h1 = firstText(["main h1", "article h1", "h1"]);
      const ogTitle = document.querySelector("meta[property='og:title']")?.getAttribute("content");
      merged.title = stripSiteSuffix(h1 || ogTitle || document.title);
    } else {
      merged.title = stripSiteSuffix(merged.title);
    }

    if (!merged.company || isJobBoardName(merged.company)) {
      merged.company = "";
      // Try parsing "Job Title - Company Name - Site" or "Job Title tại Company Name"
      const docTitle = cleanText(document.title);
      const taiMatch = docTitle.match(/\btại\s+([^|\-–•]+)/i);
      if (taiMatch && !isJobBoardName(taiMatch[1])) {
        merged.company = cleanText(taiMatch[1]);
      } else {
        const parts = docTitle
          .split(/\s*[-|–•]\s*/)
          .map((p) => cleanText(p))
          .filter((p) => p && !isJobBoardName(p) && p.toLowerCase() !== merged.title.toLowerCase());
        if (parts.length > 0) {
          merged.company = parts[0];
        }
      }
    }

    if (!merged.salary) {
      merged.salary =
        findLabeledValue(/^(Mức\s*lương|Thu\s*nhập|Salary)$/i, ["main", "body"]) ||
        extractSalaryFromText(merged.notes.slice(0, 600));
    }

    if (!merged.location) {
      merged.location = findLabeledValue(/^(Địa\s*điểm|Nơi\s*làm\s*việc|Location)$/i, ["main", "body"]);
    }

    if (!merged.notes) {
      const ogDesc =
        document.querySelector("meta[property='og:description']")?.getAttribute("content") ||
        document.querySelector("meta[name='description']")?.getAttribute("content") ||
        "";
      merged.notes = cleanMultiline(ogDesc);
    }

    return {
      title: cleanText(merged.title).slice(0, 200),
      company: cleanText(merged.company).slice(0, 150),
      salary: cleanText(merged.salary).slice(0, 80),
      location: cleanText(merged.location).slice(0, 150),
      url: url,
      notes: cleanMultiline(merged.notes).slice(0, 2000),
    };
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "EXTRACT_JOB_DETAILS") {
      try {
        sendResponse(extractJobData());
      } catch {
        sendResponse({
          title: stripSiteSuffix(document.title),
          company: "",
          salary: "",
          location: "",
          url: window.location.href,
          notes: "",
        });
      }
    }
    return true;
  });
})();
