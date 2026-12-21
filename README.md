# VÉLOCE Strada GT — 3D & Scroll-Animated Hypercar Showcase

A zero-dependency static HTML/CSS/JS showcase featuring custom studio hypercar photography, mouse/touch 3D parallax, a scroll-driven HTML5 Canvas wind tunnel simulation, an interactive angle turntable, and a real-time procedural 3D wireframe car orbit viewer.

## Framework & Mobile Compatibility
- **Pure static HTML5, Vanilla CSS3, and ES6 JavaScript** — no build step, no external CDN dependencies, works on desktop, tablets, and mobile browsers (iOS Safari, Android Chrome).
- Responsive breakpoints at `960px` and `600px` with touch-friendly gestures (`touch-action: pan-y` on the turntable for horizontal swipe without blocking vertical scroll, `touch-action: none` on the 360° 3D wireframe orbit canvas).
- Respects `prefers-reduced-motion`.

## Project Structure
```text
├── index.html      # Semantic page structure & inline SVG favicon
├── styles.css      # Obsidian & titanium design tokens + 3D/mobile styles
├── app.js          # Scroll choreography, wind tunnel canvas & 3D wireframe engine
├── assets/         # Studio hypercar imagery (hero, profile, overhead, rear, cockpit, wheel)
├── Dockerfile      # Production nginx:1.27-alpine container
└── nginx.conf      # Gzip, cache headers, security headers & /health endpoint
```

## Deploy on AWS

### Option 1: AWS EC2 with Docker (Recommended)
1. Launch an Ubuntu EC2 instance and allow inbound HTTP (`80`) and HTTPS (`443`) in its Security Group.
2. Clone this repo and run:
   ```bash
   docker build -t veloce-site .
   docker run -d --name veloce-site --restart unless-stopped -p 80:80 veloce-site
   ```
3. Verify the health check:
   ```bash
   curl http://localhost/health
   ```

### Option 2: AWS EC2 with Nginx (No Docker)
```bash
sudo apt-get update && sudo apt-get install -y nginx
sudo cp -r index.html styles.css app.js assets /var/www/html/
sudo cp nginx.conf /etc/nginx/sites-available/default
sudo nginx -t && sudo systemctl reload nginx
```

### Option 3: AWS S3 + CloudFront or AWS Amplify
- **Amplify**: Connect the GitHub repository directly (`Build command`: none / static site, `Output directory`: `.`).
- **S3 + CloudFront**: Upload `index.html`, `styles.css`, `app.js`, and `assets/` to an S3 bucket and serve via CloudFront with HTTPS.
