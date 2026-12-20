/**
 * popup.js – Chrome Extension Popup Logic.
 *
 * Coordinates authentication state, DOM data extraction, and
 * direct API calls to Smart Job Tracker backend.
 */

const DEFAULT_SERVER_URL = "http://localhost:8000";
const FRONTEND_URL = "http://localhost:3000";

const alertBox = document.getElementById("alert-box");
const authView = document.getElementById("auth-view");
const saveView = document.getElementById("save-view");
const userDisplay = document.getElementById("user-display");

// Inputs
const serverUrlInput = document.getElementById("server-url");
const loginEmailInput = document.getElementById("login-email");
const loginPasswordInput = document.getElementById("login-password");
const btnLogin = document.getElementById("btn-login");
const btnLogout = document.getElementById("btn-logout");

const jobTitleInput = document.getElementById("job-title");
const jobCompanyInput = document.getElementById("job-company");
const jobLocationInput = document.getElementById("job-location");
const jobSalaryInput = document.getElementById("job-salary");
const jobStatusSelect = document.getElementById("job-status");
const jobUrlInput = document.getElementById("job-url");
const jobNotesInput = document.getElementById("job-notes");
const btnSaveJob = document.getElementById("btn-save-job");
const btnOpenDashboard = document.getElementById("btn-open-dashboard");

function showAlert(message, type = "error") {
  alertBox.className = `alert alert-${type}`;
  alertBox.textContent = message;
  alertBox.style.display = "block";
  setTimeout(() => {
    alertBox.style.display = "none";
  }, 4000);
}

// ── Check Auth State ──────────────────────────────────────────────────────────
async function init() {
  chrome.storage.local.get(["token", "user_email", "server_url"], (data) => {
    const serverUrl = data.server_url || DEFAULT_SERVER_URL;
    serverUrlInput.value = serverUrl;

    if (!data.token) {
      authView.classList.remove("hidden");
      saveView.classList.add("hidden");
    } else {
      authView.classList.add("hidden");
      saveView.classList.remove("hidden");
      userDisplay.textContent = data.user_email || "Đã đăng nhập";

      // Trigger automatic DOM extraction on the active tab
      extractFromActiveTab();
    }
  });
}

function applyExtractedData(response, fallbackUrl) {
  jobTitleInput.value = (response && response.title) || "";
  jobCompanyInput.value = (response && response.company) || "";
  jobLocationInput.value = (response && response.location) || "";
  jobSalaryInput.value = (response && response.salary) || "";
  jobUrlInput.value = (response && response.url) || fallbackUrl || "";
  jobNotesInput.value = (response && response.notes) || "";
}

// ── Extract from Active Tab ───────────────────────────────────────────────────
function extractFromActiveTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs || !tabs[0] || !tabs[0].id) return;
    const activeTab = tabs[0];
    const tabUrl = activeTab.url || "";

    chrome.tabs.sendMessage(activeTab.id, { action: "EXTRACT_JOB_DETAILS" }, (response) => {
      if (!chrome.runtime.lastError && response) {
        applyExtractedData(response, tabUrl);
        return;
      }

      // Auto-inject content.js if the tab was opened before the extension was loaded/reloaded
      if (/^https?:\/\//i.test(tabUrl) && chrome.scripting) {
        chrome.scripting.executeScript(
          { target: { tabId: activeTab.id }, files: ["content.js"] },
          () => {
            if (chrome.runtime.lastError) {
              jobUrlInput.value = tabUrl;
              return;
            }
            chrome.tabs.sendMessage(activeTab.id, { action: "EXTRACT_JOB_DETAILS" }, (retryResponse) => {
              if (!chrome.runtime.lastError && retryResponse) {
                applyExtractedData(retryResponse, tabUrl);
              } else {
                jobUrlInput.value = tabUrl;
              }
            });
          }
        );
      } else {
        jobUrlInput.value = tabUrl;
      }
    });
  });
}

// ── Handle Login ─────────────────────────────────────────────────────────────
btnLogin.addEventListener("click", async () => {
  const serverUrl = (serverUrlInput.value || DEFAULT_SERVER_URL).replace(/\/$/, "");
  const email = loginEmailInput.value.trim();
  const password = loginPasswordInput.value;

  if (!email || !password) {
    showAlert("Vui lòng nhập email và mật khẩu.");
    return;
  }

  btnLogin.disabled = true;
  btnLogin.textContent = "Đang xác thực...";

  try {
    const formData = new URLSearchParams();
    formData.append("username", email);
    formData.append("password", password);

    const response = await fetch(`${serverUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData,
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.detail || "Đăng nhập không thành công.");
    }

    const resData = await response.json();
    const token = resData.access_token;
    const userEmail = resData.user?.email || email;

    chrome.storage.local.set(
      { token: token, user_email: userEmail, server_url: serverUrl },
      () => {
        showAlert("Đăng nhập thành công!", "success");
        init();
      }
    );
  } catch (error) {
    showAlert(error.message || "Lỗi kết nối tới máy chủ.");
  } finally {
    btnLogin.disabled = false;
    btnLogin.textContent = "🔑 Đăng nhập";
  }
});

// ── Handle Logout ────────────────────────────────────────────────────────────
btnLogout.addEventListener("click", () => {
  chrome.storage.local.remove(["token", "user_email"], () => {
    init();
  });
});

// ── Handle Save Job ──────────────────────────────────────────────────────────
btnSaveJob.addEventListener("click", async () => {
  const title = jobTitleInput.value.trim();
  const company = jobCompanyInput.value.trim();

  if (!title || !company) {
    showAlert("Vui lòng điền Vị trí và Tên công ty.");
    return;
  }

  btnSaveJob.disabled = true;
  btnSaveJob.textContent = "Đang lưu vào hệ thống...";

  chrome.storage.local.get(["token", "server_url"], async (data) => {
    const token = data.token;
    const serverUrl = data.server_url || DEFAULT_SERVER_URL;

    if (!token) {
      showAlert("Phiên làm việc hết hạn, vui lòng đăng nhập lại.");
      init();
      return;
    }

    const payload = {
      position_title: title,
      company_name: company,
      location: jobLocationInput.value.trim() || null,
      salary_range: jobSalaryInput.value.trim() || null,
      status: jobStatusSelect.value || "SAVED",
      job_url: jobUrlInput.value.trim() || null,
      notes: jobNotesInput.value.trim() || null,
    };

    try {
      const response = await fetch(`${serverUrl}/api/v1/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.detail || "Không thể lưu bài tuyển dụng.");
      }

      showAlert("🎉 Đã lưu bài tuyển dụng vào Smart Job Tracker thành công!", "success");
    } catch (err) {
      showAlert(err.message || "Lỗi lưu công việc.");
    } finally {
      btnSaveJob.disabled = false;
      btnSaveJob.textContent = "🚀 Lưu vào Smart Job Tracker";
    }
  });
});

// ── Open Dashboard ───────────────────────────────────────────────────────────
btnOpenDashboard.addEventListener("click", () => {
  chrome.tabs.create({ url: `${FRONTEND_URL}/dashboard/jobs` });
});

// Run init
init();

