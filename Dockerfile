# EffectCraft in the browser: the official prebuilt web app (32 MB), served statically, with the
# page's Mod overlay (mod/index.html + mod/overlay.js) laid over it.
#
# Temporary fallback while the Actions build of this checkout is rebuilt with its snippets
# folder committed (web.yml). Delete this Dockerfile once that build lands and the publisher
# serves the built site directly.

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
