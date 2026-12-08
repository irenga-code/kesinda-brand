# Kesinda Brand website

Website plus an admin page where the owner changes products, prices, words and photos.

## Run on your computer
    npm install
    ADMIN_PASSWORD="choose-a-long-password" npm start

Windows PowerShell:

    $env:ADMIN_PASSWORD="choose-a-long-password"; npm start

Website: http://localhost:3000   Admin: http://localhost:3000/admin

## Put it online at www.kesinda.com
1. Buy the domain (check first that kesinda.com is free; otherwise use e.g. kesindabrand.com).
2. Use hosting that runs Node.js **and keeps files**: a VPS, cPanel "Setup Node.js App", or Render/Railway with a persistent disk.
   Static-only hosting (Netlify, Vercel, GitHub Pages) will not keep his changes.
3. Set ADMIN_PASSWORD. If the disk is mounted elsewhere, set DATA_DIR to it.
4. Turn on HTTPS, then point the domain at the host.
5. Sign in at /admin and change the password under "Password".

Run one copy of the server only.

## Where things are
| Path | What it holds |
|---|---|
| server.js | Web server, sign-in, saving |
| public/ | The website |
| admin/ | The admin page |
| content.seed.json | Starting content, copied on first run |
| data/ | His saved content, uploaded photos, last 30 backups. **Back this up.** |

Forgot the password: delete data/auth.json, set ADMIN_PASSWORD, restart.

## Before launch
- Use Kesinda's own product photos, or confirm a licence for each sample photo.
- Add prices, address and opening hours in /admin.
- Once the domain is known, make og:image in public/index.html a full https address.
