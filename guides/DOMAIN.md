# Using your own web address (optional)

The website works without this, at a free `github.io` address. A domain such as `sugarmommybakes.in` costs a small amount each year and must be renewed, or the address stops working. Register it in the baker's own name and email so she owns it.

Steps (GitHub's own guide has the current details: search "GitHub Pages custom domain"):

1. **Buy the domain** from a registrar you trust.
2. **Add DNS records** in the registrar's DNS settings:
   - For the bare domain (`sugarmommybakes.in`), add four **A** records pointing to:
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - For `www`, add a **CNAME** record with the name `www`, pointing to `<your-github-username>.github.io` (no repository name).
3. On GitHub open the repository, **Settings, Pages**, type the domain (for example `www.sugarmommybakes.in`) in **Custom domain**, and **Save**. GitHub adds a file called `CNAME` for you.
4. Wait for the DNS check to pass. Changes can take up to 24 hours.
5. Tick **Enforce HTTPS** once it appears. This gives the padlock.

Nothing else changes. The Sheet, the emails and `config.js` stay as they are.

Afterwards, update any links you have shared, such as WhatsApp and Instagram bios, and print a new QR code for cake boxes.
