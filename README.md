# AETHERBOOK — Updated Working Starter

**Tagline:** A New Dimension of Reading.

## What's new in this version
- Multi-page navigation with separate Home, Library, Writers, Writer Studio, My Library and Admin URLs.
- New Royal Fantasy Editorial visual direction: muted warm ivory (not bright white), forest green, antique gold and burgundy accents.
- Larger typography, more generous spacing and responsive layouts.
- Cinematic hero reveal, smooth page entrance, hover motion and animated book cards.
- Admin dashboard with user/writer/published/pending statistics and approve/reject controls.
- Writer submissions remain private while pending; after admin approval they appear in the public Library and Writers pages.
- Reader bookmark library.

## Run on Windows 10 / VS Code
Open the extracted `AETHERBOOK` folder (the one containing `main.py` and `requirements.txt`) in VS Code.

PowerShell:
```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```
If PowerShell blocks activation:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.venv\Scripts\Activate.ps1
```
Open http://127.0.0.1:8000

## Admin login (local development only)
- Email: `admin@aetherbook.local`
- Password: `ChangeThisAdminPassword123!`

Sign in using these credentials, then choose **Admin** in the navigation or open http://127.0.0.1:8000/admin.

## Writer publishing flow
1. Create a normal account (new accounts are writer accounts).
2. Open **Writer studio** and submit a title, genre, synopsis and first chapter.
3. The submission status is **pending** and is not public.
4. Admin signs in and approves it in `/admin`.
5. The approved novel is now visible to everyone in `/library` and the author is listed in `/writers`.

## Important
This is a local development starter, not a production launch. The current starter uses a simple local ID token for sessions, and the admin password is a development default. Before a public launch, implement secure signed sessions, CSRF protections, password reset, rate limiting, moderation/audit logs, backups, privacy/legal pages, and a production deployment setup. Payment processing and AI writing tools are not yet connected. The default database is SQLite; MySQL can be selected with `DATABASE_URL` as described below.

## Optional MySQL
Create a database named `aetherbook`, then set `DATABASE_URL` in the terminal before starting the server:
```powershell
$env:DATABASE_URL="mysql+pymysql://YOUR_USER:YOUR_PASSWORD@127.0.0.1:3306/aetherbook"
uvicorn main:app --reload
```
