# EffectCraft in the browser: the official prebuilt web app, served statically, with the
# page-level Mod overlay (mod/index.html + mod/overlay.js) laid over it.
#
# Compiling the whole Rust workspace for wasm32 takes hours, far past the publisher's build
# limit, so this uses the release the project already builds (effectcraft-web-0.27.0.zip, a
# self-contained static site). The Mod overlay runs in the page and talks to the app through
# its window.effectcraft API; the same overlay exists inside the app's own UI as
# crates/ui-egui/src/mod_overlay.rs, which the Actions build (web.yml) compiles in.
#
# To serve a build of this checkout instead, run `cargo xtask web` and point the COPY below
# at target/web/dist.

FROM nginx:1.29-alpine AS runtime
RUN apk add --no-cache curl unzip \
 && curl -fL https://github.com/storytold/effectcraft/releases/download/v0.27.0/effectcraft-web-0.27.0.zip -o /tmp/effectcraft-web.zip \
 && mkdir -p /tmp/effectcraft-web /srv/effectcraft \
 && unzip -q -o /tmp/effectcraft-web.zip -d /tmp/effectcraft-web \
 && html=$(find /tmp/effectcraft-web -name index.html | head -1) \
 && cp -R "$(dirname "$html")"/. /srv/effectcraft/ \
 && rm -rf /tmp/effectcraft-web /tmp/effectcraft-web.zip \
 && apk del curl unzip
COPY mod/index.html /srv/effectcraft/index.html
COPY mod/overlay.js /srv/effectcraft/mod-overlay.js
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
