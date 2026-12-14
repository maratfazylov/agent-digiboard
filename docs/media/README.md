# Сборка ролика

Скриншоты демонстрационного режима сняты при 1440 × 940. Чтобы повторить беззвучный рендер, выполните из корня проекта:

```bash
tmp=$(mktemp -d)
npm install --prefix "$tmp" hyperframes@0.10.43 gsap@3.15.1
mkdir "$tmp/movie"
cp docs/media/*.png docs/media/index.html "$tmp/movie/"
cp "$tmp/node_modules/gsap/dist/gsap.min.js" "$tmp/movie/"
HYPERFRAMES_BROWSER_PATH=/usr/bin/chromium "$tmp/node_modules/.bin/hyperframes" render "$tmp/movie" -o "$PWD/docs/media/demo.mp4" --fps 24 -w 2 --no-browser-gpu
```
