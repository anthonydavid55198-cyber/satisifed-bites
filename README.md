# Satisfied Bites on Netlify

Folder layout: `public/index.html` is the website. `netlify/functions/api.mjs` is the admin backend
(it stores your menu, settings and photos in Netlify Blobs). `netlify.toml` adds security headers.

## Deploy (GitHub route)
1. Make a free GitHub account, create a new repository, and upload everything in this folder
   (keep the folder structure, including `public` and `netlify`).
2. On netlify.com choose Add new site, Import an existing project, pick GitHub and your repository.
   Leave the build settings as they are (netlify.toml sets them). Click Deploy.
3. In Site configuration, Environment variables, add `ADMIN_PASSWORD` with a long password
   (12+ characters). Then Deploys, Trigger deploy, so the password is picked up.
4. Open your Netlify address, scroll to the footer, tap Admin and sign in.

## Deploy (command line route)
`npm i -g netlify-cli`, then `netlify login`, then `netlify deploy --prod` in this folder.

## Your own domain
Netlify, Domain management, Add a domain.

## Changing things later
Menu, prices, photos, discount, Christmas theme, phone, WhatsApp, hours: all from the Admin panel.
Switch off the Christmas theme in Admin, Settings, after the season.
