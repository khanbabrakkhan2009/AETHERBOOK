
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

let token = localStorage.getItem("aether_token") || "";
let user = JSON.parse(localStorage.getItem("aether_user") || "null");
let authMode = "login";

const root = $("#pageRoot");

// API REQUEST HANDLER
async function api(path, opts = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(opts.headers || {})
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const url = path +
        (path.includes("?") ? "&" : "?") +
        `token=${encodeURIComponent(token)}`;

    const response = await fetch(url, {
        ...opts,
        headers
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        let message = data.detail || data.message || "Something went wrong.";

        if (Array.isArray(message)) {
            message = message.map(item => {
                if (typeof item === "object") {
                    return item.msg || JSON.stringify(item);
                }
                return String(item);
            }).join(", ");
        } else if (typeof message === "object") {
            message = JSON.stringify(message);
        }

        throw new Error(String(message));
    }

    return data;
}

// HTML SAFETY
function esc(s = "") {
    return String(s).replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}

// MODAL
function modal(id, show = true) {
    $("#" + id)?.classList.toggle("show", show);
}

// AUTHENTICATION MODE
function setAuth(mode) {
    authMode = mode;

    $$(".tabs button").forEach(button => {
        button.classList.toggle("active", button.dataset.mode === mode);
    });

    $("#nameLabel")?.classList.toggle("hidden", mode !== "register");

    if ($("#authName")) {
        $("#authName").required = mode === "register";
    }

    if ($("#authSubmit")) {
        $("#authSubmit").textContent =
            mode === "register" ? "Create account" : "Sign in";
    }

    if ($("#modalTitle")) {
        $("#modalTitle").textContent =
            mode === "register"
                ? "Create your place in the story"
                : "Welcome back to Aetherbook";
    }

    if ($("#authMessage")) {
        $("#authMessage").textContent = "";
    }
}

// NAVIGATION USER
function navUser() {
    const el = $("#navActions");
    if (!el) return;

    if (user) {
        el.innerHTML = `
            <a class="text-btn" href="/account">
                ${esc(user.name)} · My account
            </a>

            ${user.role === "admin"
                ? '<a class="text-btn" href="/admin">Admin</a>'
                : ""}

            <button class="gold-btn small" id="logoutBtn">
                Sign out
            </button>
        `;

        $("#logoutBtn").onclick = () => {
            token = "";
            user = null;

            localStorage.removeItem("aether_token");
            localStorage.removeItem("aether_user");

            location.href = "/";
        };
    }
}

// BOOK CARD
function bookCard(book) {
    return `
        <article class="book-card">

            <div class="book-cover">
                <img
                    loading="lazy"
                    src="${esc(book.cover || "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=900")}"
                    alt="${esc(book.title)} cover"
                >
            </div>

            <div class="book-info">
                <span class="genre">${esc(book.genre)}</span>

                <h3>${esc(book.title)}</h3>

                <p>${esc(book.synopsis)}</p>

                <div class="book-meta">
                    <span>By ${esc(book.author)}</span>

                    <button class="read-link" data-read="${book.id}">
                        Read story ↗
                    </button>
                </div>
            </div>

        </article>
    `;
}

// HOME PAGE
async function loadHome() {
    try {
        const books = await api("/api/novels");

        $("#homeBooks").innerHTML =
            books.slice(0, 3).map(bookCard).join("") ||
            '<div class="empty-state">New stories are on their way.</div>';

        bindRead();

    } catch (error) {
        if ($("#homeBooks")) {
            $("#homeBooks").textContent = error.message;
        }
    }
}

// LIBRARY PAGE
async function loadLibrary() {
    root.innerHTML = `
        <section class="page-shell">

            <div class="page-heading">
                <div class="section-kicker">THE AETHERBOOK COLLECTION</div>

                <h1>Explore the <em>library.</em></h1>

                <p>
                    Discover published novels from emerging and established voices.
                    Every story here has passed editorial review.
                </p>
            </div>

            <div class="page-toolbar">
                <input id="libSearch" placeholder="Search novels and titles...">

                <select id="libGenre">
                    <option>All</option>
                    <option>Fantasy</option>
                    <option>Adventure</option>
                    <option>Mystery</option>
                    <option>Romance</option>
                    <option>Science Fiction</option>
                    <option>Thriller</option>
                    <option>Historical Fiction</option>
                    <option>Literary Fiction</option>
                </select>
            </div>

            <div class="book-grid" id="libraryBooks"></div>

        </section>
    `;

    async function refresh() {
        try {
            const q = $("#libSearch").value;
            const genre = $("#libGenre").value;

            const path =
                "/api/novels?q=" + encodeURIComponent(q) +
                "&genre=" + encodeURIComponent(genre);

            const books = await api(path);

            $("#libraryBooks").innerHTML =
                books.map(bookCard).join("") ||
                '<div class="empty-state">No stories match your search yet.</div>';

            bindRead();

        } catch (error) {
            $("#libraryBooks").textContent = error.message;
        }
    }

    await refresh();

    $("#libSearch").oninput = refresh;
    $("#libGenre").onchange = refresh;
}

// WRITERS PAGE
async function loadWriters() {
    root.innerHTML = `
        <section class="page-shell">

            <div class="page-heading">
                <div class="section-kicker">THE PEOPLE BEHIND THE PAGES</div>

                <h1>Meet our <em>writers.</em></h1>

                <p>
                    Discover the authors whose approved stories
                    are now part of the Aetherbook library.
                </p>
            </div>

            <div id="writerRows" class="writer-list"></div>

        </section>
    `;

    try {
        const rows = await api("/api/writers");

        $("#writerRows").innerHTML =
            rows.map(writer => `
                <div class="writer-row">

                    <div>
                        <h3>${esc(writer.name)}</h3>
                        <div class="muted">AETHERBOOK CONTRIBUTOR</div>
                    </div>

                    <span class="status approved">
                        ${writer.published}
                        published
                        ${writer.published === 1 ? "story" : "stories"}
                    </span>

                </div>
            `).join("") ||
            '<div class="empty-state">Our first authors will appear here after their stories are approved.</div>';

    } catch (error) {
        $("#writerRows").textContent = error.message;
    }
}

// WRITER STUDIO
async function loadStudio() {
    if (!user) {
        root.innerHTML = `
            <section class="page-shell">

                <div class="page-heading">
                    <div class="section-kicker">PUBLISHING STUDIO</div>

                    <h1>Your writing <em>journey.</em></h1>

                    <p>
                        Sign in or create an account to submit a story
                        and track its editorial review.
                    </p>

                    <button class="gold-btn" id="studioLogin">
                        Sign in to continue ↗
                    </button>
                </div>

            </section>
        `;

        $("#studioLogin").onclick = () => {
            setAuth("login");
            modal("modal");
        };

        return;
    }

    root.innerHTML = `
        <section class="page-shell">

            <div class="page-heading">
                <div class="section-kicker">WRITER WORKSPACE</div>

                <h1>Welcome, <em>${esc(user.name)}.</em></h1>

                <p>
                    Submit your next story and follow its progress.
                    Approved stories become visible in the public library.
                </p>

                <button class="gold-btn" id="openSubmit">
                    Create a submission ↗
                </button>
            </div>

            <h2 class="subhead">Your submissions</h2>

            <div class="work-list" id="myWorks"></div>

        </section>
    `;

    $("#openSubmit").onclick = () => modal("writerModal");

    try {
        const rows = await api("/api/my-novels");

        $("#myWorks").innerHTML =
            rows.map(novel => `
                <div class="work-row">

                    <div>
                        <h3>${esc(novel.title)}</h3>
                        <div class="muted">${esc(novel.genre)}</div>
                    </div>

                    <span class="status ${esc(novel.status)}">
                        ${novel.status === "approved" ? "Published" : esc(novel.status)}
                    </span>

                </div>
            `).join("") ||
            '<div class="empty-state">You have not submitted a novel yet.</div>';

    } catch (error) {
        $("#myWorks").textContent = error.message;
    }
}

// READER ACCOUNT
async function loadAccount() {
    if (!user) {
        location.href = "/";
        setAuth("login");
        modal("modal");
        return;
    }

    root.innerHTML = `
        <section class="page-shell">

            <div class="page-heading">
                <div class="section-kicker">YOUR READING SPACE</div>

                <h1>My <em>library.</em></h1>

                <p>Stories you have saved for later.</p>
            </div>

            <div class="book-grid" id="savedBooks"></div>

        </section>
    `;

    try {
        const rows = await api("/api/bookmarks");

        $("#savedBooks").innerHTML =
            rows.map(bookCard).join("") ||
            '<div class="empty-state">Your saved stories will appear here.</div>';

        bindRead();

    } catch (error) {
        $("#savedBooks").textContent = error.message;
    }
}

// ADMIN DASHBOARD
async function loadAdmin() {
    if (!user || user.role !== "admin") {
        root.innerHTML = `
            <section class="page-shell">

                <div class="page-heading">
                    <div class="section-kicker">EDITORIAL CONTROL ROOM</div>

                    <h1>Admin <em>access.</em></h1>

                    <p>
                        Sign in with the AETHERBOOK administrator account
                        to review submissions and manage publishing.
                    </p>

                    <button class="gold-btn" id="adminLogin">
                        Administrator sign in ↗
                    </button>
                </div>

            </section>
        `;

        $("#adminLogin").onclick = () => {
            setAuth("login");
            modal("modal");
        };

        return;
    }

    root.innerHTML = `
        <section class="page-shell">

            <div class="page-heading">
                <div class="section-kicker">AETHERBOOK MANAGEMENT</div>

                <h1>Editorial <em>dashboard.</em></h1>

                <p>
                    Review writer submissions and control
                    which stories are published to the public library.
                </p>
            </div>

            <div class="admin-stats" id="adminStats"></div>

            <h2 class="subhead">Pending editorial review</h2>

            <div class="admin-list" id="pendingRows"></div>

            <h2 class="subhead" style="margin-top:45px">
                All submissions
            </h2>

            <div class="admin-list" id="allRows"></div>

        </section>
    `;

    try {
        const stats = await api("/api/admin/overview");

        $("#adminStats").innerHTML = [
            ["USERS", stats.users],
            ["WRITERS", stats.writers],
            ["PUBLISHED", stats.published],
            ["PENDING", stats.pending]
        ].map(item => `
            <div class="stat-card">
                <strong>${item[1]}</strong>
                <span>${item[0]}</span>
            </div>
        `).join("");

        const pending = await api("/api/admin/pending");

        $("#pendingRows").innerHTML =
            pending.map(novel => adminRow(novel, true)).join("") ||
            '<div class="empty-state">No submissions are waiting for review.</div>';

        const all = await api("/api/admin/all-novels");

        $("#allRows").innerHTML =
            all.map(novel => adminRow(novel, false)).join("") ||
            '<div class="empty-state">No submissions yet.</div>';

        $$("[data-decision]").forEach(button => {
            button.onclick = async () => {
                try {
                    await api(
                        `/api/admin/novels/${button.dataset.id}/${button.dataset.decision}`,
                        { method: "POST" }
                    );

                    await loadAdmin();

                } catch (error) {
                    alert(error.message);
                }
            };
        });

    } catch (error) {
        root.innerHTML += `
            <p class="error-message">
                Dashboard error: ${esc(error.message)}
            </p>
        `;
    }
}

// ADMIN NOVEL ROW
function adminRow(novel, actions) {
    return `
        <div class="admin-row">

            <div>
                <h3>${esc(novel.title)}</h3>

                <div class="muted">
                    By ${esc(novel.author)} · ${esc(novel.genre)}
                </div>

                <p class="muted">${esc(novel.synopsis)}</p>

                <span class="status ${esc(novel.status || "pending")}">
                    ${esc(novel.status || "pending")}
                </span>
            </div>

            ${actions ? `
                <div class="admin-actions">

                    <button
                        class="mini-btn approve"
                        data-decision="approve"
                        data-id="${novel.id}"
                    >
                        Approve & publish
                    </button>

                    <button
                        class="mini-btn"
                        data-decision="reject"
                        data-id="${novel.id}"
                    >
                        Reject
                    </button>

                </div>
            ` : ""}

        </div>
    `;
}

// NOVEL READER
async function bindRead() {
    $$("[data-read]").forEach(button => {
        button.onclick = async () => {
            try {
                const novel = await api(
                    `/api/novels/${button.dataset.read}`
                );

                $("#detailContent").innerHTML = `
                    <div class="section-kicker">
                        ${esc(novel.genre)} · BY ${esc(novel.author).toUpperCase()}
                    </div>

                    <h1>${esc(novel.title)}</h1>

                    <p class="muted">${esc(novel.synopsis)}</p>

                    <div class="reader-actions">
                        ${user
                            ? '<button class="mini-btn" id="saveBook">Save to my library</button>'
                            : ""}
                    </div>

                    ${novel.chapters.map(chapter => `
                        <h2 class="chapter-heading">
                            ${esc(chapter.title)}
                        </h2>

                        <div class="chapter-text">
                            ${esc(chapter.body)}
                        </div>
                    `).join("")}
                `;

                modal("detailModal");

                $("#saveBook")?.addEventListener("click", async () => {
                    try {
                        const result = await api(
                            `/api/bookmarks/${novel.id}`,
                            { method: "POST" }
                        );

                        $("#saveBook").textContent = result.message;

                    } catch (error) {
                        alert(error.message);
                    }
                });

            } catch (error) {
                alert(error.message);
            }
        };
    });
}

// PAGE ROUTER
function route() {
    const path = location.pathname;

    $$("#mainNav a").forEach(link => {
        link.classList.toggle(
            "active",
            link.getAttribute("href") === path
        );
    });

    if (path === "/library") {
        loadLibrary();
    } else if (path === "/writers") {
        loadWriters();
    } else if (path === "/studio") {
        loadStudio();
    } else if (path === "/admin") {
        loadAdmin();
    } else if (path === "/account") {
        loadAccount();
    } else if (path.startsWith("/novel/")) {
        loadLibrary();
    } else {
        loadHome();
    }
}

// AUTH BUTTONS
$("#loginOpen")?.addEventListener("click", () => {
    setAuth("login");
    modal("modal");
});

$("#joinOpen")?.addEventListener("click", () => {
    setAuth("register");
    modal("modal");
});

$("#closeModal")?.addEventListener("click", () => modal("modal", false));
$("#closeWriter")?.addEventListener("click", () => modal("writerModal", false));
$("#closeDetail")?.addEventListener("click", () => modal("detailModal", false));

$$(".tabs button").forEach(button => {
    button.onclick = () => setAuth(button.dataset.mode);
});

// LOGIN AND REGISTRATION FORM
$("#authForm").onsubmit = async event => {
    event.preventDefault();

    $("#authMessage").textContent = "Please wait...";

    const email = $("#authEmail").value.trim();
    const password = $("#authPassword").value;

    const payload = authMode === "register"
        ? {
            name: $("#authName").value.trim(),
            email,
            password
        }
        : {
            email,
            password
        };

    try {
        const data = await api("/api/" + authMode, {
            method: "POST",
            body: JSON.stringify(payload)
        });

        token = data.token;
        user = data.user;

        localStorage.setItem("aether_token", token);
        localStorage.setItem("aether_user", JSON.stringify(user));

        modal("modal", false);

        navUser();
        route();

    } catch (error) {
        $("#authMessage").textContent = error.message;
    }
};

// NOVEL SUBMISSION FORM
$("#novelForm").onsubmit = async event => {
    event.preventDefault();

    if (!user) {
        modal("writerModal", false);
        setAuth("login");
        modal("modal");
        return;
    }

    $("#novelMessage").textContent =
        "Submitting for editorial review...";

    try {
        const result = await api("/api/novels", {
            method: "POST",

            body: JSON.stringify({
                title: $("#novelTitle").value,
                genre: $("#novelGenre").value,
                cover: $("#novelCover").value,
                synopsis: $("#novelSynopsis").value,
                first_chapter_title: $("#chapterTitle").value,
                first_chapter_body: $("#chapterBody").value
            })
        });

        $("#novelMessage").textContent =
            result.message +
            " Your story will appear publicly after approval.";

        $("#novelForm").reset();

        await loadStudio();

    } catch (error) {
        $("#novelMessage").textContent = error.message;
    }
};

// INITIALIZE WEBSITE
navUser();
route();
